import { connection } from "next/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import NewPlayerForm from "./NewPlayerForm";
import AdminOnly from "@/components/auth/AdminOnly";

function NewPlayerSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando formulario de inscripción"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-14 w-2/3 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg">
        <div className="xl:col-span-8 flex flex-col gap-gutter-md">
          <div className={`${panelClasses} h-96`} />
          <div className={`${panelClasses} h-64`} />
          <div className={`${panelClasses} h-64`} />
        </div>
        <div className={`${panelClasses} xl:col-span-4 h-80`} />
      </div>
    </main>
  );
}

type SearchParams = Promise<{ editId?: string | string[] }>;

function dateInputValue(date: Date | null): string {
  if (!date) return "";
  const limaDate = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 12),
  );
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(limaDate);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

async function NewPlayerPageContent({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();
  const params = await searchParams;
  const editId = Array.isArray(params.editId) ? params.editId[0] : params.editId;

  const season = await getActiveSeason();
  const [categories, player] = await Promise.all([
    prisma.category.findMany({
      where: { trainingGroups: { some: { seasonId: season.id } } },
      orderBy: { minAge: "asc" },
      include: {
        trainingGroups: {
          where: { seasonId: season.id },
          orderBy: { name: "asc" },
        },
      },
    }),
    editId
      ? prisma.player.findUnique({
          where: { id: editId },
          include: {
            person: true,
            guardians: {
              orderBy: { isEmergencyContact: "desc" },
              take: 1,
              include: { guardianPerson: true },
            },
            enrollments: {
              orderBy: { enrolledAt: "desc" },
              include: { category: true, trainingGroup: true, season: true },
            },
          },
        })
      : Promise.resolve(null),
  ]);
  if (editId && !player) {
    notFound();
  }

  const enrollment = player?.enrollments.find(
    ({ seasonId }) => seasonId === season.id,
  );
  const guardian = player?.guardians[0];
  const categoryOptions = categories.map((category) => ({
    id: category.id,
    name: category.name,
    minAge: category.minAge,
    maxAge: category.maxAge,
    referenceBirthYear: category.referenceBirthYear,
    monthlyFee: Number(category.monthlyFee),
    groups: category.trainingGroups.map((group) => ({
      id: group.id,
      name: trainingGroupLabel(group.name),
      scheduleText: group.scheduleText,
    })),
  }));

  return (
    <NewPlayerForm
      categories={categoryOptions}
      editing={
        player
          ? {
              id: player.id,
              player: {
                firstName: player.person.firstName,
                lastName: player.person.lastName,
                documentType: player.person.documentType,
                documentNumber: player.person.documentNumber,
                birthDate: dateInputValue(player.person.birthDate),
                gender:
                  player.person.gender === "masculino"
                    ? "Masculino"
                    : "Femenino",
                photoUrl: player.person.photoUrl,
                position: player.position,
                dominantFoot: player.dominantFoot,
                jerseyNumber:
                  player.jerseyNumber === null ? "" : String(player.jerseyNumber),
                medicalNotes: player.medicalNotes ?? "",
                status: player.status,
              },
              guardian: guardian
                ? {
                    firstName: guardian.guardianPerson.firstName,
                    lastName: guardian.guardianPerson.lastName,
                    documentType: guardian.guardianPerson.documentType,
                    documentNumber: guardian.guardianPerson.documentNumber,
                    birthDate: dateInputValue(guardian.guardianPerson.birthDate),
                    gender:
                      guardian.guardianPerson.gender === "masculino"
                        ? "Masculino"
                        : guardian.guardianPerson.gender === "femenino"
                          ? "Femenino"
                          : "No especificado",
                    phone: guardian.guardianPerson.phone ?? "",
                    email: guardian.guardianPerson.email ?? "",
                    relationship: guardian.relationship,
                    isEmergencyContact: guardian.isEmergencyContact,
                  }
                : null,
              categoryId: enrollment?.categoryId ?? "",
              trainingGroupId: enrollment?.trainingGroupId ?? "",
              paymentPlan: player.paymentPlan,
            }
          : null
      }
      key={player?.id ?? "new"}
    />
  );
}

export default function NewPlayerPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <AdminOnly fallback={<NewPlayerSkeleton />}>
      <NewPlayerPageContent searchParams={searchParams} />
    </AdminOnly>
  );
}
