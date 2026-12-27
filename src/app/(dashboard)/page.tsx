import DashboardContent from "./DashboardContent";
import AdminOnly from "@/components/auth/AdminOnly";

function DashboardSkeleton() {
  const panelClasses =
    "rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse";

  return (
    <main
      aria-label="Cargando resumen general"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-12 w-2/3 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <section
        aria-hidden="true"
        className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
      >
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={`${panelClasses} h-32 p-gutter-md`} />
        ))}
      </section>
      <div className={`${panelClasses} h-48 p-gutter-md`} aria-hidden="true" />
      <section
        aria-hidden="true"
        className="grid grid-cols-1 lg:grid-cols-[7fr_3fr] gap-gutter-md"
      >
        <div className={`${panelClasses} h-80 p-gutter-md`} />
        <div className={`${panelClasses} h-80 p-gutter-md`} />
      </section>
      <section
        aria-hidden="true"
        className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md"
      >
        <div className={`${panelClasses} h-64 p-gutter-md`} />
        <div className={`${panelClasses} h-64 p-gutter-md`} />
      </section>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <AdminOnly fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </AdminOnly>
  );
}
