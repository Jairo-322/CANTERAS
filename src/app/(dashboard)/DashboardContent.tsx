import Link from "next/link";
import { connection } from "next/server";
import DueSoonTable from "@/components/dashboard/DueSoonTable";
import { InvoiceStatus, type Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import { differenceInCalendarDays } from "@/lib/calendar-date";

const timeZone = "America/Lima";

type DueSoonInvoice = Prisma.InvoiceGetPayload<{
  include: {
    player: {
      include: {
        person: true;
        guardians: { include: { guardianPerson: true } };
        enrollments: { include: { category: true } };
      };
    };
    payments: { select: { amountPaid: true } };
  };
}>;

type DashboardCategory = Prisma.CategoryGetPayload<{
  include: {
    _count: { select: { enrollments: true } };
    trainingGroups: { select: { maxCapacity: true } };
  };
}>;

type DashboardTrainingGroup = Prisma.TrainingGroupGetPayload<{
  include: {
    category: true;
    coaches: { include: { coach: { include: { person: true } } } };
  };
}>;

type LatestPayment = Prisma.PaymentGetPayload<{
  include: {
    invoice: { include: { player: { include: { person: true } } } };
  };
}> | null;

function limaDateKey(date: Date) {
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

function dateFromKey(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function dateKeyFromDatabaseDate(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function addCalendarDays(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function limaDayStart(dateKey: string) {
  const date = dateFromKey(dateKey);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 5));
}

function formatDateKey(dateKey: string) {
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(dateFromKey(dateKey));
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
  }).format(amount);
}

export default async function DashboardContent() {
  await connection();
  const now = new Date();
  const todayKey = limaDateKey(now);
  const todayDate = dateFromKey(todayKey);
  const tomorrowDate = addCalendarDays(todayDate, 1);
  const dueThroughDate = addCalendarDays(todayDate, 7);
  const todayStart = limaDayStart(todayKey);
  const tomorrowStart = limaDayStart(dateKeyFromDatabaseDate(tomorrowDate));
  const monthStartKey = `${todayKey.slice(0, 7)}-01`;
  const monthStart = limaDayStart(monthStartKey);
  const nextMonthStart = limaDayStart(
    dateKeyFromDatabaseDate(new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 1))),
  );
  const chartStartDate = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 5, 1));
  const chartStartKey = dateKeyFromDatabaseDate(chartStartDate);
  const chartEndDate = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() + 1, 1));
  const season = await getActiveSeason();

  let activePlayerCount = 0;
  let todayAttendance: { status: "presente" | "tarde" | "justificada" | "injustificada" }[] = [];
  let monthIncome = 0;
  let dueSoonInvoices: DueSoonInvoice[] = [];
  let categories: DashboardCategory[] = [];
  let trainingGroups: DashboardTrainingGroup[] = [];
  let chartPayments: { paymentDate: Date; amountPaid: Prisma.Decimal }[] = [];
  let chartInvoices: {
    dueDate: Date;
    amountDue: Prisma.Decimal;
    payments: { amountPaid: Prisma.Decimal }[];
  }[] = [];
  let overdueInvoiceCount = 0;
  let latestPayment: LatestPayment = null;

  if (season) {
    const activeEnrollment = {
      seasonId: season.id,
      status: "vigente" as const,
      player: { status: "activo" as const },
    };
    const activeSeasonPlayerFilter = {
      status: "activo" as const,
      enrollments: {
        some: {
          seasonId: season.id,
          status: "vigente" as const,
        },
      },
    };
    const invoiceSeasonFilter = {
      player: {
        is: activeSeasonPlayerFilter,
      },
    };
    const paymentSeasonFilter = {
      invoice: {
        is: invoiceSeasonFilter,
      },
    };

    const [
      studentCount,
      attendanceRecords,
      income,
      upcomingInvoices,
      categoryRecords,
      groups,
      paymentsForChart,
      invoicesForChart,
      overdueRecords,
      mostRecentPayment,
    ] = await Promise.all([
      prisma.playerEnrollment.count({ where: activeEnrollment }),
      prisma.attendance.findMany({
        where: {
          player: { status: { not: "inactivo" } },
          trainingSession: {
            sessionDate: { gte: todayStart, lt: tomorrowStart },
            trainingGroup: { seasonId: season.id },
          },
        },
        select: { status: true },
      }),
      prisma.payment.aggregate({
        where: {
          paymentDate: { gte: monthStart, lt: nextMonthStart },
          ...paymentSeasonFilter,
        },
        _sum: { amountPaid: true },
      }),
      prisma.invoice.findMany({
        where: {
          status: {
            in: [
              InvoiceStatus.pendiente,
              InvoiceStatus.vencido,
            ],
          },
          dueDate: { gte: todayDate, lte: dueThroughDate },
          ...invoiceSeasonFilter,
        },
        orderBy: { dueDate: "asc" },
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
                where: activeEnrollment,
                take: 1,
                include: { category: true },
              },
            },
          },
          payments: { select: { amountPaid: true } },
        },
      }),
      prisma.category.findMany({
        where: { trainingGroups: { some: { seasonId: season.id } } },
        orderBy: { name: "asc" },
        include: {
          _count: { select: { enrollments: { where: activeEnrollment } } },
          trainingGroups: {
            where: { seasonId: season.id },
            select: { maxCapacity: true },
          },
        },
      }),
      prisma.trainingGroup.findMany({
        where: { seasonId: season.id },
        orderBy: { scheduleText: "asc" },
        include: {
          category: true,
          coaches: {
            where: { coach: { active: true } },
            include: { coach: { include: { person: true } } },
          },
        },
      }),
      prisma.payment.findMany({
        where: {
          paymentDate: { gte: limaDayStart(chartStartKey), lt: nextMonthStart },
          ...paymentSeasonFilter,
        },
        select: { paymentDate: true, amountPaid: true },
      }),
      prisma.invoice.findMany({
        where: {
          status: {
            in: [
              InvoiceStatus.pendiente,
              InvoiceStatus.vencido,
            ],
          },
          dueDate: { gte: chartStartDate, lt: chartEndDate },
          ...invoiceSeasonFilter,
        },
        select: {
          dueDate: true,
          amountDue: true,
          payments: { select: { amountPaid: true } },
        },
      }),
      prisma.invoice.findMany({
        where: {
          status: {
            in: [
              InvoiceStatus.pendiente,
              InvoiceStatus.vencido,
            ],
          },
          dueDate: { lt: todayDate },
          ...invoiceSeasonFilter,
        },
        select: {
          amountDue: true,
          payments: { select: { amountPaid: true } },
        },
      }),
      prisma.payment.findFirst({
        where: paymentSeasonFilter,
        orderBy: { paymentDate: "desc" },
        include: { invoice: { include: { player: { include: { person: true } } } } },
      }),
    ]);

    activePlayerCount = studentCount;
    todayAttendance = attendanceRecords;
    monthIncome = Number(income._sum.amountPaid ?? 0);
    dueSoonInvoices = upcomingInvoices.filter((invoice) => {
      const paidCents = invoice.payments.reduce(
        (total, payment) => total + Math.round(Number(payment.amountPaid) * 100),
        0,
      );
      return Math.round(Number(invoice.amountDue) * 100) > paidCents;
    });
    categories = categoryRecords;
    trainingGroups = groups;
    chartPayments = paymentsForChart;
    chartInvoices = invoicesForChart;
    overdueInvoiceCount = overdueRecords.filter((invoice) => {
      const paidCents = invoice.payments.reduce(
        (total, payment) => total + Math.round(Number(payment.amountPaid) * 100),
        0,
      );
      return Math.round(Number(invoice.amountDue) * 100) > paidCents;
    }).length;
    latestPayment = mostRecentPayment;
  }

  const attendanceRecorded = todayAttendance.length > 0;
  const presentCount = todayAttendance.filter(
    ({ status }) => status === "presente" || status === "tarde",
  ).length;
  const attendancePercent = attendanceRecorded
    ? Math.round((presentCount / todayAttendance.length) * 100)
    : 0;
  const dueSoonItems = dueSoonInvoices.map((invoice) => {
    const player = invoice.player;
    const guardian = player.guardians[0]?.guardianPerson;
    const guardianName = guardian
      ? `${guardian.firstName} ${guardian.lastName}`
      : "Apoderado no registrado";
    const dueDateKey = dateKeyFromDatabaseDate(invoice.dueDate);
    const daysRemaining = differenceInCalendarDays(todayKey, dueDateKey);
    const phoneDigits = guardian?.phone?.replace(/\D/g, "") ?? "";
    const period = invoice.periodLabel.endsWith(` ${season.name}`)
      ? invoice.periodLabel.slice(0, -season.name.length - 1)
      : invoice.periodLabel;
    const whatsappPhone = phoneDigits
      ? phoneDigits.startsWith("51")
        ? phoneDigits
        : `51${phoneDigits}`
      : "";
    const student = `${player.person.firstName} ${player.person.lastName}`;
    const concept = `${invoice.concept} · ${period}`;
    const paidCents = invoice.payments.reduce(
      (total, payment) => total + Math.round(Number(payment.amountPaid) * 100),
      0,
    );
    const amount =
      Math.max(0, Math.round(Number(invoice.amountDue) * 100) - paidCents) /
      100;
    const message = `Hola ${guardianName}, le recordamos que está pendiente la cuota de ${student} (${concept}), con vencimiento el ${formatDateKey(dueDateKey)} por ${formatCurrency(amount)}.`;

    return {
      id: invoice.id,
      student,
      dorsal: player.jerseyNumber ? `#${String(player.jerseyNumber).padStart(2, "0")}` : "—",
      category: player.enrollments[0]?.category.name ?? "Sin categoría",
      guardian: guardianName,
      phone: guardian?.phone ?? "Sin teléfono",
      concept,
      dueDate: formatDateKey(dueDateKey),
      daysLabel: daysRemaining === 0 ? "Vence hoy" : `En ${daysRemaining} días`,
      amount,
      whatsappUrl: whatsappPhone
        ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`
        : null,
    };
  });
  const categoryCapacity = categories.map((category) => {
    const enrolledCount = category._count.enrollments;
    const capacity = category.trainingGroups.reduce(
      (total, group) => total + group.maxCapacity,
      0,
    );

    return {
      name: category.name,
      count: `${enrolledCount} / ${capacity}`,
      value: capacity ? `${Math.min(100, Math.round((enrolledCount / capacity) * 100))}%` : "0%",
      enrolledCount,
      capacity,
    };
  });
  const monthlyIncome = Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(Date.UTC(chartStartDate.getUTCFullYear(), chartStartDate.getUTCMonth() + index, 1));
    const monthKey = dateKeyFromDatabaseDate(monthDate).slice(0, 7);
    const income = chartPayments
      .filter(({ paymentDate }) => limaDateKey(paymentDate).slice(0, 7) === monthKey)
      .reduce((total, payment) => total + Number(payment.amountPaid), 0);
    const pending = chartInvoices
      .filter(({ dueDate }) => dateKeyFromDatabaseDate(dueDate).slice(0, 7) === monthKey)
      .reduce((total, invoice) => {
        const paid = invoice.payments.reduce(
          (sum, payment) => sum + Number(payment.amountPaid),
          0,
        );
        return total + Math.max(0, Number(invoice.amountDue) - paid);
      }, 0);

    return {
      month: new Intl.DateTimeFormat("es-PE", { month: "short", timeZone: "UTC" })
        .format(monthDate)
        .replace(".", ""),
      income,
      pending,
    };
  });
  const chartMaximum = Math.max(1, ...monthlyIncome.flatMap(({ income, pending }) => [income, pending]));
  const trainingSessions = trainingGroups.map((group, index) => ({
    id: group.id,
    time: group.scheduleText,
    group: `${group.category.name} · ${trainingGroupLabel(group.name)}`,
    coach: `${group.trainingField} · ${
      group.coaches.map(({ coach }) => `${coach.person.firstName} ${coach.person.lastName}`).join(", ") ||
      "Docente por asignar"
    }`,
    primary: index === 0,
  }));
  const alerts = [
    ...(overdueInvoiceCount > 0
      ? [
          {
            icon: "error",
            color: "text-light-error dark:text-dark-error",
            title: `${overdueInvoiceCount} cuotas vencidas requieren seguimiento`,
            details: "Revisa las mensualidades pendientes o vencidas.",
          },
        ]
      : []),
    ...(!attendanceRecorded
      ? [
          {
            icon: "event_busy",
            color: "text-light-warning dark:text-dark-warning",
            title: "Aún no se registra asistencia hoy",
            details: "La asistencia se actualizará cuando se pase lista en un entrenamiento.",
          },
        ]
      : []),
    ...(latestPayment
      ? [
          {
            icon: "check_circle",
            color: "text-light-success dark:text-dark-success",
            title: "Último pago registrado",
            details: `${latestPayment.invoice.player.person.firstName} ${latestPayment.invoice.player.person.lastName} · ${formatCurrency(Number(latestPayment.amountPaid))}.`,
          },
        ]
      : []),
  ];

  return (
    <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
      <section
        aria-labelledby="page-title"
        className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h1
            id="page-title"
            className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance"
          >
            Resumen General
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {new Intl.DateTimeFormat("es-PE", {
              dateStyle: "full",
              timeZone,
            }).format(now)} · Sede Urubamba
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <Link
            href="/jugadores/nuevo"
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              person_add
            </span>
            <span className="font-label text-label-lg whitespace-nowrap">
              + Inscribir Alumno
            </span>
          </Link>
          <Link
            href="/asistencia"
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              fact_check
            </span>
            <span className="font-label text-label-lg whitespace-nowrap">
              Llamar Asistencia
            </span>
          </Link>
          <Link
            href="/pagos"
            className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary shrink-0"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-lg whitespace-nowrap">
              Registrar Pago
            </span>
          </Link>
        </div>
      </section>

      <section
        aria-label="Indicadores generales"
        className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-xs">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Alumnos Activos
            </h2>
            <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
              groups
            </span>
          </header>
          <div className="flex flex-col gap-0.5 min-w-0">
            <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
              {activePlayerCount}
            </p>
            <span className="font-label text-label-sm tabular-nums text-light-success dark:text-dark-success truncate">
              Matriculados vigentes
            </span>
          </div>
        </article>
        <article className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-xs">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Asistencia de Hoy
            </h2>
            <span className="material-symbols-outlined text-title-md text-light-success dark:text-dark-success shrink-0" aria-hidden="true">
              how_to_reg
            </span>
          </header>
          <div className="flex flex-col gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-gutter-xs">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
                {attendanceRecorded ? `${attendancePercent}%` : "Sin tomar"}
              </p>
              <span className="font-label text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {attendanceRecorded ? `${presentCount} de ${todayAttendance.length}` : "Sin registro hoy"}
              </span>
            </div>
            <div
              className="w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden"
              role="progressbar"
              aria-valuenow={attendancePercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Asistencia de hoy"
            >
              <div
                className="h-full rounded-full bg-light-success dark:bg-dark-success"
                style={{ width: `${attendancePercent}%` }}
              />
            </div>
          </div>
        </article>
        <article className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-xs">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Ingresos del Mes
            </h2>
            <span className="material-symbols-outlined text-title-md text-light-success dark:text-dark-success shrink-0" aria-hidden="true">
              payments
            </span>
          </header>
          <div className="flex flex-col gap-0.5 min-w-0">
            <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface truncate">
              {formatCurrency(monthIncome)}
            </p>
            <span className="font-label text-label-sm tabular-nums text-light-success dark:text-dark-success truncate">
              Pagos registrados este mes
            </span>
          </div>
        </article>
        <article className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-warning dark:border-dark-warning p-gutter-md flex flex-col justify-between gap-gutter-xs">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-label text-label-md text-light-warning dark:text-dark-warning truncate">
              Por Vencer (7 días)
            </h2>
            <span className="material-symbols-outlined text-title-md text-light-warning dark:text-dark-warning shrink-0" aria-hidden="true">
              notification_important
            </span>
          </header>
          <div className="flex flex-col gap-0.5 min-w-0">
            <p className="font-headline text-headline-lg tabular-nums text-light-warning dark:text-dark-warning">
              {dueSoonInvoices.length} cuotas
            </p>
            <span className="font-label text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              Total: {formatCurrency(dueSoonItems.reduce((total, item) => total + item.amount, 0))}
            </span>
          </div>
        </article>
      </section>

      <DueSoonTable
        items={dueSoonItems}
        categories={categories.map(({ name }) => name)}
      />

      <section
        aria-label="Análisis financiero y cupos"
        className="grid grid-cols-1 lg:grid-cols-[7fr_3fr] gap-gutter-md items-stretch"
      >
        <article className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
            <div>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Ingresos vs. Cuotas Pendientes por Mes
              </h2>
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Últimos 6 meses · Montos expresados en Soles (S/)
              </p>
            </div>
            <div className="flex items-center gap-gutter-md shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-light-primary dark:bg-dark-primary inline-block" />
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Ingresos
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-light-warning dark:bg-dark-warning inline-block" />
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pendientes
                </span>
              </div>
            </div>
          </header>
          <div className="grid grid-cols-6 gap-2 sm:gap-gutter-md items-end pt-4 pb-1 border-b border-light-outline-variant dark:border-dark-outline-variant h-52">
            {monthlyIncome.map(({ month, income, pending }, index) => (
              <div key={month} className="flex flex-col items-center justify-end h-full gap-1.5">
                <span
                  className={`font-mono text-label-sm tabular-nums ${
                    index === monthlyIncome.length - 1
                      ? "text-light-primary dark:text-dark-primary"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  {formatCurrency(income)}
                </span>
                <div className="flex items-end gap-1 h-32 w-full justify-center">
                  <div
                    className="w-3 sm:w-5 rounded-t bg-light-primary dark:bg-dark-primary"
                    style={{ height: `${Math.max(3, (income / chartMaximum) * 100)}%` }}
                    title={`Ingresos: ${formatCurrency(income)}`}
                  />
                  <div
                    className="w-3 sm:w-5 rounded-t bg-light-warning dark:bg-dark-warning"
                    style={{ height: `${Math.max(3, (pending / chartMaximum) * 100)}%` }}
                    title={`Pendientes: ${formatCurrency(pending)}`}
                  />
                </div>
                <span
                  className={`font-label text-label-sm ${
                    index === monthlyIncome.length - 1
                      ? "text-light-primary dark:text-dark-primary"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  {month}
                </span>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
              Cupos por Categoría
            </h2>
            <span className="font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
              {categoryCapacity.reduce((total, category) => total + category.enrolledCount, 0)} /{" "}
              {categoryCapacity.reduce((total, category) => total + category.capacity, 0)}
            </span>
          </header>
          <div className="flex flex-col gap-3">
            {categoryCapacity.map(({ name, count, value }) => (
              <div key={name} className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {name}
                  </span>
                  <span className="font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {count}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      Number.parseInt(value, 10) >= 90
                        ? "bg-light-success dark:bg-dark-success"
                        : "bg-light-primary dark:bg-dark-primary"
                    }`}
                    style={{ width: value }}
                  />
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section
        aria-label="Agenda del día y actividad reciente"
        className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md items-stretch"
      >
        <article className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                sports_soccer
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                Entrenamientos de Hoy
              </h2>
            </div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
              {trainingSessions.length} grupos
            </span>
          </header>
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {trainingSessions.length > 0 ? (
              trainingSessions.map(({ id, time, group, coach, primary }) => (
                <div
                  key={id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-gutter-sm"
                >
                  <div className="flex items-center gap-gutter-sm flex-1 min-w-0 overflow-hidden">
                    <span className="font-mono text-mono-md px-2 py-1 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface shrink-0">
                      {time}
                    </span>
                    <div className="flex flex-col w-full min-w-0 overflow-hidden">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {group}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {coach}
                      </span>
                    </div>
                  </div>
                  <Link
                    href="/asistencia"
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded font-label text-label-sm shrink-0 ${
                      primary
                        ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90"
                        : "border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest"
                    }`}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      fact_check
                    </span>
                    <span>Pasar lista</span>
                  </Link>
                </div>
              ))
            ) : (
              <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No hay grupos activos.
              </p>
            )}
          </div>
        </article>

        <article className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg text-light-warning dark:text-dark-warning" aria-hidden="true">
                notifications_active
              </span>
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Actividad y Alertas
              </h2>
            </div>
            <Link
              href="/pagos"
              className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline"
            >
              Ver todo
            </Link>
          </header>
          <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {alerts.length > 0 ? (
              alerts.map(({ icon, color, title, details }) => (
                <div key={title} className="py-3 first:pt-0 last:pb-0 flex items-start gap-gutter-sm">
                  <span
                    className={`material-symbols-outlined text-title-lg ${color} shrink-0 mt-0.5`}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {title}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {details}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No hay alertas pendientes.
              </p>
            )}
          </div>
        </article>
      </section>
    </main>
  );
}
