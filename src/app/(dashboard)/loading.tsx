export default function DashboardLoading() {
  return (
    <main
      aria-label="Cargando Dashboard"
      className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md"
    >
      <div className="h-12 w-2/3 rounded bg-light-surface-container dark:bg-dark-surface-container animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="h-32 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse"
          />
        ))}
      </div>
      <div className="h-80 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant animate-pulse" />
    </main>
  );
}
