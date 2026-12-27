"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSession, deleteSession } from "@/lib/session";

export type LoginState = {
  error: string;
};

const invalidCredentialsMessage = "El correo o la contraseña no son correctos.";
const unknownUserPasswordHash = hashPassword("Canteras-invalid-login-password");

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  if (
    typeof emailValue !== "string" ||
    typeof passwordValue !== "string" ||
    emailValue.length > 254 ||
    passwordValue.length < 1 ||
    passwordValue.length > 1024
  ) {
    return { error: invalidCredentialsMessage };
  }

  const email = emailValue.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    await verifyPassword(passwordValue, await unknownUserPasswordHash);
    return { error: invalidCredentialsMessage };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
      role: true,
    },
  });
  const passwordHash = user?.passwordHash ?? (await unknownUserPasswordHash);
  const passwordIsValid = await verifyPassword(passwordValue, passwordHash);
  if (!user || !user.isActive || !passwordIsValid) {
    return { error: invalidCredentialsMessage };
  }

  await createSession(user.id);
  redirect(user.role === "DOCENTE" ? "/asistencia" : "/");
}

export async function logoutAction(): Promise<void> {
  await deleteSession();
  redirect("/login");
}
