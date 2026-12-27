import { Suspense } from "react";
import AttendanceContent from "./AttendanceContent";

function AttendanceSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando asistencia"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-6 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-10 w-80 max-w-full rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <div className={`${panelClasses} h-24 p-gutter-md`} />
      <section aria-hidden="true" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={`${panelClasses} h-28 p-gutter-md`} />
        ))}
      </section>
      <div className={`${panelClasses} h-96 p-gutter-md`} />
    </main>
  );
}

export default function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{
    categoryId?: string | string[];
    groupId?: string | string[];
    date?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<AttendanceSkeleton />}>
      <AttendanceContent searchParams={searchParams} />
    </Suspense>
  );
}
