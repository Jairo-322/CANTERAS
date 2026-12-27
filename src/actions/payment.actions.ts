"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus } from "@/generated/prisma/client";
import { addCalendarMonths } from "@/lib/calendar-date";
import { prisma } from "@/lib/prisma";
import { requireAdminUser } from "@/lib/session";
import {
  getActiveSeason,
  getOrCreateActiveSeason,
} from "@/lib/season";

const paymentMethods = [
  "efectivo",
  "yape_plin",
  "transferencia",
  "tarjeta",
] as const;

type PaymentMethod = (typeof paymentMethods)[number];

type RenewalCandidate = {
  playerId: string;
  periodLabel: string;
  dueDate: Date;
  amountDue: number;
};

type RegisterPaymentInput = {
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  paidAt: string;
};

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new Error(`${label} es obligatorio y no debe exceder ${maxLength} caracteres.`);
  }
  return value.trim();
}

function optionalText(value: unknown, label: string, maxLength: number): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new Error(`${label} no debe exceder ${maxLength} caracteres.`);
  }
  return value.trim() || null;
}

function dateOnly(value: unknown): Date {
  const dateKey = requiredText(value, "La fecha de pago", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error("La fecha de pago no tiene un formato válido.");
  }

  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 5));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("La fecha de pago no es válida.");
  }
  return date;
}

function amountInCents(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 99_999_999.99 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 0.00001
  ) {
    throw new Error("El monto pagado debe ser válido y tener máximo dos decimales.");
  }
  return Math.round(value * 100);
}

