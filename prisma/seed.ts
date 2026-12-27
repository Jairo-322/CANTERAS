import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/password";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("La variable de entorno DATABASE_URL no está configurada.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const categories = [
  { name: "Sub-8", minAge: 6, maxAge: 7, referenceBirthYear: 2018 },
  { name: "Sub-10", minAge: 8, maxAge: 9, referenceBirthYear: 2016 },
  { name: "Sub-12", minAge: 10, maxAge: 11, referenceBirthYear: 2014 },
  { name: "Sub-15", minAge: 12, maxAge: 14, referenceBirthYear: 2011 },
  { name: "Sub-17", minAge: 15, maxAge: 16, referenceBirthYear: 2009 },
] as const;

const coaches = [
  {
    documentNumber: "SEED-DOC-COACH-01",
    firstName: "Marco",
    lastName: "Salazar",
    birthDate: new Date("1985-03-14T00:00:00.000Z"),
    gender: "masculino",
    phone: "+51 900 000 101",
    email: "marco.salazar.seed@example.test",
    licenseLevel: "Licencia B",
    specialty: "Formación infantil",
  },
  {
    documentNumber: "SEED-DOC-COACH-02",
    firstName: "Lucía",
    lastName: "Mendoza",
    birthDate: new Date("1988-07-22T00:00:00.000Z"),
    gender: "femenino",
    phone: "+51 900 000 102",
    email: "lucia.mendoza.seed@example.test",
    licenseLevel: "Licencia B",
    specialty: "Técnica y coordinación",
  },
  {
    documentNumber: "SEED-DOC-COACH-03",
    firstName: "Diego",
    lastName: "Paredes",
    birthDate: new Date("1982-11-09T00:00:00.000Z"),
    gender: "masculino",
    phone: "+51 900 000 103",
    email: "diego.paredes.seed@example.test",
    licenseLevel: "Licencia A",
    specialty: "Preparación física",
  },
  {
    documentNumber: "SEED-DOC-COACH-04",
    firstName: "Andrea",
    lastName: "Rojas",
    birthDate: new Date("1990-01-30T00:00:00.000Z"),
    gender: "femenino",
    phone: "+51 900 000 104",
    email: "andrea.rojas.seed@example.test",
    licenseLevel: "Licencia C",
    specialty: "Desarrollo técnico",
  },
] as const;

const players = [
  { category: "Sub-8", firstName: "Mateo", lastName: "Quispe", birthDate: "2018-02-11", gender: "masculino", position: "Delantero", dominantFoot: "derecho" },
  { category: "Sub-8", firstName: "Valentina", lastName: "Flores", birthDate: "2019-05-04", gender: "femenino", position: "Mediocampista", dominantFoot: "izquierdo" },
  { category: "Sub-8", firstName: "Thiago", lastName: "Vargas", birthDate: "2018-09-19", gender: "masculino", position: "Defensa", dominantFoot: "derecho" },
  { category: "Sub-10", firstName: "Santiago", lastName: "Castillo", birthDate: "2016-01-16", gender: "masculino", position: "Arquero", dominantFoot: "derecho" },
  { category: "Sub-10", firstName: "Camila", lastName: "Herrera", birthDate: "2017-04-23", gender: "femenino", position: "Mediocampista", dominantFoot: "derecho" },
  { category: "Sub-10", firstName: "Nicolás", lastName: "Vega", birthDate: "2016-10-08", gender: "masculino", position: "Delantero", dominantFoot: "izquierdo" },
  { category: "Sub-12", firstName: "Luciana", lastName: "Torres", birthDate: "2014-03-12", gender: "femenino", position: "Defensa", dominantFoot: "derecho" },
  { category: "Sub-12", firstName: "Gabriel", lastName: "Medina", birthDate: "2015-06-27", gender: "masculino", position: "Mediocampista", dominantFoot: "izquierdo" },
  { category: "Sub-12", firstName: "Adrián", lastName: "Ponce", birthDate: "2014-11-02", gender: "masculino", position: "Delantero", dominantFoot: "derecho" },
  { category: "Sub-15", firstName: "Alessia", lastName: "Navarro", birthDate: "2011-02-18", gender: "femenino", position: "Mediocampista", dominantFoot: "derecho" },
  { category: "Sub-15", firstName: "Joaquín", lastName: "Ramos", birthDate: "2012-07-09", gender: "masculino", position: "Defensa", dominantFoot: "izquierdo" },
  { category: "Sub-15", firstName: "Sebastián", lastName: "Cruz", birthDate: "2013-12-01", gender: "masculino", position: "Arquero", dominantFoot: "derecho" },
  { category: "Sub-17", firstName: "Daniela", lastName: "Gutiérrez", birthDate: "2009-04-15", gender: "femenino", position: "Delantera", dominantFoot: "derecho" },
  { category: "Sub-17", firstName: "Emilio", lastName: "Reyes", birthDate: "2010-08-21", gender: "masculino", position: "Mediocampista", dominantFoot: "izquierdo" },
  { category: "Sub-17", firstName: "Renata", lastName: "Campos", birthDate: "2009-11-28", gender: "femenino", position: "Defensa", dominantFoot: "derecho" },
] as const;

