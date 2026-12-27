import ExcelJS from "exceljs";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/session";
import { trainingGroupLabel } from "@/lib/training-group-label";
import { attendanceCategoryFileName } from "@/lib/attendance-file-name";

function validDateKey(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? value
    : null;
}

function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function limaDayStart(dateKey: string): Date {
  const date = dateFromKey(dateKey);
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 5),
  );
}

function ageOnDate(birthDate: Date, dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  let age = year - birthDate.getUTCFullYear();
  if (
    month < birthDate.getUTCMonth() + 1 ||
    (month === birthDate.getUTCMonth() + 1 &&
      day < birthDate.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

function formatDate(dateKey: string): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dateFromKey(dateKey));
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    presente: "Presente",
    tarde: "Tarde",
    justificada: "Justificada",
    injustificada: "Injustificada",
  };
  return labels[status] ?? status;
}

function applyDarkCellStyle(
  cell: ExcelJS.Cell,
  options?: { bold?: boolean; align?: ExcelJS.Alignment["horizontal"] },
) {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1E293B" },
  };
  cell.font = {
    color: { argb: "FFFFFFFF" },
    bold: options?.bold ?? false,
  };
  cell.alignment = {
    horizontal: options?.align ?? "left",
    vertical: "middle",
  };
  cell.border = {
    top: { style: "thin", color: { argb: "FF475569" } },
    left: { style: "thin", color: { argb: "FF475569" } },
    bottom: { style: "thin", color: { argb: "FF475569" } },
    right: { style: "thin", color: { argb: "FF475569" } },
  };
}

export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  if (user.role !== "ADMIN" && user.role !== "DOCENTE") {
    return Response.json({ error: "No autorizado." }, { status: 403 });
  }

  const groupId = request.nextUrl.searchParams.get("groupId");
  const dateKey = validDateKey(request.nextUrl.searchParams.get("date"));
  if (!groupId || !dateKey) {
    return Response.json(
      { error: "Debes seleccionar un grupo y una fecha válida." },
      { status: 400 },
    );
  }

  const group = await prisma.trainingGroup.findUnique({
    where: { id: groupId },
    include: { category: true },
  });
  if (!group) {
    return Response.json(
      { error: "El grupo seleccionado no existe." },
      { status: 404 },
    );
  }

  const sessionStart = limaDayStart(dateKey);
  const sessionEnd = new Date(sessionStart);
  sessionEnd.setUTCDate(sessionEnd.getUTCDate() + 1);

  const session = await prisma.trainingSession.findFirst({
    where: {
      trainingGroupId: group.id,
      sessionDate: { gte: sessionStart, lt: sessionEnd },
    },
    orderBy: { sessionDate: "asc" },
  });

  const enrollments = await prisma.playerEnrollment.findMany({
    where: {
      seasonId: group.seasonId,
      categoryId: group.categoryId,
      trainingGroupId: group.id,
      status: "vigente",
      player: { status: { not: "inactivo" } },
    },
    orderBy: { player: { person: { lastName: "asc" } } },
    include: {
      player: {
        include: { person: true },
      },
    },
  });

  const attendanceRecords = session
    ? await prisma.attendance.findMany({
        where: {
          trainingSessionId: session.id,
          playerId: { in: enrollments.map(({ playerId }) => playerId) },
        },
      })
    : [];

  const attendanceByPlayer = new Map(
    attendanceRecords.map((attendance) => [
      attendance.playerId,
      attendance,
    ]),
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Canteras";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Asistencia", {
    views: [{ state: "frozen", ySplit: 5 }],
  });
  sheet.properties.defaultRowHeight = 22;

  sheet.mergeCells("A1:G1");
  sheet.getCell("A1").value = "CANTERAS - Registro de Asistencia";
  sheet.getCell("A1").font = {
    color: { argb: "FFFFFFFF" },
    bold: true,
    size: 16,
  };
  sheet.getCell("A1").alignment = {
    horizontal: "center",
    vertical: "middle",
  };
  sheet.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F172A" },
  };
  sheet.getRow(1).height = 30;

  sheet.mergeCells("A2:G2");
  sheet.getCell("A2").value = `${group.category.name} · ${trainingGroupLabel(group.name)}`;
  sheet.getCell("A2").alignment = { horizontal: "center" };
  sheet.getCell("A2").font = { bold: true, color: { argb: "FFCBD5E1" } };

  sheet.mergeCells("A3:G3");
  sheet.getCell("A3").value = `Fecha: ${formatDate(dateKey)}`;
  sheet.getCell("A3").alignment = { horizontal: "center" };
  sheet.getCell("A3").font = { color: { argb: "FFCBD5E1" } };

  const headerRow = sheet.getRow(5);
  const headers = [
    "N°",
    "Jugador",
    "DNI",
    "Edad / Año",
    "N° de camiseta",
    "Estado",
    "Observación",
  ];
  headers.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = header;
    applyDarkCellStyle(cell, { bold: true, align: "center" });
  });
  headerRow.height = 28;

  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;

  enrollments.forEach(({ player }, index) => {
    const attendance = attendanceByPlayer.get(player.id);
    const status = attendance?.status ?? "presente";
    if (status === "presente") presentCount += 1;
    if (status === "tarde") lateCount += 1;
    if (status === "justificada" || status === "injustificada") {
      absentCount += 1;
    }

    const birthDate = player.person.birthDate;
    const age = birthDate ? ageOnDate(birthDate, dateKey) : null;
    const row = sheet.addRow([
      index + 1,
      `${player.person.firstName} ${player.person.lastName}`,
      player.person.documentNumber,
      age === null
        ? "Edad sin registrar"
        : `${age}a (${birthDate?.getUTCFullYear()})`,
      player.jerseyNumber === null
        ? "—"
        : String(player.jerseyNumber).padStart(2, "0"),
      statusLabel(status),
      attendance?.notes ?? "",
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

  const summaryRow = sheet.addRow([
    "Resumen",
    `Presentes: ${presentCount}`,
    `Tardanzas: ${lateCount}`,
    `Faltas: ${absentCount}`,
    `Total alumnos: ${enrollments.length}`,
  ]);
  summaryRow.height = 28;
  summaryRow.eachCell((cell) => applyDarkCellStyle(cell, { bold: true }));

  for (let index = 0; index < headers.length; index += 1) {
    const column = sheet.getColumn(index + 1);
    const values = column.values ?? [];
    let longest = headers[index].length;
    values.forEach((value) => {
      const text = value === null || value === undefined ? "" : String(value);
      longest = Math.max(longest, text.length);
    });
    column.width = Math.min(Math.max(longest + 2, 10), 42);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const categoryFileName = attendanceCategoryFileName(group.category.name);
  return new Response(buffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="asistencia-${categoryFileName}-${dateKey}.xlsx"`,
    },
  });
}
