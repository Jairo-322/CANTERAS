"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminUser } from "@/lib/session";
import { getOrCreateActiveSeason } from "@/lib/season";

const categoryGenders = ["Mixto", "Masculino", "Femenino"] as const;
const coachRoles = ["principal", "asistente", "preparador_fisico"] as const;

type CategoryGender = (typeof categoryGenders)[number];
type CoachRole = (typeof coachRoles)[number];

type CategoryInput = {
  id?: string;
  name: string;
  minAge: number;
  maxAge: number;
  referenceBirthYear: number;
  gender: CategoryGender;
  monthlyFee: number;
};

type TrainingGroupInput = {
  categoryId: string;
  name: string;
  scheduleText: string;
  trainingField: string;
  maxCapacity: number;
  coachId?: string;
};

function requiredText(value: unknown, label: string, maxLength = 120): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new Error(`${label} es obligatorio y no debe exceder ${maxLength} caracteres.`);
  }
  return value.trim();
}

function integerInRange(value: unknown, label: string, minimum: number, maximum: number): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(`${label} debe ser un número entero entre ${minimum} y ${maximum}.`);
  }
  return value;
}

function invalidateCategoryPages() {
  revalidatePath("/categorias");
  revalidatePath("/");
}

export async function upsertCategory(input: CategoryInput) {
  await requireAdminUser();
  const id = input.id ? requiredText(input.id, "El identificador", 64) : undefined;
  const name = requiredText(input.name, "El nombre de la categoría");
  const minAge = integerInRange(input.minAge, "La edad mínima", 4, 25);
  const maxAge = integerInRange(input.maxAge, "La edad máxima", minAge, 25);
  const referenceBirthYear = integerInRange(
    input.referenceBirthYear,
    "El año de nacimiento de referencia",
    1900,
    2100,
  );

  if (!categoryGenders.includes(input.gender)) {
    throw new Error("Selecciona una rama válida.");
  }
  if (
    typeof input.monthlyFee !== "number" ||
    !Number.isFinite(input.monthlyFee) ||
    input.monthlyFee < 0 ||
    input.monthlyFee > 99_999_999.99
  ) {
    throw new Error("La tarifa mensual debe ser un importe válido mayor o igual a cero.");
  }

  const duplicate = await prisma.category.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(id ? { id: { not: id } } : {}),
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new Error("Ya existe una categoría con ese nombre.");
  }

  const data = { name, minAge, maxAge, referenceBirthYear, gender: input.gender, monthlyFee: input.monthlyFee };
  const category = id
    ? await prisma.category.update({ where: { id }, data })
    : await prisma.category.create({ data });

  invalidateCategoryPages();
  return { id: category.id };
}

export async function createTrainingGroup(input: TrainingGroupInput) {
  await requireAdminUser();
  const categoryId = requiredText(input.categoryId, "La categoría", 64);
  const name = requiredText(input.name, "El nombre del grupo");
  const scheduleText = requiredText(input.scheduleText, "El horario", 250);
  const trainingField = requiredText(input.trainingField, "La cancha", 120);
  const maxCapacity = integerInRange(input.maxCapacity, "La capacidad máxima", 1, 1000);
  const coachId = input.coachId ? requiredText(input.coachId, "El docente", 64) : undefined;

  const group = await prisma.$transaction(async (tx) => {
    const category = await tx.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      throw new Error("La categoría seleccionada ya no existe.");
    }

    const season = await getOrCreateActiveSeason(tx);

    if (coachId) {
      const coach = await tx.coach.findFirst({
        where: { id: coachId, active: true },
        select: { id: true },
      });
      if (!coach) {
        throw new Error("El docente seleccionado no existe o no está activo.");
      }
    }

    const createdGroup = await tx.trainingGroup.create({
      data: {
        categoryId,
        seasonId: season.id,
        name,
        scheduleText,
        trainingField,
        maxCapacity,
      },
    });
    if (coachId) {
      await tx.trainingGroupCoach.create({
        data: { trainingGroupId: createdGroup.id, coachId, role: "principal" },
      });
    }
    return createdGroup;
  });

  invalidateCategoryPages();
  return { id: group.id };
}

export async function updateTrainingGroup(
  input: TrainingGroupInput & { id: string },
) {
  await requireAdminUser();
  const id = requiredText(input.id, "El grupo", 64);
  const categoryId = requiredText(input.categoryId, "La categoría", 64);
  const name = requiredText(input.name, "El nombre del grupo");
  const scheduleText = requiredText(input.scheduleText, "El horario", 250);
  const trainingField = requiredText(input.trainingField, "La cancha", 120);
  const maxCapacity = integerInRange(
    input.maxCapacity,
    "La capacidad máxima",
    1,
    1000,
  );
  const coachId = input.coachId
    ? requiredText(input.coachId, "El docente", 64)
    : undefined;

  await prisma.$transaction(async (tx) => {
    const group = await tx.trainingGroup.findUnique({
      where: { id },
      select: { id: true, categoryId: true },
    });
    if (!group) {
      throw new Error("El grupo seleccionado ya no existe.");
    }
    if (group.categoryId !== categoryId) {
      throw new Error("El grupo no pertenece a la categoría seleccionada.");
    }

    if (coachId) {
      const coach = await tx.coach.findFirst({
        where: { id: coachId, active: true },
        select: { id: true },
      });
      if (!coach) {
        throw new Error("El docente seleccionado no existe o no está activo.");
      }
    }

    await tx.trainingGroup.update({
      where: { id },
      data: { name, scheduleText, trainingField, maxCapacity },
    });
    await tx.trainingGroupCoach.deleteMany({
      where: { trainingGroupId: id, role: "principal" },
    });
    if (coachId) {
      await tx.trainingGroupCoach.create({
        data: { trainingGroupId: id, coachId, role: "principal" },
      });
    }
  });

  invalidateCategoryPages();
  return { id };
}