function limaToday(): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);

  return new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

async function main() {
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD ??
    (process.env.NODE_ENV === "production" ? "" : "CanterasLocal2026!");
  if (adminPassword.length < 12) {
    throw new Error(
      "Configura ADMIN_INITIAL_PASSWORD con al menos 12 caracteres para crear el administrador.",
    );
  }
  const adminPasswordHash = await hashPassword(adminPassword);
  const today = limaToday();

  await prisma.$transaction(async (tx) => {
    await tx.user.upsert({
      where: { email: "admin@canteras.local" },
      create: {
        name: "Administrador CANTERAS",
        email: "admin@canteras.local",
        passwordHash: adminPasswordHash,
        role: "ADMIN",
      },
      update: {},
    });

    const seasonData = {
      name: "Temporada 2026",
      startDate: new Date(Date.UTC(2026, 0, 1)),
      endDate: new Date(Date.UTC(2026, 11, 31)),
      isActive: true,
    };
    const existingSeason = await tx.season.findFirst({
      where: { name: seasonData.name },
    });
    const season = existingSeason
      ? await tx.season.update({ where: { id: existingSeason.id }, data: seasonData })
      : await tx.season.create({ data: seasonData });

    const categoryRecords = new Map<string, { id: string; monthlyFee: number }>();
    for (const category of categories) {
      const data = {
        ...category,
        gender: "mixto",
        monthlyFee: 120,
      };
      const existing = await tx.category.findFirst({
        where: { name: category.name },
      });
      const record = existing
        ? await tx.category.update({ where: { id: existing.id }, data })
        : await tx.category.create({ data });
      categoryRecords.set(category.name, {
        id: record.id,
        monthlyFee: Number(record.monthlyFee),
      });
    }

    const coachRecords = [];
    for (const coach of coaches) {
      const person = await tx.person.upsert({
        where: { documentNumber: coach.documentNumber },
        create: {
          documentNumber: coach.documentNumber,
          firstName: coach.firstName,
          lastName: coach.lastName,
          birthDate: coach.birthDate,
          gender: coach.gender,
          phone: coach.phone,
          email: coach.email,
        },
        update: {
          firstName: coach.firstName,
          lastName: coach.lastName,
          birthDate: coach.birthDate,
          gender: coach.gender,
          phone: coach.phone,
          email: coach.email,
        },
      });
      const record = await tx.coach.upsert({
        where: { personId: person.id },
        create: {
          personId: person.id,
          licenseLevel: coach.licenseLevel,
          specialty: coach.specialty,
        },
        update: {
          licenseLevel: coach.licenseLevel,
          specialty: coach.specialty,
          active: true,
        },
      });
      coachRecords.push(record);
    }

    for (let index = 0; index < categories.length; index += 1) {
      const category = categories[index];
      const categoryRecord = categoryRecords.get(category.name);
      const coach = coachRecords[index % coachRecords.length];
      if (!categoryRecord || !coach) {
        throw new Error(`No se pudo preparar el grupo de ${category.name}.`);
      }

      const groupName = `${category.name} - Temporada 2026`;
      const groupData = {
        categoryId: categoryRecord.id,
        seasonId: season.id,
        name: groupName,
        scheduleText: "Martes y jueves, 16:00",
        trainingField: "Cancha principal",
        maxCapacity: 24,
      };
      const existingGroup = await tx.trainingGroup.findFirst({
        where: { name: groupName, seasonId: season.id },
      });
      const group = existingGroup
        ? await tx.trainingGroup.update({ where: { id: existingGroup.id }, data: groupData })
        : await tx.trainingGroup.create({ data: groupData });

      const existingAssignment = await tx.trainingGroupCoach.findFirst({
        where: { trainingGroupId: group.id, coachId: coach.id },
      });
      if (existingAssignment) {
        await tx.trainingGroupCoach.update({
          where: { id: existingAssignment.id },
          data: { role: "principal" },
        });
      } else {
        await tx.trainingGroupCoach.create({
          data: { trainingGroupId: group.id, coachId: coach.id, role: "principal" },
        });
      }
    }

    for (const [index, playerData] of players.entries()) {
      const category = categoryRecords.get(playerData.category);
      if (!category) {
        throw new Error(`No se encontró la categoría ${playerData.category}.`);
      }

      const group = await tx.trainingGroup.findFirst({
        where: {
          seasonId: season.id,
          categoryId: category.id,
          name: `${playerData.category} - Temporada 2026`,
        },
      });
      if (!group) {
        throw new Error(`No se encontró el grupo de ${playerData.category}.`);
      }

      const documentNumber = `SEED-DOC-PLAYER-${String(index + 1).padStart(2, "0")}`;
      const person = await tx.person.upsert({
        where: { documentNumber },
        create: {
          documentNumber,
          firstName: playerData.firstName,
          lastName: playerData.lastName,
          birthDate: new Date(`${playerData.birthDate}T00:00:00.000Z`),
          gender: playerData.gender,
        },
        update: {
          firstName: playerData.firstName,
          lastName: playerData.lastName,
          birthDate: new Date(`${playerData.birthDate}T00:00:00.000Z`),
          gender: playerData.gender,
        },
      });
      const player = await tx.player.upsert({
        where: { personId: person.id },
        create: {
          personId: person.id,
          position: playerData.position,
          dominantFoot: playerData.dominantFoot,
          jerseyNumber: index + 1,
        },
        update: {
          position: playerData.position,
          dominantFoot: playerData.dominantFoot,
          jerseyNumber: index + 1,
          status: "activo",
        },
      });

      const guardianDocumentNumber = `SEED-DOC-GUARDIAN-${String(index + 1).padStart(2, "0")}`;
      const guardianPerson = await tx.person.upsert({
        where: { documentNumber: guardianDocumentNumber },
        create: {
          documentNumber: guardianDocumentNumber,
          firstName: `Apoderado ${playerData.firstName}`,
          lastName: playerData.lastName,
          birthDate: new Date("1985-06-15T00:00:00.000Z"),
          gender: "no especificado",
          phone: `+51 900 000 ${String(index + 1).padStart(3, "0")}`,
          email: `apoderado${String(index + 1).padStart(2, "0")}@example.test`,
        },
        update: {
          firstName: `Apoderado ${playerData.firstName}`,
          lastName: playerData.lastName,
          phone: `+51 900 000 ${String(index + 1).padStart(3, "0")}`,
          email: `apoderado${String(index + 1).padStart(2, "0")}@example.test`,
        },
      });
      const existingGuardianLink = await tx.playerGuardian.findFirst({
        where: { playerId: player.id, guardianPersonId: guardianPerson.id },
      });
      if (!existingGuardianLink) {
        await tx.playerGuardian.create({
          data: {
            playerId: player.id,
            guardianPersonId: guardianPerson.id,
            relationship: "Madre/Padre",
            isEmergencyContact: true,
          },
        });
      }

      await tx.playerEnrollment.upsert({
        where: { playerId_seasonId: { playerId: player.id, seasonId: season.id } },
        create: {
          playerId: player.id,
          categoryId: category.id,
          trainingGroupId: group.id,
          seasonId: season.id,
        },
        update: {
          categoryId: category.id,
          trainingGroupId: group.id,
          status: "vigente",
        },
      });

      const isUpcoming = index < 8;
      const isPaid = index >= 8 && index < 12;
      const dueDate = isUpcoming
        ? addDays(today, (index % 7) + 1)
        : isPaid
          ? new Date(Date.UTC(2026, 9, 5))
          : new Date(Date.UTC(2026, 8, 5));
      const periodLabel = isUpcoming
        ? "Diciembre 2026"
        : isPaid
          ? "Octubre 2026"
          : "Setiembre 2026";
      const invoiceData = {
        concept: "Mensualidad",
        periodLabel,
        dueDate,
        amountDue: category.monthlyFee,
        status: isUpcoming ? "pendiente" as const : isPaid ? "pagado" as const : "vencido" as const,
      };
      const existingInvoice = await tx.invoice.findFirst({
        where: { playerId: player.id, concept: invoiceData.concept, periodLabel },
      });
      const invoice = existingInvoice
        ? await tx.invoice.update({ where: { id: existingInvoice.id }, data: invoiceData })
        : await tx.invoice.create({ data: { playerId: player.id, ...invoiceData } });

      if (isPaid) {
        const payment = await tx.payment.findFirst({ where: { invoiceId: invoice.id } });
        if (!payment) {
          await tx.payment.create({
            data: {
              invoiceId: invoice.id,
              paymentDate: new Date(Date.UTC(2026, 9, 5, 17)),
              amountPaid: invoiceData.amountDue,
              paymentMethod: "Yape",
              referenceCode: `SEED-PAGO-${String(index + 1).padStart(2, "0")}`,
              notes: "Pago de demostración",
            },
          });
        }
      }
    }
  }, { timeout: 120_000 });

  const seedPlayerFilter = {
    person: { documentNumber: { startsWith: "SEED-DOC-PLAYER-" } },
  };
  const upcomingDueDate = { gte: today, lte: addDays(today, 7) };
  const [
    seasonCount,
    categoryCount,
    coachCount,
    playerCount,
    guardianLinkCount,
    upcomingInvoiceCount,
    paidInvoiceCount,
    overdueInvoiceCount,
  ] = await Promise.all([
    prisma.season.count({ where: { name: "Temporada 2026", isActive: true } }),
    prisma.category.count({ where: { name: { in: categories.map(({ name }) => name) } } }),
    prisma.coach.count({
      where: { person: { documentNumber: { startsWith: "SEED-DOC-COACH-" } } },
    }),
    prisma.player.count({ where: seedPlayerFilter }),
    prisma.playerGuardian.count({ where: { player: seedPlayerFilter } }),
    prisma.invoice.count({
      where: {
        player: seedPlayerFilter,
        status: "pendiente",
        dueDate: upcomingDueDate,
      },
    }),
    prisma.invoice.count({
      where: { player: seedPlayerFilter, status: "pagado" },
    }),
    prisma.invoice.count({
      where: { player: seedPlayerFilter, status: "vencido" },
    }),
  ]);

  if (
    seasonCount < 1 ||
    categoryCount < categories.length ||
    coachCount !== coaches.length ||
    playerCount !== players.length ||
    guardianLinkCount !== players.length ||
    upcomingInvoiceCount < 1 ||
    paidInvoiceCount < 1 ||
    overdueInvoiceCount < 1
  ) {
    throw new Error("La verificación del seed no encontró todos los registros esperados.");
  }

  console.log(
    `Seed verificado: ${seasonCount} temporada activa, ${categoryCount} categorías, ` +
      `${coachCount} docentes, ${playerCount} alumnos, ${guardianLinkCount} apoderados vinculados; ` +
      `${upcomingInvoiceCount} mensualidades pendientes por vencer en 7 días, ` +
      `${paidInvoiceCount} pagadas y ${overdueInvoiceCount} vencidas.`,
  );
  if (!process.env.ADMIN_INITIAL_PASSWORD && process.env.NODE_ENV !== "production") {
    console.log(
      "Credenciales locales de prueba: admin@canteras.local / CanterasLocal2026! (no usar en producción).",
    );
  }
}

main()
  .catch((error: unknown) => {
    console.error("Error al ejecutar el seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
