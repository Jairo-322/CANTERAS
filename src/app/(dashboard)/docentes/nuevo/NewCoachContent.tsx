import { connection } from "next/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import CoachForm from "../CoachForm";

export default async function NewCoachContent({
  searchParams,
}: {
  searchParams: Promise<{ editId?: string | string[] }>;
}) {
  await connection();
  const params = await searchParams;
  const editId = Array.isArray(params.editId) ? params.editId[0] : params.editId;

  const season = await getActiveSeason();
  const [coach, groups] = await Promise.all([
    editId
      ? prisma.coach.findUnique({
          where: { id: editId },
          select: {
            id: true,
            specialty: true,
            active: true,
            person: {
              select: {
                firstName: true,
                lastName: true,
                documentNumber: true,
                phone: true,
                email: true,
              },
            },
          },
        })
      : Promise.resolve(null),
    prisma.trainingGroup.findMany({
      where: { seasonId: season.id },
      orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
      include: { category: { select: { name: true } } },
    }),
  ]);
  if (editId && !coach) {
    notFound();
  }

  return (
    <CoachForm
      trainingGroups={groups.map((group) => ({
        id: group.id,
        name: trainingGroupLabel(group.name),
        categoryName: group.category.name,
      }))}
      editing={
        coach
          ? {
              id: coach.id,
              firstName: coach.person.firstName,
              lastName: coach.person.lastName,
              documentNumber: coach.person.documentNumber,
              phone: coach.person.phone ?? "",
              email: coach.person.email ?? "",
              specialty: coach.specialty,
              active: coach.active,
            }
          : null
      }
    />
  );
}
