import CategoriesContent from "./CategoriesContent";
import AdminOnly from "@/components/auth/AdminOnly";

function CategoriesSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando categorías"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <section className="flex flex-col gap-gutter-sm md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-gutter-xs">
          <div className="h-10 w-80 max-w-full rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
          <div className="h-5 w-96 max-w-full rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
        </div>
        <div className="flex gap-gutter-sm">
          <div className="h-10 w-36 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
          <div className="h-10 w-40 rounded bg-light-primary/30 dark:bg-dark-primary/30 animate-pulse" />
        </div>
      </section>
      <section
        aria-hidden="true"
        className="grid grid-cols-2 xl:grid-cols-4 gap-gutter-md"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={`${panelClasses} h-32 p-gutter-md`} />
        ))}
      </section>
      <div className={`${panelClasses} h-24 p-gutter-md`} aria-hidden="true" />
      <section
        aria-hidden="true"
        className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={`${panelClasses} h-64 p-gutter-md`} />
        ))}
      </section>
    </main>
  );
}

export default function CategoriesPage() {
  return (
    <AdminOnly fallback={<CategoriesSkeleton />}>
      <CategoriesContent />
    </AdminOnly>
  );
}
