"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";

const navigation = [
  { label: "Dashboard", href: "/", icon: "dashboard" },
  { label: "Inscribir Alumno", href: "/jugadores/nuevo", icon: "person_add" },
  { label: "Jugadores", href: "/jugadores", icon: "groups" },
  { label: "Docentes", href: "/docentes", icon: "sports" },
  { label: "Categorías", href: "/categorias", icon: "category" },
  { label: "Asistencia", href: "/asistencia", icon: "fact_check" },
  { label: "Pagos", href: "/pagos", icon: "payments" },
  { label: "Usuarios", href: "/usuarios", icon: "manage_accounts" },
];

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
  userRole: "ADMIN" | "DOCENTE";
  paymentReviewCounts: {
    overdueCount: number;
    dueSoonCount: number;
    pendingCount: number;
  };
};

function PaymentReviewIndicator({
  overdueCount,
  dueSoonCount,
  pendingCount,
  active,
  mobile = false,
}: {
  overdueCount: number;
  dueSoonCount: number;
  pendingCount: number;
  active: boolean;
  mobile?: boolean;
}) {
  const hasOverdue = overdueCount > 0;
  const hasPending = dueSoonCount > 0 || pendingCount > 0;
  if (!hasOverdue && !hasPending) return null;

  const title = hasOverdue
    ? "Cuotas vencidas por revisar"
    : "Cuotas próximas o pendientes por revisar";
  const ringClasses = mobile
    ? "ring-light-surface-container-low dark:ring-dark-surface-container-low"
    : active
      ? "ring-light-primary dark:ring-dark-primary-container"
      : "ring-light-surface-container-low dark:ring-dark-surface-container-low";

  return (
    <span
      title={title}
      aria-label={title}
      className={`inline-flex items-center gap-gutter-xs shrink-0 ${
        mobile ? "absolute top-1 right-1" : ""
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-2.5 h-2.5 rounded-full ring-2 ${ringClasses} ${
          hasOverdue
            ? "bg-light-error dark:bg-dark-error"
            : "bg-light-warning dark:bg-dark-warning"
        }`}
      />
      {hasOverdue && (
        <span
          aria-hidden="true"
          className="min-w-5 h-5 px-1 inline-flex items-center justify-center rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-sm tabular-nums"
        >
          {overdueCount}
        </span>
      )}
    </span>
  );
}

export default function Sidebar({
  isOpen,
  onClose,
  userRole,
  paymentReviewCounts,
}: SidebarProps) {
  const pathname = usePathname();
  const visibleNavigation =
    userRole === "ADMIN"
      ? navigation
      : navigation.filter(({ href }) => href === "/asistencia");
  const mobileNavigation = visibleNavigation.filter(({ href }) =>
    ["/", "/jugadores", "/asistencia", "/pagos", "/usuarios"].includes(href),
  );

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    if (href === "/jugadores") return pathname === href;
    if (href === "/docentes") {
      return pathname === href || pathname.startsWith("/docentes/");
    }
    return pathname === href;
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-light-on-surface/50 dark:bg-dark-surface-container-lowest/80 lg:hidden ${
          isOpen ? "" : "hidden"
        }`}
      />
      <aside
        aria-label="Navegación principal"
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-20 min-h-screen w-56 bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between transition-transform duration-surface-enter ease-surface-enter ${
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } shrink-0`}
      >
        <div className="flex flex-col gap-gutter-md p-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <div className="w-10 h-10 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-1 flex items-center justify-center shrink-0">
                <Image
                  src="/canteras-login-logo.png"
                  alt="Escudo CANTERAS"
                  width={359}
                  height={338}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface leading-tight tracking-wide whitespace-nowrap">
                  CANTERAS
                </span>
                <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">
                  Urubamba
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar menú"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <nav className="flex flex-col gap-gutter-xs">
            {visibleNavigation.map(({ label, href, icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "flex items-center gap-gutter-sm px-3 py-2 rounded bg-light-primary dark:bg-dark-primary-container text-light-on-primary dark:text-dark-on-primary-container transition-colors duration-state-change"
                      : "flex items-center gap-gutter-sm px-3 py-2 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
                  }
                >
                  <span
                    className="material-symbols-outlined text-title-lg shrink-0"
                    style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                    aria-hidden="true"
                  >
                    {icon}
                  </span>
                  <span className="font-label text-label-lg">{label}</span>
                  {href === "/pagos" && (
                    <PaymentReviewIndicator
                      {...paymentReviewCounts}
                      active={active}
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="rounded bg-light-surface-container dark:bg-dark-surface-container p-2.5 flex items-center gap-gutter-sm border border-light-outline-variant dark:border-dark-outline-variant">
            <span
              className="material-symbols-outlined text-title-lg text-light-secondary dark:text-dark-secondary shrink-0"
              aria-hidden="true"
            >
              sports_soccer
            </span>
            <div className="flex flex-col">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Sede Urubamba
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Cancha Sintética Nº 1
              </span>
            </div>
          </div>
        </div>
      </aside>

      <nav
        aria-label="Navegación móvil"
        className={`fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-light-surface-container-low dark:bg-dark-surface-container-low border-t border-light-outline-variant dark:border-dark-outline-variant grid ${
          userRole === "ADMIN" ? "grid-cols-5" : "grid-cols-1"
        } h-14`}
      >
        {mobileNavigation.map(({ label, href, icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onClose}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 ${
                active
                  ? "text-light-primary dark:text-dark-primary"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
              }`}
            >
              <span
                className="material-symbols-outlined text-title-lg"
                style={active ? { fontVariationSettings: "'FILL' 1" } : undefined}
                aria-hidden="true"
              >
                {icon}
              </span>
              <span className="font-label text-label-sm">{label}</span>
              {href === "/pagos" && (
                <PaymentReviewIndicator
                  {...paymentReviewCounts}
                  active={active}
                  mobile
                />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
