import { connection } from "next/server";
import { InvoiceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import PlayersClient from "./PlayersClient";
import AdminOnly from "@/components/auth/AdminOnly";

function PlayersSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando jugadores"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-14 w-2/3 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <div className={`${panelClasses} h-12`} />
      <div className={`${panelClasses} h-24`} />
      <div className={`${panelClasses} h-96`} />
    </main>
  );
}

function limaDateKey(date: Date): string {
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

function ageOnDate(birthDate: Date, currentDateKey: string): number {
  const [birthYear, birthMonth, birthDay] = [
    birthDate.getUTCFullYear(),
    birthDate.getUTCMonth() + 1,
    birthDate.getUTCDate(),
  ];
  const [currentYear, currentMonth, currentDay] = currentDateKey.split("-").map(Number);
  return (
    currentYear -
    birthYear -
    (currentMonth < birthMonth ||
    (currentMonth === birthMonth && currentDay < birthDay)
      ? 1
      : 0)
  );
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

type PlayerListItem = {
  id: string;
  name: string;
  photoUrl: string | null;
  dni: string;
  age: number | null;
  dob: string;
  categoryId: string;
  category: string;
  group: string;
  position: string;
  foot: string;
  guardian: string;
  phone: string;
  sportStatus: "Activo" | "Lesionado" | "Inactivo";
  paymentStatus: "Al día" | "Pendiente" | "Vencido" | "Suspendido";
  belongs: boolean;
};

type CategoryOption = {
  id: string;
  name: string;
  count: number;
};

type SearchParams = Promise<{ categoryId?: string | string[] }>;

async function PlayersPageContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();
  const params = await searchParams;
  const rawCategoryId = Array.isArray(params.categoryId)
    ? params.categoryId[0]
    : params.categoryId;
  const categoryId =
    typeof rawCategoryId === "string" &&
    rawCategoryId.trim().length > 0 &&
    rawCategoryId.trim().length <= 64
      ? rawCategoryId.trim()
      : null;

  const season = await getActiveSeason();

  const [enrollments, categories, categoryEnrollments] = await Promise.all([
    prisma.playerEnrollment.findMany({
      where: { seasonId: season.id, ...(categoryId ? { categoryId } : {}) },
      orderBy: { player: { person: { lastName: "asc" } } },
      include: {
        category: true,
        trainingGroup: true,
        player: {
          include: {
            person: true,
            guardians: {
              orderBy: { isEmergencyContact: "desc" },
              take: 1,
              include: { guardianPerson: true },
            },
            invoices: {
              where: {
                concept: { in: ["Mensualidad", "Matrícula y mensualidad"] },
              },
              orderBy: { dueDate: "desc" },
              select: { status: true, dueDate: true },
            },
          },
        },
      },
    }),
    prisma.category.findMany({
      orderBy: { minAge: "asc" },
      select: { id: true, name: true },
    }),
    prisma.playerEnrollment.groupBy({
      by: ["categoryId"],
      where: { seasonId: season.id },
      _count: { _all: true },
    }),
  ]);
  const enrollmentCounts = new Map(
    categoryEnrollments.map(({ categoryId: id, _count }) => [id, _count._all]),
  );
  const categoryOptions: CategoryOption[] = categories.map((category) => ({
    ...category,
    count: enrollmentCounts.get(category.id) ?? 0,
  }));
  const todayKey = limaDateKey(new Date());
  const players: PlayerListItem[] = enrollments.map(({ player, category, trainingGroup }) => {
    const guardian = player.guardians[0]?.guardianPerson;
    const overdueInvoice = player.invoices.find(
      ({ status }) => status === InvoiceStatus.vencido,
    );
    const pendingInvoice = player.invoices.find(
      ({ status }) =>
        status === InvoiceStatus.pendiente ||
        status === InvoiceStatus.parcial,
    );
    const invoice = overdueInvoice ?? pendingInvoice ?? player.invoices[0];
    const paymentStatus: PlayerListItem["paymentStatus"] =
      player.status === "inactivo"
        ? "Suspendido"
        : invoice?.status === InvoiceStatus.vencido
        ? "Vencido"
        : invoice?.status === InvoiceStatus.pendiente ||
            invoice?.status === InvoiceStatus.parcial
          ? "Pendiente"
          : "Al día";
    const sportStatus: PlayerListItem["sportStatus"] =
      player.status === "lesionado"
        ? "Lesionado"
        : player.status === "inactivo"
          ? "Inactivo"
          : "Activo";

    return {
      id: player.id,
      name: `${player.person.firstName} ${player.person.lastName}`,
      photoUrl: player.person.photoUrl,
      dni: player.person.documentNumber,
      age: player.person.birthDate
        ? ageOnDate(player.person.birthDate, todayKey)
        : null,
      dob: player.person.birthDate
        ? formatDate(player.person.birthDate)
        : "Sin fecha",
      categoryId: category.id,
      category: category.name,
      group: trainingGroupLabel(trainingGroup.name),
      position: player.position,
      foot: player.dominantFoot,
      guardian: guardian
        ? `${guardian.firstName} ${guardian.lastName}`
        : "Sin apoderado",
      phone: guardian?.phone ?? "Sin teléfono",
      sportStatus,
      paymentStatus,
      belongs: player.status !== "inactivo",
    };
  });

  return (
    <PlayersClient
      key={categoryId ?? "all"}
      players={players}
      categories={categoryOptions}
      initialCategoryId={categoryId}
      initialCategoryName={
        categoryOptions.find((category) => category.id === categoryId)?.name ?? null
      }
    />
  );
}

export default function PlayersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <AdminOnly fallback={<PlayersSkeleton />}>
      <PlayersPageContent searchParams={searchParams} />
    </AdminOnly>
  );
}
