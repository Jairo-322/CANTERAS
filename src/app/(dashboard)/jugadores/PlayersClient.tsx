"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  deletePlayer,
  togglePlayerStatus,
} from "@/actions/player.actions";
import ConfirmModal from "@/components/ui/ConfirmModal";

type SportStatus = "Activo" | "Lesionado" | "Inactivo";
type PaymentStatus = "Al día" | "Pendiente" | "Vencido" | "Suspendido";

type Player = {
  id: string;
  name: string;
  photoUrl: string | null;
  dni: string;
  age: number | null;
  dob: string;
  categoryId: string;
  category: string;
  group: string;
  position: string;
  foot: string;
  guardian: string;
  phone: string;
  sportStatus: SportStatus;
  paymentStatus: PaymentStatus;
  belongs: boolean;
};

const inputClasses =
  "w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none";

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

function sportBadgeClasses(status: SportStatus) {
  if (status === "Activo") {
    return "bg-light-success-container/30 dark:bg-dark-success-container/30 text-light-success dark:text-dark-success border-light-success/40 dark:border-dark-success/40";
  }
  if (status === "Lesionado") {
    return "bg-light-warning-container/50 dark:bg-dark-warning-container/30 text-light-warning dark:text-dark-warning border-light-warning/50 dark:border-dark-warning/40";
  }
  return "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant";
}

function paymentBadgeClasses(status: PaymentStatus) {
  if (status === "Al día") {
    return "bg-light-success-container/30 dark:bg-dark-success-container/30 text-light-success dark:text-dark-success border-light-success/40 dark:border-dark-success/40";
  }
  if (status === "Vencido") {
    return "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error";
  }
  if (status === "Suspendido") {
    return "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant";
  }
  return "bg-light-warning-container/50 dark:bg-dark-warning-container/30 text-light-warning dark:text-dark-warning border-light-warning/50 dark:border-dark-warning/40";
}

