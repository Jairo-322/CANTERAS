const millisecondsPerDay = 86_400_000;

function dateParts(dateKey: string): [number, number, number] {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (
    !year ||
    !month ||
    !day ||
    dateKey !==
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  ) {
    throw new Error("La fecha no tiene un formato válido.");
  }
  return [year, month, day];
}

function utcDate(year: number, month: number, day: number): Date {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("La fecha no es válida.");
  }
  return date;
}

export function addCalendarMonths(dateKey: string, months: number): Date {
  const [year, month, day] = dateParts(dateKey);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();

  return utcDate(targetYear, targetMonth + 1, Math.min(day, lastDay));
}

export function differenceInCalendarDays(
  fromDateKey: string,
  toDateKey: string,
): number {
  const [fromYear, fromMonth, fromDay] = dateParts(fromDateKey);
  const [toYear, toMonth, toDay] = dateParts(toDateKey);
  const fromDate = utcDate(fromYear, fromMonth, fromDay);
  const toDate = utcDate(toYear, toMonth, toDay);

  return (toDate.getTime() - fromDate.getTime()) / millisecondsPerDay;
}
