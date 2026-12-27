import "server-only";

import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";

const sessionCookieName = "canteras_session";
const sessionDurationSeconds = 60 * 60 * 24 * 7;

type SessionPayload = {
  sub: string;
  exp: number;
};

type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "DOCENTE";
};

const globalForSession = globalThis as typeof globalThis & {
  __canterasDevAuthSecret?: string;
};

function getAuthSecret(): string {
  const configuredSecret = process.env.AUTH_SECRET;
  if (configuredSecret) {
    if (configuredSecret.length < 32) {
      throw new Error("AUTH_SECRET debe tener al menos 32 caracteres.");
    }
    return configuredSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("La variable de entorno AUTH_SECRET es obligatoria en producción.");
  }

  if (!globalForSession.__canterasDevAuthSecret) {
    globalForSession.__canterasDevAuthSecret = randomBytes(32).toString("base64url");
    console.warn(
      "AUTH_SECRET no está configurado; se usará una clave temporal solo para desarrollo local.",
    );
  }
  return globalForSession.__canterasDevAuthSecret;
}

function signPayload(payload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
}

function createSessionToken(userId: string): string {
  const payload: SessionPayload = {
    sub: userId,
    exp: Math.floor(Date.now() / 1000) + sessionDurationSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encodedPayload}.${signPayload(encodedPayload)}`;
}

function verifySessionToken(
  token: string,
  nowSeconds: number,
): SessionPayload | null {
  const [encodedPayload, providedSignature, ...extraParts] = token.split(".");
  if (
    extraParts.length > 0 ||
    !encodedPayload ||
    !providedSignature ||
    !/^[A-Za-z0-9_-]+$/.test(encodedPayload) ||
    !/^[A-Za-z0-9_-]+$/.test(providedSignature)
  ) {
    return null;
  }

  const expectedSignature = Buffer.from(signPayload(encodedPayload), "base64url");
  const actualSignature = Buffer.from(providedSignature, "base64url");
  if (
    expectedSignature.length !== actualSignature.length ||
    !timingSafeEqual(expectedSignature, actualSignature)
  ) {
    return null;
  }

  try {
    const payload: unknown = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
    if (
      typeof payload !== "object" ||
      payload === null ||
      !("sub" in payload) ||
      typeof payload.sub !== "string" ||
      !("exp" in payload) ||
      typeof payload.exp !== "number" ||
      !Number.isInteger(payload.exp) ||
      payload.exp <= nowSeconds
    ) {
      return null;
    }
    return { sub: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}

export async function createSession(userId: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName, createSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: sessionDurationSeconds,
  });
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(sessionCookieName);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  if (!token) {
    return null;
  }

  await connection();
  const nowSeconds = Math.floor(Date.now() / 1000);
  const session = verifySessionToken(token, nowSeconds);
  if (!session) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export async function requireAuthenticatedUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireAdminUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "ADMIN") {
    redirect("/asistencia");
  }
  return user;
}