function dateKeyInLima(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

function monthlyPeriodLabel(dueDate: Date): string {
  const month = new Intl.DateTimeFormat("es-PE", {
    month: "long",
    timeZone: "UTC",
  }).format(dueDate);
  const year = dueDate.getUTCFullYear();
  return `${month.charAt(0).toLocaleUpperCase("es")}${month.slice(1)} ${year}`;
}

function monthlyAmount(
  monthlyFee: number,
  paymentPlan: "regular" | "beca",
): number {
  return paymentPlan === "beca"
    ? Math.round((monthlyFee * 100) / 2) / 100
    : monthlyFee;
}

async function renewalCandidates(
  db: typeof prisma,
  seasonId: string,
): Promise<RenewalCandidate[]> {
  const players = await db.player.findMany({
    where: {
      status: "activo",
      enrollments: {
        some: { seasonId, status: "vigente" },
      },
    },
    select: {
      id: true,
      paymentPlan: true,
      enrollments: {
        where: { seasonId, status: "vigente" },
        take: 1,
        select: {
          category: { select: { monthlyFee: true } },
        },
      },
      invoices: {
        where: {
          concept: {
            in: ["Mensualidad", "Matrícula y mensualidad"],
          },
          status: InvoiceStatus.pagado,
        },
        orderBy: { dueDate: "desc" },
        take: 1,
        select: { dueDate: true },
      },
    },
  });

  const candidates: RenewalCandidate[] = [];
  for (const player of players) {
    const paidMonthlyInvoice = player.invoices[0];
    const category = player.enrollments[0]?.category;
    if (!paidMonthlyInvoice || !category) continue;

    const previousDueDateKey = paidMonthlyInvoice.dueDate
      .toISOString()
      .slice(0, 10);
    const dueDate = addCalendarMonths(previousDueDateKey, 1);
    const periodLabel = monthlyPeriodLabel(dueDate);

    candidates.push({
      playerId: player.id,
      periodLabel,
      dueDate,
      amountDue: monthlyAmount(
        Number(category.monthlyFee),
        player.paymentPlan,
      ),
    });
  }

  if (candidates.length === 0) return [];

  const existingInvoices = await db.invoice.findMany({
    where: {
      OR: candidates.map((candidate) => ({
        playerId: candidate.playerId,
        OR: [
          { dueDate: candidate.dueDate },
          { periodLabel: candidate.periodLabel },
        ],
      })),
    },
    select: {
      playerId: true,
      dueDate: true,
      periodLabel: true,
    },
  });

  const existingKeys = new Set(
    existingInvoices.flatMap((invoice) => [
      `${invoice.playerId}:${invoice.dueDate.toISOString().slice(0, 10)}`,
      `${invoice.playerId}:${invoice.periodLabel}`,
    ]),
  );

  return candidates.filter(
    (candidate) =>
      !existingKeys.has(
        `${candidate.playerId}:${candidate.dueDate.toISOString().slice(0, 10)}`,
      ) &&
      !existingKeys.has(`${candidate.playerId}:${candidate.periodLabel}`),
  );
}

export async function previewNextMonthlyInvoices() {
  await requireAdminUser();

  const season = await getActiveSeason();
  const candidates = await renewalCandidates(prisma, season.id);
  const estimatedTotalCents = candidates.reduce(
    (total, candidate) =>
      total + Math.round(candidate.amountDue * 100),
    0,
  );

  return {
    eligibleCount: candidates.length,
    estimatedTotal: estimatedTotalCents / 100,
  };
}

export async function renewNextMonthlyInvoices() {
  await requireAdminUser();

  const season = await getActiveSeason();
  const candidates = await renewalCandidates(prisma, season.id);
  const result = await prisma.invoice.createMany({
    data: candidates.map((candidate) => ({
      playerId: candidate.playerId,
      concept: "Mensualidad",
      periodLabel: candidate.periodLabel,
      dueDate: candidate.dueDate,
      amountDue: candidate.amountDue,
      status: InvoiceStatus.pendiente,
    })),
  });

  revalidatePath("/pagos");
  revalidatePath("/jugadores");
  revalidatePath("/");
  revalidatePath("/", "layout");
  return {
    createdCount: result.count,
    skippedCount: candidates.length - result.count,
  };
}

export async function registerPayment(input: RegisterPaymentInput) {
  await requireAdminUser();
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del pago no son válidos.");
  }
  const invoiceId = requiredText(input.invoiceId, "La cuota", 64);
  const paidCents = amountInCents(input.amount);
  const paymentDate = dateOnly(input.paidAt);
  if (!paymentMethods.includes(input.method)) {
    throw new Error("Selecciona un método de pago válido.");
  }
  const referenceCode = optionalText(
    input.reference,
    "El código de operación",
    100,
  );

  await prisma.$transaction(async (tx) => {
    const season = await getOrCreateActiveSeason(tx);

    const invoice = await tx.invoice.findFirst({
      where: {
        id: invoiceId,
        player: {
          enrollments: {
            some: { seasonId: season.id, status: "vigente" },
          },
        },
      },
      include: {
        player: { select: { status: true } },
        payments: { select: { amountPaid: true } },
      },
    });
    if (!invoice) {
      throw new Error("La cuota no existe o no pertenece a una matrícula vigente.");
    }
    if (invoice.player.status === "inactivo") {
      throw new Error("No se pueden registrar pagos para un jugador inactivo.");
    }

    const amountDueCents = Math.round(Number(invoice.amountDue) * 100);
    const paidSoFarCents = invoice.payments.reduce(
      (total, payment) => total + Math.round(Number(payment.amountPaid) * 100),
      0,
    );
    const balanceCents = Math.max(0, amountDueCents - paidSoFarCents);
    if (balanceCents === 0) {
      throw new Error("La cuota ya está pagada.");
    }
    if (paidCents > balanceCents) {
      throw new Error("El monto supera el saldo pendiente de la cuota.");
    }

    await tx.payment.create({
      data: {
        invoiceId: invoice.id,
        amountPaid: paidCents / 100,
        paymentDate,
        paymentMethod: input.method,
        referenceCode,
      },
    });

    const remainingCents = balanceCents - paidCents;
    const todayKey = dateKeyInLima(new Date());
    const dueDateKey = invoice.dueDate.toISOString().slice(0, 10);
    const nextStatus =
      remainingCents === 0
        ? InvoiceStatus.pagado
        : dueDateKey < todayKey
          ? InvoiceStatus.vencido
          : InvoiceStatus.pendiente;

    await tx.invoice.update({
      where: { id: invoice.id },
      data: { status: nextStatus },
    });
  });

  revalidatePath("/pagos");
  revalidatePath("/jugadores");
  revalidatePath("/");
  revalidatePath("/", "layout");
}
