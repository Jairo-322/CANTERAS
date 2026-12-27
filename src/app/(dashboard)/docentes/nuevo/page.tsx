import NewCoachContent from "./NewCoachContent";
import AdminOnly from "@/components/auth/AdminOnly";

function NewCoachSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando formulario de docente"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-4xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-14 w-2/3 max-w-full rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <section
        aria-hidden="true"
        className={`${panelClasses} grid grid-cols-1 md:grid-cols-2 gap-gutter-md p-gutter-md lg:p-gutter-lg`}
      >
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="h-16 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse"
          />
        ))}
        <div className="md:col-span-2 h-12 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      </section>
    </main>
  );
}

type SearchParams = Promise<{ editId?: string | string[] }>;

export default function NewCoachPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <AdminOnly fallback={<NewCoachSkeleton />}>
      <NewCoachContent searchParams={searchParams} />
    </AdminOnly>
  );
}
