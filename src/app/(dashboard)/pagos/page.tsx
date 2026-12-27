import { connection } from "next/server";
import AdminOnly from "@/components/auth/AdminOnly";
import { InvoiceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import { differenceInCalendarDays } from "@/lib/calendar-date";
import PaymentsClient, {
  type PaymentInvoice,
  type PaymentStats,
} from "./PaymentsClient";

const timeZone = "America/Lima";

function limaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDueDate(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatLimaDate(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(date);
}

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function PaymentSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando pagos"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-14 w-2/3 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <section
        aria-hidden="true"
        className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={`${panelClasses} h-28 p-gutter-md`} />
        ))}
      </section>
      <div className={`${panelClasses} h-12`} />
      <div className={`${panelClasses} h-96`} />
    </main>
  );
}

async function PaymentsPageContent() {
  await connection();

  const now = new Date();
  const todayKey = limaDateKey(now);
  const today = dateFromKey(todayKey);
  const monthStartKey = `${todayKey.slice(0, 7)}-01`;
  const nextMonthKey = formatDateKey(
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1)),
  );
  const monthNameRaw = new Intl.DateTimeFormat("es-PE", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(today);
  const monthName =
    monthNameRaw.charAt(0).toLocaleUpperCase("es") + monthNameRaw.slice(1);
  const season = await getActiveSeason();

  const invoices = await prisma.invoice.findMany({
        where: {
          player: {
            enrollments: {
              some: { seasonId: season.id, status: "vigente" },
            },
          },
        },
        orderBy: [{ dueDate: "desc" }, { id: "asc" }],
        include: {
          player: {
            include: {
              person: true,
              guardians: {
                orderBy: { isEmergencyContact: "desc" },
                take: 1,
                include: { guardianPerson: true },
              },
              enrollments: {
                where: { seasonId: season.id, status: "vigente" },
                take: 1,
                include: { category: true, trainingGroup: true },
              },
            },
          },
          payments: { orderBy: { paymentDate: "desc" } },
        },
      });

  const invoiceData: PaymentInvoice[] = invoices.map((invoice) => {
    const enrollment = invoice.player.enrollments[0];
    const guardian = invoice.player.guardians[0]?.guardianPerson;
    const paidCents = invoice.payments.reduce(
      (total, payment) =>
        total + Math.round(Number(payment.amountPaid) * 100),
      0,
    );
    const amountCents = Math.round(Number(invoice.amountDue) * 100);
    const balanceCents = Math.max(0, amountCents - paidCents);
    const dueDateKey = formatDateKey(invoice.dueDate);
    return {
      id: invoice.id,
      playerId: invoice.playerId,
      student: `${invoice.player.person.firstName} ${invoice.player.person.lastName}`,
      dni: invoice.player.person.documentNumber,
      category: enrollment?.category.name ?? "Sin categoría",
      group: enrollment
        ? trainingGroupLabel(enrollment.trainingGroup.name)
        : "Sin grupo",
      guardian: guardian
        ? `${guardian.firstName} ${guardian.lastName}`
        : "Sin apoderado",
      phone: guardian?.phone ?? "Sin teléfono",
      concept: invoice.concept,
      period: invoice.periodLabel.endsWith(` ${season.name}`)
        ? invoice.periodLabel.slice(0, -season.name.length - 1)
        : invoice.periodLabel,
      dueDate: formatDueDate(invoice.dueDate),
      dueDateKey,
      amount: Number(invoice.amountDue),
      balance: balanceCents / 100,
      status:
        balanceCents === 0
          ? "Pagado"
          : invoice.status === InvoiceStatus.vencido || dueDateKey < todayKey
            ? "Vencido"
            : paidCents > 0
              ? "Parcial"
              : "Pendiente",
      playerActive: invoice.player.status !== "inactivo",
      payments: invoice.payments.map((payment) => ({
        id: payment.id,
        amount: Number(payment.amountPaid),
        date: formatLimaDate(payment.paymentDate),
        dateKey: limaDateKey(payment.paymentDate),
        method: payment.paymentMethod,
        referenceCode: payment.referenceCode,
        notes: payment.notes,
      })),
    };
  });

  const activeInvoices = invoiceData.filter((invoice) => invoice.playerActive);
  const outstandingInvoices = activeInvoices.filter((invoice) => invoice.balance > 0);
  const overdueInvoices = outstandingInvoices.filter(
    (invoice) => invoice.status === "Vencido",
  );
  const dueSoonInvoices = outstandingInvoices.filter(
    (invoice) => {
      const daysRemaining = differenceInCalendarDays(
        todayKey,
        invoice.dueDateKey,
      );
      return daysRemaining >= 0 && daysRemaining <= 7;
    },
  );
  const monthlyCollected = activeInvoices.reduce(
    (total, invoice) =>
      total +
      invoice.payments.reduce((invoiceTotal, payment) => {
        return payment.dateKey >= monthStartKey && payment.dateKey < nextMonthKey
          ? invoiceTotal + Math.round(payment.amount * 100)
          : invoiceTotal;
      }, 0),
    0,
  );
  const stats: PaymentStats = {
    monthlyCollected: monthlyCollected / 100,
    pendingAmount:
      outstandingInvoices.reduce(
        (total, invoice) => total + Math.round(invoice.balance * 100),
        0,
      ) / 100,
    pendingInvoices: outstandingInvoices.length,
    dueSoonInvoices: dueSoonInvoices.length,
    overdueAmount:
      overdueInvoices.reduce(
        (total, invoice) => total + Math.round(invoice.balance * 100),
        0,
      ) / 100,
    overdueInvoices: overdueInvoices.length,
  };

  return (
    <PaymentsClient
      invoices={invoiceData}
      stats={stats}
      todayKey={todayKey}
      monthName={monthName}
    />
  );
}

export default function PaymentsPage() {
  return (
    <AdminOnly fallback={<PaymentSkeleton />}>
      <PaymentsPageContent />
    </AdminOnly>
  );
}
