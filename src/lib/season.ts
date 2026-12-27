import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export async function getOrCreateActiveSeason(tx: Prisma.TransactionClient) {
  const findActiveSeason = () =>
    tx.season.findFirst({
      where: { isActive: true },
      orderBy: { startDate: "desc" },
    });

  const activeSeason = await findActiveSeason();
  if (activeSeason) return activeSeason;

  await tx.$queryRaw`
    SELECT 1 AS locked
    FROM (
      SELECT pg_advisory_xact_lock(
        hashtext('canteras-active-season')::bigint
      )
    ) AS season_lock
  `;

  const seasonAfterLock = await findActiveSeason();
  if (seasonAfterLock) return seasonAfterLock;

  const year = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Lima",
      year: "numeric",
    }).format(new Date()),
  );
  if (!Number.isInteger(year)) {
    throw new Error("No se pudo determinar el año actual.");
  }

  return tx.season.create({
    data: {
      name: `Temporada ${year}`,
      startDate: new Date(Date.UTC(year, 0, 1)),
      endDate: new Date(Date.UTC(year, 11, 31)),
      isActive: true,
    },
  });
}

export function getActiveSeason() {
  return prisma.$transaction(getOrCreateActiveSeason, {
    maxWait: 10_000,
    timeout: 20_000,
  });
}