export async function deleteCategory(categoryId: string) {
  await requireAdminUser();
  const id = requiredText(categoryId, "La categoría", 64);

  await prisma.$transaction(async (tx) => {
    const category = await tx.category.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!category) {
      throw new Error("La categoría que intentas eliminar ya no existe.");
    }

    const enrollmentCount = await tx.playerEnrollment.count({
      where: { categoryId: id },
    });
    if (enrollmentCount > 0) {
      throw new Error(
        "No se puede eliminar la categoría porque tiene alumnos matriculados. Retira o traslada sus matrículas antes de continuar.",
      );
    }

    const groups = await tx.trainingGroup.findMany({
      where: { categoryId: id },
      select: { id: true },
    });
    const groupIds = groups.map(({ id: groupId }) => groupId);
    if (groupIds.length > 0) {
      const sessions = await tx.trainingSession.findMany({
        where: { trainingGroupId: { in: groupIds } },
        select: { id: true },
      });
      const sessionIds = sessions.map(({ id: sessionId }) => sessionId);

      if (sessionIds.length > 0) {
        await tx.attendance.deleteMany({
          where: { trainingSessionId: { in: sessionIds } },
        });
        await tx.trainingSession.deleteMany({
          where: { id: { in: sessionIds } },
        });
      }

      await tx.trainingGroupCoach.deleteMany({
        where: { trainingGroupId: { in: groupIds } },
      });
      await tx.trainingGroup.deleteMany({ where: { id: { in: groupIds } } });
    }

    await tx.category.delete({ where: { id } });
  });

  revalidatePath("/categorias");
  revalidatePath("/jugadores");
  revalidatePath("/");
}

export async function deleteTrainingGroup(groupId: string) {
  await requireAdminUser();
  const id = requiredText(groupId, "El grupo", 64);

  await prisma.$transaction(async (tx) => {
    const group = await tx.trainingGroup.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!group) {
      throw new Error("El grupo que intentas eliminar ya no existe.");
    }

    const enrollmentCount = await tx.playerEnrollment.count({
      where: { trainingGroupId: id },
    });
    if (enrollmentCount > 0) {
      throw new Error(
        "No se puede eliminar este grupo porque tiene alumnos matriculados. Retira o traslada sus matrículas antes de continuar.",
      );
    }

    const sessions = await tx.trainingSession.findMany({
      where: { trainingGroupId: id },
      select: { id: true },
    });
    const sessionIds = sessions.map(({ id: sessionId }) => sessionId);
    if (sessionIds.length > 0) {
      await tx.attendance.deleteMany({
        where: { trainingSessionId: { in: sessionIds } },
      });
      await tx.trainingSession.deleteMany({
        where: { id: { in: sessionIds } },
      });
    }

    await tx.trainingGroupCoach.deleteMany({
      where: { trainingGroupId: id },
    });
    await tx.trainingGroup.delete({ where: { id } });
  });

  revalidatePath("/categorias");
}

export async function assignCoachToGroup(
  trainingGroupId: string,
  coachId: string,
  role: CoachRole,
) {
  await requireAdminUser();
  const groupId = requiredText(trainingGroupId, "El grupo", 64);
  const selectedCoachId = requiredText(coachId, "El docente", 64);
  if (!coachRoles.includes(role)) {
    throw new Error("Selecciona un rol válido para el docente.");
  }

  await prisma.$transaction(async (tx) => {
    const group = await tx.trainingGroup.findUnique({
      where: { id: groupId },
      select: { id: true },
    });
    if (!group) {
      throw new Error("El grupo seleccionado ya no existe.");
    }

    const coach = await tx.coach.findFirst({
      where: { id: selectedCoachId, active: true },
      select: { id: true },
    });
    if (!coach) {
      throw new Error("El docente seleccionado no existe o no está activo.");
    }

    const duplicate = await tx.trainingGroupCoach.findUnique({
      where: {
        trainingGroupId_coachId_role: {
          trainingGroupId: groupId,
          coachId: selectedCoachId,
          role,
        },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new Error("Ese docente ya tiene ese rol asignado a este grupo.");
    }

    await tx.trainingGroupCoach.deleteMany({
      where: { trainingGroupId: groupId, role },
    });
    await tx.trainingGroupCoach.create({
      data: { trainingGroupId: groupId, coachId: selectedCoachId, role },
    });
  });

  invalidateCategoryPages();
}
