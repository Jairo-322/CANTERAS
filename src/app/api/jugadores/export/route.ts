import ExcelJS from "exceljs";
import type { NextRequest } from "next/server";
import { InvoiceStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getActiveSeason } from "@/lib/season";
import { getSessionUser } from "@/lib/session";
import { trainingGroupLabel } from "@/lib/training-group-label";
import { attendanceCategoryFileName } from "@/lib/attendance-file-name";

type SportStatus = "Activo" | "Lesionado" | "Inactivo";
type PaymentStatus = "Al día" | "Pendiente" | "Vencido" | "Suspendido";

const sportStatuses = ["Todos", "Activo", "Lesionado", "Inactivo"];
const paymentStatuses = [
  "Todos",
  "Al día",
  "Pendiente",
  "Vencido",
  "Suspendido",
];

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

function ageOnDate(birthDate: Date, currentDateKey: string): number {
  const [birthYear, birthMonth, birthDay] = [
    birthDate.getUTCFullYear(),
    birthDate.getUTCMonth() + 1,
    birthDate.getUTCDate(),
  ];
  const [currentYear, currentMonth, currentDay] = currentDateKey
    .split("-")
    .map(Number);

  return (
    currentYear -
    birthYear -
    (currentMonth < birthMonth ||
    (currentMonth === birthMonth && currentDay < birthDay)
      ? 1
      : 0)
  );
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function applyHeaderStyle(cell: ExcelJS.Cell) {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFB91C1C" },
  };
  cell.font = {
    color: { argb: "FFFFFFFF" },
    bold: true,
  };
  cell.alignment = {
    horizontal: "center",
    vertical: "middle",
    wrapText: true,
  };
  cell.border = {
    top: { style: "thin", color: { argb: "FF7F1D1D" } },
    left: { style: "thin", color: { argb: "FF7F1D1D" } },
    bottom: { style: "thin", color: { argb: "FF7F1D1D" } },
    right: { style: "thin", color: { argb: "FF7F1D1D" } },
  };
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return Response.json({ error: "No autorizado." }, { status: 403 });
  }

  const categoryId = request.nextUrl.searchParams.get("categoryId");
  const query = request.nextUrl.searchParams.get("query") ?? "";
  const sportStatus = request.nextUrl.searchParams.get("sportStatus") ?? "Todos";
  const paymentStatus =
    request.nextUrl.searchParams.get("paymentStatus") ?? "Todos";

  if (
    (categoryId && categoryId.length > 64) ||
    query.length > 100 ||
    !sportStatuses.includes(sportStatus) ||
    !paymentStatuses.includes(paymentStatus)
  ) {
    return Response.json(
      { error: "Los filtros de exportación no son válidos." },
      { status: 400 },
    );
  }

  const season = await getActiveSeason();
  const [category, enrollments] = await Promise.all([
    categoryId
      ? prisma.category.findUnique({
          where: { id: categoryId },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
    prisma.playerEnrollment.findMany({
      where: {
        seasonId: season.id,
        ...(categoryId ? { categoryId } : {}),
      },
      orderBy: { player: { person: { lastName: "asc" } } },
      include: {
        category: true,
        trainingGroup: true,
        player: {
          include: {
            person: true,
            guardians: {
              orderBy: { isEmergencyContact: "desc" },
              take: 1,
              include: { guardianPerson: true },
            },
            invoices: {
              where: {
                concept: { in: ["Mensualidad", "Matrícula y mensualidad"] },
              },
              orderBy: { dueDate: "desc" },
              select: { status: true, dueDate: true },
            },
          },
        },
      },
    }),
  ]);

  if (categoryId && !category) {
    return Response.json(
      { error: "La categoría seleccionada no existe." },
      { status: 404 },
    );
  }

  const todayKey = limaDateKey(new Date());
  const search = query.trim().toLocaleLowerCase("es");
  const rows = enrollments
    .map(({ player, category: enrollmentCategory, trainingGroup }) => {
      const guardian = player.guardians[0]?.guardianPerson;
      const overdueInvoice = player.invoices.find(
        ({ status }) => status === InvoiceStatus.vencido,
      );
      const pendingInvoice = player.invoices.find(
        ({ status }) =>
          status === InvoiceStatus.pendiente ||
          status === InvoiceStatus.parcial,
      );
      const invoice = overdueInvoice ?? pendingInvoice ?? player.invoices[0];
      const currentPaymentStatus: PaymentStatus =
        player.status === "inactivo"
          ? "Suspendido"
          : invoice?.status === InvoiceStatus.vencido
            ? "Vencido"
            : invoice?.status === InvoiceStatus.pendiente ||
                invoice?.status === InvoiceStatus.parcial
              ? "Pendiente"
              : "Al día";
      const currentSportStatus: SportStatus =
        player.status === "lesionado"
          ? "Lesionado"
          : player.status === "inactivo"
            ? "Inactivo"
            : "Activo";
      const name = `${player.person.firstName} ${player.person.lastName}`;

      return {
        name,
        dni: player.person.documentNumber,
        age: player.person.birthDate
          ? ageOnDate(player.person.birthDate, todayKey)
          : null,
        dob: player.person.birthDate
          ? formatDate(player.person.birthDate)
          : "Sin fecha",
        category: enrollmentCategory.name,
        group: trainingGroupLabel(trainingGroup.name),
        position: player.position,
        foot: player.dominantFoot,
        guardian: guardian
          ? `${guardian.firstName} ${guardian.lastName}`
          : "Sin apoderado",
        phone: guardian?.phone ?? "Sin teléfono",
        sportStatus: currentSportStatus,
        paymentStatus: currentPaymentStatus,
      };
    })
    .filter(
      (player) =>
        (!search ||
          player.name.toLocaleLowerCase("es").includes(search) ||
          player.dni.includes(search)) &&
        (sportStatus === "Todos" || player.sportStatus === sportStatus) &&
        (paymentStatus === "Todos" ||
          player.paymentStatus === paymentStatus),
    );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Canteras";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Jugadores");
  sheet.properties.defaultRowHeight = 22;
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const headers = [
    "Jugador",
    "DNI",
    "Edad",
    "Fecha de nacimiento",
    "Categoría",
    "Grupo",
    "Posición",
    "Pie dominante",
    "Apoderado",
    "Teléfono",
    "Estado deportivo",
    "Mensualidad",
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => applyHeaderStyle(cell));

  rows.forEach((player) => {
    const row = sheet.addRow([
      player.name,
      player.dni,
      player.age === null ? "Edad sin registrar" : player.age,
      player.dob,
      player.category,
      player.group,
      player.position,
      player.foot,
      player.guardian,
      player.phone,
      player.sportStatus,
      player.paymentStatus,
    ]);
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFCBD5E1" } },
        left: { style: "thin", color: { argb: "FFCBD5E1" } },
        bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
        right: { style: "thin", color: { argb: "FFCBD5E1" } },
      };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
  });

  for (let index = 0; index < headers.length; index += 1) {
    const column = sheet.getColumn(index + 1);
    let longest = headers[index].length;
    column.eachCell((cell) => {
      const text =
        cell.value === null || cell.value === undefined
          ? ""
          : String(cell.value);
      longest = Math.max(longest, text.length);
    });
    column.width = Math.min(Math.max(longest + 2, 10), 42);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const categoryFileName = attendanceCategoryFileName(category?.name);
  const dateKey = limaDateKey(new Date());
  return new Response(buffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="listado-jugadores-${categoryFileName}-${dateKey}.xlsx"`,
    },
  });
}
