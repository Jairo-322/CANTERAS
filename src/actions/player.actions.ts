"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdminUser } from "@/lib/session";
import { getOrCreateActiveSeason } from "@/lib/season";
import { addCalendarMonths } from "@/lib/calendar-date";

const playerStatuses = ["activo", "lesionado", "inactivo"] as const;
const positions = ["Arquero", "Defensa", "Mediocampista", "Delantero"] as const;
const dominantFeet = ["Derecho", "Zurdo", "Ambidiestro"] as const;
const paymentPlans = ["regular", "beca"] as const;
const documentTypes = ["DNI", "CE", "Pasaporte"] as const;

function isOneOf<const T extends readonly string[]>(
  value: string,
  options: T,
): value is T[number] {
  return options.some((option) => option === value);
}

export type EnrollPlayerInput = {
  player: {
    firstName: string;
    lastName: string;
    documentType: string;
    documentNumber: string;
    birthDate: string;
    gender: string;
    position: string;
    dominantFoot: string;
    jerseyNumber: string;
    medicalNotes: string;
    status: string;
  };
  guardian: {
    firstName: string;
    lastName: string;
    documentType: string;
    documentNumber: string;
    birthDate: string;
    gender: string;
    phone: string;
    email: string;
    relationship: string;
    isEmergencyContact: boolean;
  };
  categoryId: string;
  trainingGroupId: string;
  paymentPlan: string;
  enrollmentFee: number;
  photoUrl: string | null;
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

function optionalText(value: unknown, label: string, maxLength = 250): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string" || value.trim().length > maxLength) {
    throw new Error(`${label} no debe exceder ${maxLength} caracteres.`);
  }
  return value.trim() || null;
}

function nonNegativeAmount(value: unknown, label: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 99_999_999.99 ||
    Math.abs(value * 100 - Math.round(value * 100)) > 0.00001
  ) {
    throw new Error(`${label} debe ser un monto válido con máximo dos decimales.`);
  }
  return Math.round(value * 100) / 100;
}

function profilePhotoDataUrl(value: unknown): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error("La imagen de perfil no tiene un formato válido.");
  }

  const match = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) {
    throw new Error("La imagen de perfil debe ser JPEG o WebP.");
  }

  const [, format, encoded] = match;
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded || bytes.length >= 30 * 1024) {
    throw new Error("La imagen de perfil comprimida no debe superar los 30 KB.");
  }

  const isJpeg =
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff;
  const isWebp =
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";
  if ((format === "jpeg" && !isJpeg) || (format === "webp" && !isWebp)) {
    throw new Error("La imagen de perfil no coincide con su formato.");
  }

  return value;
}

function documentNumber(value: unknown, label: string): string {
  return requiredText(value, label, 30).replace(/\s/g, "").toLocaleUpperCase("es");
}

function dateOnly(value: unknown, label: string): { key: string; date: Date } {
  const key = requiredText(value, label, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    throw new Error(`${label} no tiene un formato válido.`);
  }

  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`${label} no es una fecha válida.`);
  }
  return { key, date };
}

function limaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}`;
}

function ageOnDate(birthDateKey: string, currentDateKey: string): number {
  const [birthYear, birthMonth, birthDay] = birthDateKey.split("-").map(Number);
  const [currentYear, currentMonth, currentDay] = currentDateKey.split("-").map(Number);
  return (
    currentYear -
    birthYear -
    (currentMonth < birthMonth ||
    (currentMonth === birthMonth && currentDay < birthDay)
      ? 1
      : 0)
  );
}

function parseEnrollmentInput(input: EnrollPlayerInput) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos de inscripción no son válidos.");
  }

  const playerInput = input.player;
  const guardianInput = input.guardian;
  if (
    !playerInput ||
    typeof playerInput !== "object" ||
    !guardianInput ||
    typeof guardianInput !== "object"
  ) {
    throw new Error("Completa los datos del jugador y del apoderado.");
  }

  const jerseyNumberText = optionalText(
    playerInput.jerseyNumber,
    "El N° de camiseta",
    3,
  );
  const playerData = {
    firstName: requiredText(playerInput.firstName, "Los nombres del jugador", 120),
    lastName: requiredText(playerInput.lastName, "Los apellidos del jugador", 120),
    documentType: requiredText(playerInput.documentType, "El tipo de documento del jugador", 20),
    documentNumber: documentNumber(playerInput.documentNumber, "El documento del jugador"),
    birthDate: dateOnly(playerInput.birthDate, "La fecha de nacimiento del jugador"),
    gender: requiredText(playerInput.gender, "El sexo del jugador", 30),
    position: requiredText(playerInput.position, "La posición", 40),
    dominantFoot: requiredText(playerInput.dominantFoot, "El pie dominante", 30),
    jerseyNumber: jerseyNumberText ? Number(jerseyNumberText) : null,
    medicalNotes: optionalText(playerInput.medicalNotes, "Las notas médicas"),
  };
  const playerStatus = requiredText(playerInput.status, "El estado deportivo", 20);
  if (typeof guardianInput.isEmergencyContact !== "boolean") {
    throw new Error("Indica si el apoderado es el contacto de emergencia.");
  }
  const guardianEmail = optionalText(
    guardianInput.email,
    "El correo electrónico",
    254,
  );
  if (guardianEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail)) {
    throw new Error("El correo electrónico del apoderado no es válido.");
  }
  const guardianData = {
    firstName: requiredText(guardianInput.firstName, "Los nombres del apoderado", 120),
    lastName: requiredText(guardianInput.lastName, "Los apellidos del apoderado", 120),
    documentType: requiredText(guardianInput.documentType, "El tipo de documento del apoderado", 20),
    documentNumber: documentNumber(guardianInput.documentNumber, "El documento del apoderado"),
    birthDate: dateOnly(guardianInput.birthDate, "La fecha de nacimiento del apoderado"),
    gender: requiredText(guardianInput.gender, "El sexo del apoderado", 30),
    phone: optionalText(guardianInput.phone, "El teléfono", 40),
    email: guardianEmail,
    relationship: requiredText(guardianInput.relationship, "El parentesco", 40),
    isEmergencyContact: guardianInput.isEmergencyContact === true,
  };
  const categoryId = optionalText(input.categoryId, "La categoría", 64);
  const trainingGroupId = requiredText(input.trainingGroupId, "El grupo de entrenamiento", 64);
  const paymentPlan = requiredText(input.paymentPlan, "El plan de pago", 20);
  const enrollmentFee = nonNegativeAmount(
    input.enrollmentFee,
    "El monto de matrícula",
  );
  const photoUrl = profilePhotoDataUrl(input.photoUrl);

  if (!isOneOf(playerData.position, positions)) {
    throw new Error("Selecciona una posición válida.");
  }
  const playerDocumentType = documentTypes.find(
    (documentType) => documentType === playerData.documentType,
  );
  if (!playerDocumentType) {
    throw new Error("Selecciona un tipo de documento válido para el jugador.");
  }
  const guardianDocumentType = documentTypes.find(
    (documentType) => documentType === guardianData.documentType,
  );
  if (!guardianDocumentType) {
    throw new Error("Selecciona un tipo de documento válido para el apoderado.");
  }
  if (!isOneOf(playerData.dominantFoot, dominantFeet)) {
    throw new Error("Selecciona un pie dominante válido.");
  }
  if (!isOneOf(playerStatus, playerStatuses)) {
    throw new Error("Selecciona un estado deportivo válido.");
  }
  if (!["Masculino", "Femenino"].includes(playerData.gender)) {
    throw new Error("Selecciona un sexo válido para el jugador.");
  }
  if (!isOneOf(guardianData.gender, ["Masculino", "Femenino", "No especificado"])) {
    throw new Error("Selecciona un sexo válido para el apoderado.");
  }
  if (!isOneOf(guardianData.relationship, ["Padre", "Madre", "Tutor"])) {
    throw new Error("Selecciona un parentesco válido.");
  }
  if (!isOneOf(paymentPlan, paymentPlans)) {
    throw new Error("Selecciona un plan de pago válido.");
  }
  if (
    playerData.jerseyNumber !== null &&
    (!Number.isInteger(playerData.jerseyNumber) ||
      playerData.jerseyNumber < 0 ||
      playerData.jerseyNumber > 99)
  ) {
    throw new Error("El N° de camiseta debe ser un número entero entre 0 y 99.");
  }

  const todayKey = limaDateKey(new Date());
  if (playerData.birthDate.key > todayKey) {
    throw new Error("La fecha de nacimiento del jugador no puede ser futura.");
  }
  if (guardianData.birthDate.key > todayKey) {
    throw new Error("La fecha de nacimiento del apoderado no puede ser futura.");
  }

  return {
    playerData: { ...playerData, documentType: playerDocumentType },
    playerStatus,
    guardianData: { ...guardianData, documentType: guardianDocumentType },
    categoryId,
    trainingGroupId,
    paymentPlan,
    enrollmentFee,
    photoUrl,
    todayKey,
  };
}

export async function enrollPlayer(input: EnrollPlayerInput) {
  await requireAdminUser();
  const {
    playerData,
    playerStatus,
    guardianData,
    categoryId,
    trainingGroupId,
    paymentPlan,
    enrollmentFee,
    photoUrl,
    todayKey,
  } = parseEnrollmentInput(input);

  await prisma.$transaction(async (tx) => {
    const season = await getOrCreateActiveSeason(tx);

    const categories = await tx.category.findMany({
      where: { trainingGroups: { some: { seasonId: season.id } } },
      orderBy: { minAge: "asc" },
      include: {
        trainingGroups: {
          where: { seasonId: season.id },
          orderBy: { name: "asc" },
        },
      },
    });
    const playerAge = ageOnDate(playerData.birthDate.key, todayKey);
    const suggestedCategory = categories.find(
      ({ minAge, maxAge }) => playerAge >= minAge && playerAge <= maxAge,
    );
    const selectedCategory = categories.find(
      ({ id }) => id === (categoryId ?? suggestedCategory?.id),
    );
    if (!selectedCategory) {
      throw new Error(
        suggestedCategory
          ? "La categoría seleccionada no está disponible."
          : "No hay una categoría que corresponda a la edad del jugador.",
      );
    }

    const selectedGroup = selectedCategory.trainingGroups.find(
      ({ id }) => id === trainingGroupId,
    );
    if (!selectedGroup) {
      throw new Error("El grupo seleccionado no corresponde a la categoría elegida.");
    }

    const person = await tx.person.upsert({
      where: { documentNumber: playerData.documentNumber },
      create: {
        documentNumber: playerData.documentNumber,
        firstName: playerData.firstName,
        lastName: playerData.lastName,
        birthDate: playerData.birthDate.date,
        gender: playerData.gender.toLocaleLowerCase("es"),
        photoUrl: photoUrl ?? undefined,
      },
      update: {
        firstName: playerData.firstName,
        lastName: playerData.lastName,
        birthDate: playerData.birthDate.date,
        gender: playerData.gender.toLocaleLowerCase("es"),
        photoUrl: photoUrl ?? undefined,
      },
    });
    const player = await tx.player.upsert({
      where: { personId: person.id },
      create: {
        personId: person.id,
        position: playerData.position,
        dominantFoot: playerData.dominantFoot,
        jerseyNumber: playerData.jerseyNumber,
        medicalNotes: playerData.medicalNotes,
        status: playerStatus,
      },
      update: {
        position: playerData.position,
        dominantFoot: playerData.dominantFoot,
        jerseyNumber: playerData.jerseyNumber,
        medicalNotes: playerData.medicalNotes,
        status: playerStatus,
      },
    });

    const guardianPerson = await tx.person.upsert({
      where: { documentNumber: guardianData.documentNumber },
      create: {
        documentNumber: guardianData.documentNumber,
        firstName: guardianData.firstName,
        lastName: guardianData.lastName,
        birthDate: guardianData.birthDate.date,
        gender: guardianData.gender.toLocaleLowerCase("es"),
        phone: guardianData.phone,
        email: guardianData.email,
      },
      update: {
        firstName: guardianData.firstName,
        lastName: guardianData.lastName,
        birthDate: guardianData.birthDate.date,
        gender: guardianData.gender.toLocaleLowerCase("es"),
        phone: guardianData.phone,
        email: guardianData.email,
      },
    });
    const guardianLink = await tx.playerGuardian.findFirst({
      where: { playerId: player.id, guardianPersonId: guardianPerson.id },
      select: { id: true },
    });
    if (guardianLink) {
      await tx.playerGuardian.update({
        where: { id: guardianLink.id },
        data: {
          relationship: guardianData.relationship,
          isEmergencyContact: guardianData.isEmergencyContact,
        },
      });
    } else {
      await tx.playerGuardian.create({
        data: {
          playerId: player.id,
          guardianPersonId: guardianPerson.id,
          relationship: guardianData.relationship,
          isEmergencyContact: guardianData.isEmergencyContact,
        },
      });
    }

    const existingEnrollment = await tx.playerEnrollment.findUnique({
      where: { playerId_seasonId: { playerId: player.id, seasonId: season.id } },
      select: { trainingGroupId: true },
    });
    if (existingEnrollment?.trainingGroupId !== selectedGroup.id) {
      const currentEnrollmentCount = await tx.playerEnrollment.count({
        where: {
          trainingGroupId: selectedGroup.id,
          status: "vigente",
          playerId: { not: player.id },
        },
      });
      if (currentEnrollmentCount >= selectedGroup.maxCapacity) {
        throw new Error("El grupo seleccionado ya alcanzó su capacidad máxima.");
      }
    }

    await tx.playerEnrollment.upsert({
      where: { playerId_seasonId: { playerId: player.id, seasonId: season.id } },
      create: {
        playerId: player.id,
        categoryId: selectedCategory.id,
        trainingGroupId: selectedGroup.id,
        seasonId: season.id,
        status: playerStatus === "inactivo" ? "suspendido" : "vigente",
      },
      update: {
        categoryId: selectedCategory.id,
        trainingGroupId: selectedGroup.id,
        status: playerStatus === "inactivo" ? "suspendido" : "vigente",
      },
    });

    const monthlyAmount = Number(selectedCategory.monthlyFee);
    const monthlyCharge =
      paymentPlan === "beca"
        ? Math.round((monthlyAmount * 100) / 2) / 100
        : monthlyAmount;
    const invoiceAmount =
      Math.round((enrollmentFee + monthlyCharge) * 100) / 100;
    const invoiceConcept = "Matrícula y mensualidad";
    const invoicePeriod = `Primera cuota ${season.name}`;
    const dueDate = addCalendarMonths(todayKey, 1);
    const existingInvoice = await tx.invoice.findFirst({
      where: {
        playerId: player.id,
        concept: invoiceConcept,
        periodLabel: invoicePeriod,
      },
      select: { id: true },
    });
    if (!existingInvoice && playerStatus !== "inactivo") {
      await tx.invoice.create({
        data: {
          playerId: player.id,
          concept: invoiceConcept,
          periodLabel: invoicePeriod,
          dueDate,
          amountDue: invoiceAmount,
          status: InvoiceStatus.pendiente,
        },
      });
    }
  });

  revalidatePath("/jugadores");
  revalidatePath("/jugadores/nuevo");
  revalidatePath("/");
}

export async function updatePlayer(playerId: string, input: EnrollPlayerInput) {
  await requireAdminUser();
  const id = requiredText(playerId, "El jugador", 64);
  const {
    playerData,
    playerStatus,
    guardianData,
    categoryId,
    trainingGroupId,
    photoUrl,
    todayKey,
  } = parseEnrollmentInput(input);

  await prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({
      where: { id },
      select: { id: true, personId: true },
    });
    if (!player) {
      throw new Error("El jugador que intentas editar ya no existe.");
    }

    const season = await getOrCreateActiveSeason(tx);

    const categories = await tx.category.findMany({
      where: { trainingGroups: { some: { seasonId: season.id } } },
      orderBy: { minAge: "asc" },
      include: {
        trainingGroups: {
          where: { seasonId: season.id },
          orderBy: { name: "asc" },
        },
      },
    });
    const playerAge = ageOnDate(playerData.birthDate.key, todayKey);
    const suggestedCategory = categories.find(
      ({ minAge, maxAge }) => playerAge >= minAge && playerAge <= maxAge,
    );
    const selectedCategory = categories.find(
      ({ id: currentId }) => currentId === (categoryId ?? suggestedCategory?.id),
    );
    if (!selectedCategory) {
      throw new Error("La categoría seleccionada no está disponible.");
    }
    const selectedGroup = selectedCategory.trainingGroups.find(
      ({ id: currentId }) => currentId === trainingGroupId,
    );
    if (!selectedGroup) {
      throw new Error("El grupo seleccionado no corresponde a la categoría elegida.");
    }

    const existingEnrollment = await tx.playerEnrollment.findUnique({
      where: { playerId_seasonId: { playerId: id, seasonId: season.id } },
      select: { id: true, trainingGroupId: true },
    });
    if (existingEnrollment?.trainingGroupId !== selectedGroup.id) {
      const currentEnrollmentCount = await tx.playerEnrollment.count({
        where: {
          trainingGroupId: selectedGroup.id,
          status: "vigente",
          playerId: { not: id },
        },
      });
      if (currentEnrollmentCount >= selectedGroup.maxCapacity) {
        throw new Error("El grupo seleccionado ya alcanzó su capacidad máxima.");
      }
    }

    await tx.person.update({
      where: { id: player.personId },
      data: {
        documentNumber: playerData.documentNumber,
        firstName: playerData.firstName,
        lastName: playerData.lastName,
        birthDate: playerData.birthDate.date,
        gender: playerData.gender.toLocaleLowerCase("es"),
        photoUrl: photoUrl ?? undefined,
      },
      select: { id: true },
    });
    const updatedPlayer = await tx.player.update({
      where: { id },
      data: {
        position: playerData.position,
        dominantFoot: playerData.dominantFoot,
        jerseyNumber: playerData.jerseyNumber,
        medicalNotes: playerData.medicalNotes,
        status: playerStatus,
      },
      select: { id: true },
    });

    await tx.playerGuardian.deleteMany({ where: { playerId: id } });
    const guardianPerson = await tx.person.upsert({
      where: { documentNumber: guardianData.documentNumber },
      create: {
        documentNumber: guardianData.documentNumber,
        firstName: guardianData.firstName,
        lastName: guardianData.lastName,
        birthDate: guardianData.birthDate.date,
        gender: guardianData.gender.toLocaleLowerCase("es"),
        phone: guardianData.phone,
        email: guardianData.email,
      },
      update: {
        firstName: guardianData.firstName,
        lastName: guardianData.lastName,
        birthDate: guardianData.birthDate.date,
        gender: guardianData.gender.toLocaleLowerCase("es"),
        phone: guardianData.phone,
        email: guardianData.email,
      },
      select: { id: true },
    });
    await tx.playerGuardian.create({
      data: {
        playerId: updatedPlayer.id,
        guardianPersonId: guardianPerson.id,
        relationship: guardianData.relationship,
        isEmergencyContact: guardianData.isEmergencyContact,
      },
    });

    await tx.playerEnrollment.upsert({
      where: { playerId_seasonId: { playerId: id, seasonId: season.id } },
      create: {
        playerId: id,
        categoryId: selectedCategory.id,
        trainingGroupId: selectedGroup.id,
        seasonId: season.id,
        status: playerStatus === "inactivo" ? "suspendido" : "vigente",
      },
      update: {
        categoryId: selectedCategory.id,
        trainingGroupId: selectedGroup.id,
        status: playerStatus === "inactivo" ? "suspendido" : "vigente",
      },
    });
  });

  revalidatePath("/jugadores");
  revalidatePath("/jugadores/nuevo");
  revalidatePath("/");
  revalidatePath("/pagos");
  revalidatePath("/asistencia");
}

export async function togglePlayerStatus(playerId: string, isActive: boolean) {
  await requireAdminUser();
  const id = requiredText(playerId, "El jugador", 64);
  if (typeof isActive !== "boolean") {
    throw new Error("El estado del jugador no es válido.");
  }

  await prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!player) {
      throw new Error("El jugador que intentas actualizar ya no existe.");
    }
    await tx.player.update({
      where: { id },
      data: { status: isActive ? "activo" : "inactivo" },
    });

    const season = await getOrCreateActiveSeason(tx);

    await tx.playerEnrollment.updateMany({
      where: {
        playerId: id,
        seasonId: season.id,
        status: isActive ? "suspendido" : "vigente",
      },
      data: { status: isActive ? "vigente" : "suspendido" },
    });
  });

  revalidatePath("/jugadores");
  revalidatePath("/asistencia");
  revalidatePath("/pagos");
  revalidatePath("/");
}

export async function deletePlayer(playerId: string) {
  await requireAdminUser();
  const id = requiredText(playerId, "El jugador", 64);

  await prisma.$transaction(async (tx) => {
    const player = await tx.player.findUnique({
      where: { id },
      select: {
        personId: true,
        guardians: { select: { guardianPersonId: true } },
        invoices: { select: { id: true } },
      },
    });
    if (!player) {
      throw new Error("El jugador que intentas eliminar ya no existe.");
    }

    const personIds = new Set([
      player.personId,
      ...player.guardians.map(({ guardianPersonId }) => guardianPersonId),
    ]);
    const invoiceIds = player.invoices.map(({ id: invoiceId }) => invoiceId);

    await tx.playerGuardian.deleteMany({ where: { playerId: id } });
    await tx.attendance.deleteMany({ where: { playerId: id } });
    await tx.payment.deleteMany({ where: { invoiceId: { in: invoiceIds } } });
    await tx.invoice.deleteMany({ where: { playerId: id } });
    await tx.playerEnrollment.deleteMany({ where: { playerId: id } });
    await tx.player.delete({ where: { id } });

    for (const personId of personIds) {
      const person = await tx.person.findUnique({
        where: { id: personId },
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
        await tx.person.delete({ where: { id: personId } });
      }
    }
  });

  revalidatePath("/jugadores");
  revalidatePath("/");
  revalidatePath("/pagos");
  revalidatePath("/asistencia");
}
