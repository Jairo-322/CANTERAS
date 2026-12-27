import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { trainingGroupLabel } from "@/lib/training-group-label";
import { connection } from "next/server";
import CategoriesClient from "./CategoriesClient";

export default async function CategoriesContent() {
  await connection();

  const activeSeason = await getActiveSeason();

  const [categories, coaches] = await Promise.all([
    prisma.category.findMany({
      orderBy: { minAge: "asc" },
      include: {
        trainingGroups: {
          where: { seasonId: activeSeason.id },
          orderBy: { name: "asc" },
          include: {
            _count: {
              select: { enrollments: { where: { status: "vigente" } } },
            },
            coaches: {
              include: {
                coach: { include: { person: true } },
              },
            },
          },
        },
      },
    }),
    prisma.coach.findMany({
      where: { active: true },
      orderBy: { person: { lastName: "asc" } },
      include: { person: true },
    }),
  ]);

  const categoryData = categories.map((category) => {
    const gender = category.gender.toLocaleLowerCase("es");
    const branch: "Masculino" | "Femenino" | "Mixto" =
      gender === "masculino"
        ? "Masculino"
        : gender === "femenino"
          ? "Femenino"
          : "Mixto";
    const groups = category.trainingGroups.map((group) => ({
      id: group.id,
      name: trainingGroupLabel(group.name),
      schedule: group.scheduleText,
      pitch: group.trainingField,
      enrolled: group._count.enrollments,
      capacity: group.maxCapacity,
      coaches: group.coaches.map(({ coach, role }) => ({
        coachId: coach.id,
        name: `${coach.person.firstName} ${coach.person.lastName}`,
        role,
      })),
    }));
    const enrolled = groups.reduce((sum, group) => sum + group.enrolled, 0);
    const capacity = groups.reduce((sum, group) => sum + group.capacity, 0);
    const scheduleText = groups.map((group) => group.schedule).join(" ");

    return {
      id: category.id,
      name: category.name,
      branch,
      minAge: category.minAge,
      maxAge: category.maxAge,
      referenceBirthYear: category.referenceBirthYear,
      enrolled,
      capacity,
      fee: Number(category.monthlyFee),
      dayFilter: /Mar|Jue|Sáb/.test(scheduleText) ? "Mar-Jue-Sáb" : "Lun-Mié-Vie",
      groups,
    };
  });

  const coachData = coaches.map((coach) => ({
    id: coach.id,
    name: `${coach.person.firstName} ${coach.person.lastName}`,
  }));

  return (
    <CategoriesClient
      categories={categoryData}
      activeCoaches={coachData}
    />
  );
}
