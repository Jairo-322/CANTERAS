"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAdminUser } from "@/lib/session";
import { getOrCreateActiveSeason } from "@/lib/season";

const coachRoles = ["principal", "asistente", "preparador_fisico"] as const;

function isCoachRole(value: string): value is (typeof coachRoles)[number] {
  return coachRoles.some((role) => role === value);
}

export type RegisterCoachInput = {
  firstName: string;
  lastName: string;
  documentNumber: string;
  phone: string;
  email: string;
  specialty: string;
  active: string;
  trainingGroupId: string;
  groupRole: string;
};

export type UpdateCoachInput = Pick<
  RegisterCoachInput,
  | "firstName"
  | "lastName"
  | "documentNumber"
  | "phone"
  | "email"
  | "specialty"
  | "active"
>;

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

export async function registerCoach(input: RegisterCoachInput) {
  await requireAdminUser();
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del docente no son válidos.");
  }

  const firstName = requiredText(input.firstName, "Los nombres", 120);
  const lastName = requiredText(input.lastName, "Los apellidos", 120);
  const documentNumber = requiredText(input.documentNumber, "El DNI", 30).replace(
    /\s/g,
    "",
  );
  if (!/^\d{8}$/.test(documentNumber)) {
    throw new Error("El DNI debe contener exactamente 8 dígitos.");
  }

  const phone = requiredText(input.phone, "El teléfono", 40);
  const email = optionalText(input.email, "El correo", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("El correo electrónico no tiene un formato válido.");
  }

  const specialty = requiredText(input.specialty, "La especialidad", 100);
  const groupRole = input.groupRole;
  if (input.active !== "true" && input.active !== "false") {
    throw new Error("Selecciona un estado válido para el docente.");
  }
  if (!isCoachRole(groupRole)) {
    throw new Error("Selecciona un rol válido para el grupo.");
  }

  const trainingGroupId = optionalText(
    input.trainingGroupId,
    "El grupo de entrenamiento",
    64,
  );
  const active = input.active === "true";

  await prisma.$transaction(async (tx) => {
    let activeSeasonId: string | null = null;
    if (trainingGroupId) {
      const activeSeason = await getOrCreateActiveSeason(tx);

      const group = await tx.trainingGroup.findFirst({
        where: { id: trainingGroupId, seasonId: activeSeason.id },
        select: { id: true },
      });
      if (!group) {
        throw new Error("El grupo seleccionado no está disponible.");
      }
      activeSeasonId = activeSeason.id;
    }

    const existingPerson = await tx.person.findUnique({
      where: { documentNumber },
      select: { id: true, coach: { select: { id: true } } },
    });
    if (existingPerson?.coach) {
      throw new Error("Ya existe un docente registrado con este DNI.");
    }

    const person = await tx.person.upsert({
      where: { documentNumber },
      create: {
        documentType: "DNI",
        documentNumber,
        firstName,
        lastName,
        birthDate: new Date("1990-01-01T00:00:00.000Z"),
        gender: "no_especificado",
        phone,
        email,
      },
      update: { firstName, lastName, phone, email: email ?? undefined },
      select: { id: true },
    });
    const coach = await tx.coach.create({
      data: {
        personId: person.id,
        licenseLevel: "General",
        specialty,
        active,
      },
      select: { id: true },
    });

    if (trainingGroupId && activeSeasonId) {
      await tx.trainingGroupCoach.create({
        data: {
          trainingGroupId,
          coachId: coach.id,
          role: groupRole,
        },
      });
    }
  });

  revalidatePath("/docentes");
  revalidatePath("/categorias");
}

export async function updateCoach(coachId: string, input: UpdateCoachInput) {
  await requireAdminUser();
  const id = requiredText(coachId, "El docente", 64);
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del docente no son válidos.");
  }

  const firstName = requiredText(input.firstName, "Los nombres", 120);
  const lastName = requiredText(input.lastName, "Los apellidos", 120);
  const documentNumber = requiredText(input.documentNumber, "El DNI", 30).replace(
    /\s/g,
    "",
  );
  if (!/^\d{8}$/.test(documentNumber)) {
    throw new Error("El DNI debe contener exactamente 8 dígitos.");
  }
  const phone = requiredText(input.phone, "El teléfono", 40);
  const email = optionalText(input.email, "El correo", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("El correo electrónico no tiene un formato válido.");
  }
  const specialty = requiredText(input.specialty, "La especialidad", 100);
  if (input.active !== "true" && input.active !== "false") {
    throw new Error("Selecciona un estado válido para el docente.");
  }

  await prisma.$transaction(async (tx) => {
    const coach = await tx.coach.findUnique({
      where: { id },
      select: { personId: true },
    });
    if (!coach) {
      throw new Error("El docente que intentas editar ya no existe.");
    }

    const existingPerson = await tx.person.findUnique({
      where: { documentNumber },
      select: { id: true },
    });
    if (existingPerson && existingPerson.id !== coach.personId) {
      throw new Error("Ya existe una persona registrada con este DNI.");
    }

    await tx.person.update({
      where: { id: coach.personId },
      data: { documentNumber, firstName, lastName, phone, email },
    });
    await tx.coach.update({
      where: { id },
      data: {
        specialty,
        active: input.active === "true",
      },
    });
  });

  revalidatePath("/docentes");
  revalidatePath("/categorias");
  revalidatePath("/");
}

export async function toggleCoachStatus(coachId: string, isActive: boolean) {
  await requireAdminUser();
  const id = requiredText(coachId, "El docente", 64);
  if (typeof isActive !== "boolean") {
    throw new Error("El estado del docente no es válido.");
  }

  const coach = await prisma.coach.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!coach) {
    throw new Error("El docente que intentas actualizar ya no existe.");
  }

  await prisma.coach.update({
    where: { id },
    data: { active: isActive },
  });

  revalidatePath("/docentes");
  revalidatePath("/categorias");
  revalidatePath("/");
}

export async function deleteCoach(coachId: string) {
  await requireAdminUser();
  const id = requiredText(coachId, "El docente", 64);

  await prisma.$transaction(async (tx) => {
    const coach = await tx.coach.findUnique({
      where: { id },
      select: { personId: true },
    });
    if (!coach) {
      throw new Error("El docente que intentas eliminar ya no existe.");
    }

    await tx.trainingGroupCoach.deleteMany({ where: { coachId: id } });
    await tx.coach.delete({ where: { id } });

    const person = await tx.person.findUnique({
      where: { id: coach.personId },
      select: {
        player: { select: { id: true } },
        coach: { select: { id: true } },
        guardianLinks: { select: { id: true }, take: 1 },
      },
    });
    if (
      person &&
      !person.player &&
      !person.coach &&
      person.guardianLinks.length === 0
    ) {
      await tx.person.delete({ where: { id: coach.personId } });
    }
  });

  revalidatePath("/docentes");
  revalidatePath("/categorias");
  revalidatePath("/");
}
