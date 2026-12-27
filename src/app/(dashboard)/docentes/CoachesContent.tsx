import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import CoachesClient from "./CoachesClient";

export default async function CoachesContent() {
  await connection();

  const activeSeason = await getActiveSeason();
  const coaches = await prisma.coach.findMany({
    orderBy: [{ active: "desc" }, { person: { lastName: "asc" } }],
    include: {
      person: true,
      trainingGroups: {
        where: { trainingGroup: { seasonId: activeSeason.id } },
        include: {
          trainingGroup: {
            include: { category: { select: { name: true } } },
          },
        },
      },
    },
  });

  return (
    <CoachesClient
      coaches={coaches.map((coach) => ({
        id: coach.id,
        firstName: coach.person.firstName,
        lastName: coach.person.lastName,
        documentNumber: coach.person.documentNumber,
        phone: coach.person.phone,
        specialty: coach.specialty,
        active: coach.active,
        trainingGroups: coach.trainingGroups.map(({ trainingGroup }) => ({
          id: trainingGroup.id,
          name: trainingGroupLabel(trainingGroup.name),
          categoryName: trainingGroup.category.name,
        })),
      }))}
    />
  );
}