function Badge({ children, classes }: { children: string; classes: string }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-sm ${classes}`}
    >
      {children}
    </span>
  );
}

type PlayersClientProps = {
  players: Player[];
  categories: { id: string; name: string; count: number }[];
  initialCategoryId: string | null;
  initialCategoryName: string | null;
};

export default function PlayersClient({
  players: initialPlayers,
  categories,
  initialCategoryId,
  initialCategoryName,
}: PlayersClientProps) {
  const router = useRouter();
  const players = initialPlayers;
  const [activeCategory, setActiveCategory] = useState<string | null>(
    initialCategoryId,
  );
  const [query, setQuery] = useState("");
  const [sportStatus, setSportStatus] = useState("Todos");
  const [paymentStatus, setPaymentStatus] = useState("Todos");
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<Player | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isPending, startTransition] = useTransition();

  const filteredPlayers = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("es");
    return players.filter((player) => {
      const matchesCategory =
        activeCategory === null || player.categoryId === activeCategory;
      const matchesSearch =
        !search ||
        player.name.toLocaleLowerCase("es").includes(search) ||
        player.dni.includes(search);
      const matchesSport =
        sportStatus === "Todos" || player.sportStatus === sportStatus;
      const matchesPayment =
        paymentStatus === "Todos" || player.paymentStatus === paymentStatus;
      return (
        matchesCategory && matchesSearch && matchesSport && matchesPayment
      );
    });
  }, [activeCategory, paymentStatus, players, query, sportStatus]);

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filteredPlayers.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pagePlayers = filteredPlayers.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const firstItem = filteredPlayers.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const lastItem = Math.min(currentPage * pageSize, filteredPlayers.length);
  const categoryTabs = [
    {
      key: "all",
      categoryId: null,
      label: `Todas (${categories.reduce((total, category) => total + category.count, 0)})`,
    },
    ...categories.map((category) => ({
      key: category.id,
      categoryId: category.id,
      label: `${category.name} (${category.count})`,
    })),
  ];

  function selectCategory(categoryId: string | null) {
    setActiveCategory(categoryId);
    setPage(1);
    router.replace(
      categoryId
        ? `/jugadores?categoryId=${encodeURIComponent(categoryId)}`
        : "/jugadores",
      { scroll: false },
    );
  }

  function handleStatusToggle(player: Player) {
    const isActivating = !player.belongs;
    startTransition(async () => {
      try {
        await togglePlayerStatus(player.id, isActivating);
        router.refresh();
        if (isActivating) {
          toast.success("Jugador activado");
        } else {
          toast.info("Jugador pausado: no se generarán mensualidades");
        }
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo actualizar el estado del jugador.",
        );
      }
    });
  }

  function handleConfirmDelete() {
    if (!pendingDelete) return;
    startTransition(async () => {
      try {
        await deletePlayer(pendingDelete.id);
        setPendingDelete(null);
        router.refresh();
        toast.success("Jugador eliminado permanentemente");
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo eliminar al jugador.",
        );
      }
    });
  }

  async function exportPlayers() {
    setIsExporting(true);
    let objectUrl: string | null = null;
    let link: HTMLAnchorElement | null = null;

    try {
      const params = new URLSearchParams({
        query,
        sportStatus,
        paymentStatus,
      });
      if (activeCategory) {
        params.set("categoryId", activeCategory);
      }
      const response = await fetch(
        `/api/jugadores/export?${params.toString()}`,
      );
      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errorBody?.error ?? "No se pudo exportar el listado.",
        );
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        throw new Error("El archivo exportado está vacío.");
      }
      objectUrl = URL.createObjectURL(blob);
      link = document.createElement("a");
      link.href = objectUrl;
      const disposition = response.headers.get("Content-Disposition");
      const filenameMatch = disposition?.match(/filename="([^"]+)"/);
      link.download = filenameMatch?.[1] ?? "listado-jugadores.xlsx";
      document.body.appendChild(link);
      link.click();
      toast.success("Listado exportado correctamente.");
    } catch (exportError) {
      toast.error(
        exportError instanceof Error
          ? exportError.message
          : "No se pudo exportar el listado.",
      );
    } finally {
      link?.remove();
      if (objectUrl) {
        const urlToRevoke = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 0);
      }
      setIsExporting(false);
    }
  }

  function renderActions(player: Player) {
    return (
      <div className="inline-flex items-center justify-end gap-gutter-sm">
        <Link
          href={`/jugadores/nuevo?editId=${encodeURIComponent(player.id)}`}
          aria-label={`Editar a ${player.name}`}
          title="Editar jugador"
          className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
        </Link>
        <button
          type="button"
          role="switch"
          aria-checked={player.belongs}
          aria-label={`${player.belongs ? "Desactivar" : "Activar"} a ${player.name}`}
          title={player.belongs ? "Desactivar jugador" : "Activar jugador"}
          disabled={isPending}
          onClick={() => handleStatusToggle(player)}
          className={`relative inline-flex items-center w-9 h-5 rounded-full transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            player.belongs ? "bg-light-success dark:bg-dark-success" : "bg-light-error dark:bg-dark-error"
          }`}
        >
          <span
            className={`inline-block w-4 h-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest transform transition-transform duration-state-change ease-state-change ${
              player.belongs ? "translate-x-4" : "translate-x-0.5"
            }`}
          />
        </button>
        <button
          type="button"
          onClick={() => setPendingDelete(player)}
          aria-label={`Eliminar a ${player.name}`}
          title="Eliminar jugador permanentemente"
          disabled={isPending}
          className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container transition-colors disabled:opacity-50"
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
      <section
        aria-labelledby="page-title"
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h1
            id="page-title"
            className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance"
          >
            Jugadores y Categorías
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            Padrón general de alumnos inscritos, estado deportivo, apoderados y situación de mensualidad.
          </p>
        </div>
        <Link
          href="/jugadores/nuevo"
          className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">add</span>
          <span className="font-label text-label-lg whitespace-nowrap">Nuevo Alumno</span>
        </Link>
      </section>

      <section
        aria-label="Pestañas por categoría de edad"
        className="flex items-center gap-gutter-xs overflow-x-auto pb-1"
      >
        {categoryTabs.map((tab) => {
          const selected = activeCategory === tab.categoryId;
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                selectCategory(tab.categoryId);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full border font-label text-label-md transition-colors duration-state-change ${
                selected
                  ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary"
                  : "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </section>

      {activeCategory !== null && (
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-light-primary/30 dark:border-dark-primary/30 bg-light-primary-container/15 dark:bg-dark-primary-container/20 px-gutter-md py-2.5">
          <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            Filtrado por:{" "}
            <span className="font-semibold">
              {categories.find(({ id }) => id === activeCategory)?.name ??
                initialCategoryName ??
                "Categoría seleccionada"}
            </span>
          </p>
          <button
            type="button"
            onClick={() => selectCategory(null)}
            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
          >
            Ver todos
          </button>
        </div>
      )}

      <section
        aria-label="Filtros de búsqueda"
        className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-gutter-sm items-end"
      >
        <label className="lg:col-span-5 flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Buscar jugador
          </span>
          <div className="relative flex items-center">
            <span className="material-symbols-outlined text-title-md text-light-outline dark:text-dark-outline absolute left-3 pointer-events-none" aria-hidden="true">search</span>
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre o DNI..."
              className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none"
            />
          </div>
        </label>

        <label className="lg:col-span-2 flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Estado deportivo
          </span>
          <select
            value={sportStatus}
            onChange={(event) => {
              setSportStatus(event.target.value);
              setPage(1);
            }}
            className={inputClasses}
          >
            <option>Todos</option>
            <option>Activo</option>
            <option>Lesionado</option>
            <option>Inactivo</option>
          </select>
        </label>

        <label className="lg:col-span-3 flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Mensualidad
          </span>
          <select
            value={paymentStatus}
            onChange={(event) => {
              setPaymentStatus(event.target.value);
              setPage(1);
            }}
            className={inputClasses}
          >
            <option>Todos</option>
            <option>Al día</option>
            <option>Pendiente</option>
            <option>Vencido</option>
            <option>Suspendido</option>
          </select>
        </label>

        <div className="lg:col-span-2 flex items-center justify-end">
          <button
            type="button"
            onClick={exportPlayers}
            disabled={isExporting}
            className="w-full inline-flex items-center justify-center gap-gutter-xs px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors"
          >
            <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary" aria-hidden="true">download</span>
            <span className="font-label text-label-lg whitespace-nowrap">
              {isExporting ? "Exportando..." : "Exportar listado"}
            </span>
          </button>
        </div>
      </section>

      <section aria-label="Tabla de jugadores" className="hidden md:block">
        <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high">
                {["Jugador", "Edad / Nac.", "Categoría", "Posición / Pie", "Apoderado", "Estado Deportivo", "Pago", "Acciones"].map((heading) => (
                  <th key={heading} scope="col" className="py-2.5 px-3">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">{heading}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
              {pagePlayers.map((player) => (
                <tr key={player.id} className="hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-gutter-sm">
                      <span className="w-9 h-9 rounded-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-primary-container/30 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary flex items-center justify-center font-label text-label-md shrink-0">
                        {player.photoUrl ? (
                          <Image
                            src={player.photoUrl}
                            alt=""
                            width={36}
                            height={36}
                            unoptimized
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          initials(player.name)
                        )}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">{player.name}</span>
                        <span className="font-mono text-mono-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">DNI {player.dni}</span>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">{player.age === null ? "Edad sin registrar" : `${player.age} años`}</span>
                      <span className="font-label text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">{player.dob}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{player.category}</span>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{player.group}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{player.position}</span>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Pie {player.foot}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{player.guardian}</span>
                      <span className="font-label text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">{player.phone}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap"><Badge classes={sportBadgeClasses(player.sportStatus)}>{player.sportStatus}</Badge></td>
                  <td className="py-2.5 px-3 whitespace-nowrap"><Badge classes={paymentBadgeClasses(player.paymentStatus)}>{player.paymentStatus}</Badge></td>
                  <td className="py-2.5 px-3 text-right">{renderActions(player)}</td>
                </tr>
              ))}
              {pagePlayers.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    No se encontraron jugadores con los filtros actuales.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-label="Lista móvil de jugadores" className="md:hidden flex flex-col gap-gutter-md">
        {pagePlayers.length === 0 ? (
          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No se encontraron jugadores con los filtros actuales.
          </div>
        ) : (
          pagePlayers.map((player) => (
            <article key={player.id} className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="w-10 h-10 rounded-full overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-primary-container/30 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary flex items-center justify-center font-label text-label-md shrink-0">
                    {player.photoUrl ? (
                      <Image
                        src={player.photoUrl}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      initials(player.name)
                    )}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{player.name}</span>
                    <span className="font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant">DNI {player.dni}</span>
                  </div>
                </div>
                {renderActions(player)}
              </header>
              <div className="grid grid-cols-2 gap-gutter-sm border-y border-light-outline-variant dark:border-dark-outline-variant py-gutter-sm">
                <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Categoría / Grupo</span><span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{player.category} · {player.group}</span></div>
                <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Edad / Nacimiento</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{player.age === null ? "Edad sin registrar" : `${player.age} años`} · {player.dob}</span></div>
                <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Posición / Pie</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{player.position} · {player.foot}</span></div>
                <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Apoderado</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{player.guardian}</span><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{player.phone}</span></div>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <Badge classes={sportBadgeClasses(player.sportStatus)}>{player.sportStatus}</Badge>
                <Badge classes={paymentBadgeClasses(player.paymentStatus)}>{player.paymentStatus}</Badge>
              </div>
            </article>
          ))
        )}
      </section>

      <nav
        aria-label="Paginación de jugadores"
        className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-3 flex flex-col sm:flex-row items-center justify-between gap-gutter-sm"
      >
        <span className="font-label text-label-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Mostrando {firstItem}–{lastItem} de {filteredPlayers.length} jugadores
        </span>
        <div className="flex items-center gap-gutter-xs">
          <button type="button" aria-label="Página anterior" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40 text-light-on-surface dark:text-dark-on-surface"><span className="material-symbols-outlined text-title-md" aria-hidden="true">chevron_left</span></button>
          {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
            <button key={pageNumber} type="button" aria-current={pageNumber === currentPage ? "page" : undefined} onClick={() => setPage(pageNumber)} className={`w-8 h-8 rounded border font-label text-label-md ${pageNumber === currentPage ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary" : "border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"}`}>{pageNumber}</button>
          ))}
          <button type="button" aria-label="Página siguiente" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant disabled:opacity-40 text-light-on-surface dark:text-dark-on-surface"><span className="material-symbols-outlined text-title-md" aria-hidden="true">chevron_right</span></button>
        </div>
      </nav>
      <ConfirmModal
        isOpen={pendingDelete !== null}
        title={`¿Eliminar permanentemente a ${pendingDelete?.name ?? "este alumno"}?`}
        description="¿Estás seguro de que deseas eliminar permanentemente al alumno y todo su historial de matrículas, asistencias y pagos? Esta acción no se puede deshacer."
        isLoading={isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </main>
  );
}
