import Link from "next/link";
import { Suspense } from "react";
import CoachesContent from "./CoachesContent";
import AdminOnly from "@/components/auth/AdminOnly";

function CoachesSkeleton() {
  const cellClasses =
    "h-5 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse";

  return (
    <section
      aria-label="Cargando docentes"
      aria-busy="true"
      className="overflow-hidden rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead className="bg-light-surface-container dark:bg-dark-surface-container-high">
            <tr>
              {["Docente", "DNI", "Teléfono", "Especialidad", "Grupos", "Estado"].map(
                (heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className="px-4 py-3 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    {heading}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 4 }, (_, row) => (
              <tr
                key={row}
                className="border-t border-light-outline-variant dark:border-dark-outline-variant"
              >
                {Array.from({ length: 6 }, (_, cell) => (
                  <td key={cell} className="px-4 py-4">
                    <div className={`${cellClasses} ${cell === 0 ? "w-32" : "w-24"}`} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function CoachesPage() {
  return (
    <AdminOnly fallback={<CoachesSkeleton />}>
      <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
        <header className="flex flex-col gap-gutter-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
              Docentes y entrenadores
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Administra el equipo técnico de la academia.
            </p>
          </div>
          <Link
            href="/docentes/nuevo"
            className="inline-flex items-center justify-center gap-gutter-xs rounded bg-light-primary dark:bg-dark-primary px-4 py-2 font-label text-label-lg text-light-on-primary dark:text-dark-on-primary hover:opacity-90"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              person_add
            </span>
            Registrar docente
          </Link>
        </header>

        <Suspense fallback={<CoachesSkeleton />}>
          <CoachesContent />
        </Suspense>
      </main>
    </AdminOnly>
  );
}
