"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { requireAdminUser } from "@/lib/session";

const userRoles = ["ADMIN", "DOCENTE"] as const;
type UserRole = (typeof userRoles)[number];

export type CreateUserAccountInput = {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  coachId?: string;
};

export type UpdatedUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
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

function optionalText(value: unknown, label: string, maxLength: number): string {
  if (value === undefined || value === null || value === "") {
    return "";
  }
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new Error(`${label} no debe exceder ${maxLength} caracteres.`);
  }
  return value.trim();
}

function validEmail(value: unknown): string {
  const email = requiredText(value, "El correo electrónico", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("El correo electrónico no tiene un formato válido.");
  }
  return email;
}

function validPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 12 || value.length > 1024) {
    throw new Error("La contraseña debe tener entre 12 y 1024 caracteres.");
  }
  return value;
}

function validRole(value: unknown): value is UserRole {
  return typeof value === "string" && userRoles.some((role) => role === value);
}

export async function createUserAccount(input: CreateUserAccountInput): Promise<void> {
  await requireAdminUser();
  if (!input || typeof input !== "object") {
    throw new Error("Los datos de la cuenta no son válidos.");
  }
  if (!validRole(input.role)) {
    throw new Error("Selecciona un rol válido.");
  }

  const password = validPassword(input.password);
  const coachId = optionalText(input.coachId, "El docente", 64);
  if (coachId && input.role !== "DOCENTE") {
    throw new Error("Solo una cuenta DOCENTE puede vincularse a una ficha de docente.");
  }

  let name = optionalText(input.name, "El nombre", 120);
  let email = optionalText(input.email, "El correo electrónico", 254).toLowerCase();
  if (coachId) {
    const coach = await prisma.coach.findFirst({
      where: { id: coachId, active: true },
      select: {
        person: { select: { firstName: true, lastName: true, email: true } },
        user: { select: { id: true } },
      },
    });
    if (!coach) {
      throw new Error("El docente seleccionado no existe o no está activo.");
    }
    if (coach.user) {
      throw new Error("Este docente ya tiene una cuenta vinculada.");
    }

    name ||= `${coach.person.firstName} ${coach.person.lastName}`.trim();
    email ||= coach.person.email ?? "";
  }

  name = requiredText(name, "El nombre", 120);
  email = validEmail(email);
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error("Ya existe una cuenta con ese correo electrónico.");
  }

  await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
      role: input.role,
      coachId: coachId || null,
    },
  });

  revalidatePath("/usuarios");
}

export async function setUserActive(userId: string, isActive: boolean): Promise<void> {
  const currentUser = await requireAdminUser();
  const id = requiredText(userId, "El usuario", 64);
  if (typeof isActive !== "boolean") {
    throw new Error("El estado de la cuenta no es válido.");
  }
  if (id === currentUser.id && !isActive) {
    throw new Error("No puedes desactivar tu propia cuenta.");
  }

  await prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { id: true, role: true, isActive: true },
      });
      if (!target) {
        throw new Error("La cuenta que intentas actualizar ya no existe.");
      }

      if (target.role === "ADMIN" && target.isActive && !isActive) {
        const activeAdmins = await tx.user.count({
          where: { role: "ADMIN", isActive: true },
        });
        if (activeAdmins <= 1) {
          throw new Error("Debe quedar al menos una cuenta de administrador activa.");
        }
      }

      await tx.user.update({ where: { id }, data: { isActive } });
    },
    { isolationLevel: "Serializable" },
  );

  revalidatePath("/usuarios");
}

export async function updateUserRole(
  userId: string,
  role: UserRole,
): Promise<UpdatedUser> {
  const currentUser = await requireAdminUser();
  const id = requiredText(userId, "El usuario", 64);
  if (!validRole(role)) {
    throw new Error("Selecciona un rol válido.");
  }

  const updatedUser = await prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { id: true, role: true, isActive: true },
      });
      if (!target) {
        throw new Error("La cuenta que intentas actualizar ya no existe.");
      }

      if (
        id === currentUser.id &&
        target.role === "ADMIN" &&
        target.isActive &&
        role === "DOCENTE"
      ) {
        const activeAdmins = await tx.user.count({
          where: { role: "ADMIN", isActive: true },
        });
        if (activeAdmins <= 1) {
          throw new Error(
            "No puedes quitarte el rol de administrador porque eres el último administrador activo.",
          );
        }
      }

      return tx.user.update({
        where: { id },
        data: { role },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });
    },
    { isolationLevel: "Serializable" },
  );

  revalidatePath("/usuarios");
  return updatedUser;
}

export async function resetUserPassword(
  userId: string,
  newPassword: string,
): Promise<void> {
  await requireAdminUser();
  const id = requiredText(userId, "El usuario", 64);
  const password = validPassword(newPassword);
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!user) {
    throw new Error("La cuenta que intentas actualizar ya no existe.");
  }

  await prisma.user.update({
    where: { id },
    data: { passwordHash: await hashPassword(password) },
  });

  revalidatePath("/usuarios");
}
