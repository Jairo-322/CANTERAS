"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/session";
import { getOrCreateActiveSeason } from "@/lib/season";

const attendanceStatuses = [
  "presente",
  "tarde",
  "justificada",
  "injustificada",
] as const;

type AttendanceStatus = (typeof attendanceStatuses)[number];

type PlayerAttendanceInput = {
  playerId: string;
  status: AttendanceStatus;
  notes?: string;
};

type SaveSessionAttendanceInput = {
  categoryId: string;
  trainingGroupId: string;
  sessionDate: string;
  topic?: string;
  players: PlayerAttendanceInput[];
};

function requiredText(value: unknown, label: string, maxLength = 120): string {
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

function dateOnly(value: unknown): { key: string; date: Date } {
  const key = requiredText(value, "La fecha de sesión", 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    throw new Error("La fecha de sesión no tiene un formato válido.");
  }

  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("La fecha de sesión no es válida.");
  }
  return { key, date };
}

function limaDayStart(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 5));
}

export async function saveSessionAttendance(input: SaveSessionAttendanceInput) {
  await requireAuthenticatedUser();
  if (!input || typeof input !== "object") {
    throw new Error("Los datos de asistencia no son válidos.");
  }

  const categoryId = requiredText(input.categoryId, "La categoría", 64);
  const trainingGroupId = requiredText(input.trainingGroupId, "El grupo", 64);
  const { key: sessionDateKey } = dateOnly(input.sessionDate);
  const topic = optionalText(input.topic, "El tema de la sesión", 250);
  if (!Array.isArray(input.players) || input.players.length > 1000) {
    throw new Error("La lista de jugadores no es válida.");
  }

  const players = input.players.map((player) => {
    if (!player || typeof player !== "object") {
      throw new Error("Hay un registro de asistencia no válido.");
    }
    const playerId = requiredText(player.playerId, "El jugador", 64);
    if (
      typeof player.status !== "string" ||
      !attendanceStatuses.includes(player.status as AttendanceStatus)
    ) {
      throw new Error("Selecciona un estado de asistencia válido.");
    }
    const notes = optionalText(player.notes, "La observación", 250);
    return { playerId, status: player.status as AttendanceStatus, notes };
  });

  const playerIds = new Set(players.map(({ playerId }) => playerId));
  if (playerIds.size !== players.length) {
    throw new Error("La lista contiene jugadores duplicados.");
  }

  const sessionStart = limaDayStart(sessionDateKey);
  const sessionEnd = new Date(sessionStart);
  sessionEnd.setUTCDate(sessionEnd.getUTCDate() + 1);

  await prisma.$transaction(async (tx) => {
    const season = await getOrCreateActiveSeason(tx);

    const group = await tx.trainingGroup.findFirst({
      where: { id: trainingGroupId, categoryId, seasonId: season.id },
      select: { id: true },
    });
    if (!group) {
      throw new Error("El grupo seleccionado no pertenece a la categoría seleccionada.");
    }

    const enrollments = await tx.playerEnrollment.findMany({
      where: {
        seasonId: season.id,
        categoryId,
        trainingGroupId,
        status: "vigente",
        playerId: { in: players.map(({ playerId }) => playerId) },
        player: { status: { not: "inactivo" } },
      },
      select: { playerId: true },
    });
    if (enrollments.length !== players.length) {
      throw new Error("La lista incluye jugadores que ya no están matriculados en este grupo.");
    }

    let session = await tx.trainingSession.findFirst({
      where: {
        trainingGroupId,
        sessionDate: { gte: sessionStart, lt: sessionEnd },
      },
      orderBy: { sessionDate: "asc" },
      select: { id: true },
    });

    if (session) {
      await tx.trainingSession.update({
        where: { id: session.id },
        data: { topic },
      });
    } else {
      session = await tx.trainingSession.create({
        data: {
          trainingGroupId,
          sessionDate: sessionStart,
          topic,
        },
        select: { id: true },
      });
    }

    for (const player of players) {
      await tx.attendance.upsert({
        where: {
          trainingSessionId_playerId: {
            trainingSessionId: session.id,
            playerId: player.playerId,
          },
        },
        create: {
          trainingSessionId: session.id,
          playerId: player.playerId,
          status: player.status,
          notes: player.notes || null,
        },
        update: {
          status: player.status,
          notes: player.notes || null,
        },
      });
    }
  });

  revalidatePath("/asistencia");
  revalidatePath("/");
}
