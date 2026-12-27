import { Suspense } from "react";
import DashboardShell from "@/components/layout/DashboardShell";
import { InvoiceStatus } from "@/generated/prisma/client";
import { differenceInCalendarDays } from "@/lib/calendar-date";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/session";
import { redirect } from "next/navigation";

const timeZone = "America/Lima";

type PaymentReviewCounts = {
  overdueCount: number;
  dueSoonCount: number;
  pendingCount: number;
};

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

async function getPaymentReviewCounts(): Promise<PaymentReviewCounts> {
  const todayKey = limaDateKey(new Date());
  const invoices = await prisma.invoice.findMany({
    where: {
      player: { status: "activo" },
      status: { not: InvoiceStatus.pagado },
    },
    select: {
      dueDate: true,
      amountDue: true,
      status: true,
      payments: { select: { amountPaid: true } },
    },
  });

  let overdueCount = 0;
  let dueSoonCount = 0;
  let pendingCount = 0;

  for (const invoice of invoices) {
    const paidCents = invoice.payments.reduce(
      (total, payment) =>
        total + Math.round(Number(payment.amountPaid) * 100),
      0,
    );
    const amountCents = Math.round(Number(invoice.amountDue) * 100);
    if (amountCents <= paidCents) continue;

    const dueDateKey = invoice.dueDate.toISOString().slice(0, 10);
    if (
      invoice.status === InvoiceStatus.vencido ||
      dueDateKey < todayKey
    ) {
      overdueCount += 1;
    }

    if (
      invoice.status === InvoiceStatus.pendiente ||
      invoice.status === InvoiceStatus.parcial
    ) {
      pendingCount += 1;
      const daysUntilDue = differenceInCalendarDays(todayKey, dueDateKey);
      if (daysUntilDue >= 0 && daysUntilDue <= 7) {
        dueSoonCount += 1;
      }
    }
  }

  return { overdueCount, dueSoonCount, pendingCount };
}

export default function DashboardLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <Suspense fallback={<DashboardSessionFallback />}>
      <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
    </Suspense>
  );
}

async function AuthenticatedDashboard({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const paymentReviewCounts =
    user.role === "ADMIN"
      ? await getPaymentReviewCounts()
      : { overdueCount: 0, dueSoonCount: 0, pendingCount: 0 };

  return (
    <DashboardShell user={user} paymentReviewCounts={paymentReviewCounts}>
      {children}
    </DashboardShell>
  );
}

function DashboardSessionFallback() {
  return (
    <main
      className="min-h-screen bg-light-surface dark:bg-dark-surface"
      aria-busy="true"
    >
      <p className="sr-only">Verificando sesión…</p>
    </main>
  );
}
