import { connection } from "next/server";
import { InvoiceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import AttendanceClient from "./AttendanceClient";

type SearchParams = Promise<{
  categoryId?: string | string[];
  groupId?: string | string[];
  date?: string | string[];
}>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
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

function validDateKey(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? value
    : null;
}

function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function limaDayStart(dateKey: string): Date {
  const date = dateFromKey(dateKey);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 5));
}

function ageOnDate(birthDate: Date, dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  let age = year - birthDate.getUTCFullYear();
  if (
    month < birthDate.getUTCMonth() + 1 ||
    (month === birthDate.getUTCMonth() + 1 && day < birthDate.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

function initials(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toLocaleUpperCase("es");
}

export default async function AttendanceContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();
  const params = await searchParams;
  const season = await getActiveSeason();

  const categories = await prisma.category.findMany({
    orderBy: { minAge: "asc" },
    include: {
      trainingGroups: {
        where: { seasonId: season.id },
        orderBy: { name: "asc" },
        include: {
          coaches: {
            where: { role: "principal" },
            include: { coach: { include: { person: true } } },
          },
        },
      },
    },
  });
  const selectedCategory =
    categories.find(({ id }) => id === firstValue(params.categoryId)) ??
    categories.find(({ trainingGroups }) => trainingGroups.length > 0) ??
    categories[0];
  const selectedGroup =
    selectedCategory?.trainingGroups.find(
      ({ id }) => id === firstValue(params.groupId),
    ) ?? selectedCategory?.trainingGroups[0];
  const sessionDate =
    validDateKey(firstValue(params.date)) ?? limaDateKey(new Date());

  let players: {
    id: string;
    name: string;
    initials: string;
    age: number | null;
    year: number | null;
    dorsal: string;
    status: "presente" | "tarde" | "justificada" | "injustificada";
    note: string;
    hasOverdueInvoice: boolean;
    hasMedicalNotes: boolean;
  }[] = [];
  let topic = "";

  if (selectedCategory && selectedGroup) {
    const sessionStart = limaDayStart(sessionDate);
    const sessionEnd = new Date(sessionStart);
    sessionEnd.setUTCDate(sessionEnd.getUTCDate() + 1);
    const session = await prisma.trainingSession.findFirst({
      where: {
        trainingGroupId: selectedGroup.id,
        sessionDate: { gte: sessionStart, lt: sessionEnd },
      },
      orderBy: { sessionDate: "asc" },
      include: { attendances: true },
    });
    topic = session?.topic ?? "";

    const enrollments = await prisma.playerEnrollment.findMany({
      where: {
        seasonId: season.id,
        categoryId: selectedCategory.id,
        trainingGroupId: selectedGroup.id,
        status: "vigente",
        player: { status: { not: "inactivo" } },
      },
      orderBy: { player: { person: { lastName: "asc" } } },
      include: {
        player: {
          include: {
            person: true,
            invoices: {
              where: { status: InvoiceStatus.vencido },
              select: { id: true },
            },
            attendances: {
              where: { trainingSessionId: session?.id ?? "" },
            },
          },
        },
      },
    });

    players = enrollments.map(({ player }) => {
      const { firstName, lastName, birthDate } = player.person;
      const attendance = player.attendances[0];
      return {
        id: player.id,
        name: `${firstName} ${lastName}`,
        initials: initials(firstName, lastName),
        age: birthDate ? ageOnDate(birthDate, sessionDate) : null,
        year: birthDate?.getUTCFullYear() ?? null,
        dorsal: player.jerseyNumber === null ? "—" : String(player.jerseyNumber).padStart(2, "0"),
        status: attendance?.status ?? "presente",
        note: attendance?.notes ?? "",
        hasOverdueInvoice: player.invoices.length > 0,
        hasMedicalNotes: Boolean(player.medicalNotes?.trim()),
      };
    });
  }

  const groupOptions = (selectedCategory?.trainingGroups ?? []).map((group) => ({
    id: group.id,
    name: trainingGroupLabel(group.name),
    schedule: group.scheduleText,
    coach:
      group.coaches[0]
        ? `${group.coaches[0].coach.person.firstName} ${group.coaches[0].coach.person.lastName}`
        : null,
  }));

  return (
    <AttendanceClient
      categories={categories.map(({ id, name }) => ({ id, name }))}
      groups={groupOptions}
      categoryId={selectedCategory?.id ?? ""}
      trainingGroupId={selectedGroup?.id ?? ""}
      sessionDate={sessionDate}
      topic={topic}
      players={players}
    />
  );
}
