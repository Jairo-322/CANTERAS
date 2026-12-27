"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { saveSessionAttendance } from "@/actions/attendance.actions";
import { attendanceCategoryFileName } from "@/lib/attendance-file-name";

type AttendanceStatus = "presente" | "tarde" | "justificada" | "injustificada";

type Player = {
  id: string;
  name: string;
  initials: string;
  age: number | null;
  year: number | null;
  dorsal: string;
  status: AttendanceStatus;
  note: string;
  hasOverdueInvoice: boolean;
  hasMedicalNotes: boolean;
};

type CategoryOption = { id: string; name: string };
type GroupOption = {
  id: string;
  name: string;
  schedule: string;
  coach: string | null;
};

type AttendanceClientProps = {
  categories: CategoryOption[];
  groups: GroupOption[];
  categoryId: string;
  trainingGroupId: string;
  sessionDate: string;
  topic: string;
  players: Player[];
};

const statuses: { value: AttendanceStatus; label: string }[] = [
  { value: "presente", label: "Presente" },
  { value: "tarde", label: "Tarde" },
  { value: "justificada", label: "Justificada" },
  { value: "injustificada", label: "Injustificada" },
];

const activeStatusClasses: Record<AttendanceStatus, string> = {
  presente:
    "bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container border-light-success dark:border-dark-success",
  tarde:
    "bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border-light-warning dark:border-dark-warning",
  justificada:
    "bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-light-primary dark:border-dark-primary",
  injustificada:
    "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error",
};

const inputClasses =
  "w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none";

function StatusButtons({
  player,
  mobile = false,
  onChange,
}: {
  player: Player;
  mobile?: boolean;
  onChange: (id: string, status: AttendanceStatus) => void;
}) {
  return (
    <div
      className={mobile ? "grid grid-cols-2 gap-gutter-xs" : "flex items-center gap-gutter-xs"}
      role="group"
      aria-label={`Estado de ${player.name}`}
    >
      {statuses.map(({ value, label }) => {
        const active = player.status === value;
        const inactiveClasses =
          "bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:text-light-on-surface dark:hover:text-dark-on-surface";
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(player.id, value)}
            className={`${
              mobile
                ? "w-full py-2 px-3 rounded-full border font-label text-label-md text-center"
                : "px-2.5 py-1 rounded-full border font-label text-label-sm whitespace-nowrap"
            } transition-colors duration-state-change ease-state-change ${
              active ? activeStatusClasses[value] : inactiveClasses
            }`}
          >
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "No se pudo guardar la asistencia.";
}

export default function AttendanceClient({
  categories,
  groups,
  categoryId,
  trainingGroupId,
  sessionDate,
  topic: initialTopic,
  players: initialPlayers,
}: AttendanceClientProps) {
  const [players, setPlayers] = useState(initialPlayers);
  const [topic, setTopic] = useState(initialTopic);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState("");

  const total = players.length;
  const present = players.filter((player) => player.status === "presente").length;
  const late = players.filter((player) => player.status === "tarde").length;
  const absent = players.filter(
    (player) => player.status === "justificada" || player.status === "injustificada",
  ).length;

  function setPlayerStatus(id: string, status: AttendanceStatus) {
    setPlayers((current) =>
      current.map((player) => (player.id === id ? { ...player, status } : player)),
    );
    setIsSaved(false);
  }

  function setPlayerNote(id: string, note: string) {
    setPlayers((current) =>
      current.map((player) => (player.id === id ? { ...player, note } : player)),
    );
    setIsSaved(false);
  }

  function markAllPresent() {
    setPlayers((current) => current.map((player) => ({ ...player, status: "presente" })));
    setIsSaved(false);
  }

  async function saveAttendance() {
    if (!categoryId || !trainingGroupId) {
      setError("Selecciona una categoría y un grupo.");
      return;
    }

    setIsSaving(true);
    setError("");
    try {
      await saveSessionAttendance({
        categoryId,
        trainingGroupId,
        sessionDate,
        topic,
        players: players.map(({ id, status, note }) => ({
          playerId: id,
          status,
          notes: note,
        })),
      });
      setIsSaved(true);
    } catch (saveError) {
      setError(getErrorMessage(saveError));
      setIsSaved(false);
    } finally {
      setIsSaving(false);
    }
  }

  async function exportAttendance() {
    if (!trainingGroupId || !sessionDate) {
      toast.error("Selecciona un grupo y una fecha.");
      return;
    }

    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        groupId: trainingGroupId,
        date: sessionDate,
      });
      const response = await fetch(`/api/asistencia/export?${params.toString()}`);
      if (!response.ok) {
        throw new Error("No se pudo exportar el Excel.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const categoryName =
        categories.find(({ id }) => id === categoryId)?.name ?? "general";
      const categoryFileName = attendanceCategoryFileName(categoryName);
      link.href = url;
      link.download = `asistencia-${categoryFileName}-${sessionDate}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success("Excel descargado correctamente");
    } catch (exportError) {
      toast.error(
        exportError instanceof Error
          ? exportError.message
          : "No se pudo exportar el Excel.",
      );
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <>
      <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-6 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
        <section aria-labelledby="page-title" className="flex flex-col gap-gutter-md">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h1
                id="page-title"
                className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance"
              >
                Llamar Asistencia por Categoría
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                Registra la asistencia diaria, tardanzas y observaciones de entrenamiento por grupo.
              </p>
            </div>
          </div>

          <form
            method="get"
            className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md"
          >
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Categoría
              </span>
              <select
                name="categoryId"
                value={categoryId}
                onChange={(event) => event.currentTarget.form?.requestSubmit()}
                className={inputClasses}
              >
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Grupo / Horario
              </span>
              <select
                name="groupId"
                value={trainingGroupId}
                onChange={(event) => event.currentTarget.form?.requestSubmit()}
                className={inputClasses}
                disabled={groups.length === 0}
              >
                {groups.length === 0 ? (
                  <option value="">Sin grupos disponibles</option>
                ) : (
                  groups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.name} - {group.schedule}
                      {group.coach ? ` · ${group.coach}` : ""}
                    </option>
                  ))
                )}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Fecha de entrenamiento
              </span>
              <input
                name="date"
                type="date"
                value={sessionDate}
                onChange={(event) => event.currentTarget.form?.requestSubmit()}
                className={`${inputClasses} tabular-nums`}
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tema de la sesión
              </span>
              <input
                type="text"
                value={topic}
                onChange={(event) => {
                  setTopic(event.target.value);
                  setIsSaved(false);
                }}
                placeholder="Ej. Control y pase"
                className={`${inputClasses} placeholder:text-light-outline dark:placeholder:text-dark-outline`}
              />
            </label>
          </form>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={exportAttendance}
              disabled={isExporting || !trainingGroupId || !sessionDate}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet
                className="size-5 text-light-primary dark:text-dark-primary"
                aria-hidden="true"
              />
              <span className="font-label text-label-lg">
                {isExporting ? "Exportando..." : "Exportar Excel"}
              </span>
            </button>
          </div>
        </section>

        <section aria-label="Resumen de asistencia" className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
            {[
              { label: "Total alumnos", value: total, icon: "groups", id: "stat-total", color: "text-light-primary dark:text-dark-primary" },
              { label: "Presentes", value: present, icon: "check_circle", id: "stat-present", color: "text-light-success dark:text-dark-success" },
              { label: "Tardanzas", value: late, icon: "schedule", id: "stat-late", color: "text-light-warning dark:text-dark-warning" },
              { label: "Faltas", value: absent, icon: "event_busy", id: "stat-absent", color: "text-light-error dark:text-dark-error" },
            ].map(({ label, value, icon, id, color }) => (
              <article
                key={label}
                className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-xs"
              >
                <header className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {label}
                  </h2>
                  <span className={`material-symbols-outlined text-title-md ${color}`} aria-hidden="true">
                    {icon}
                  </span>
                </header>
                <p id={id} className={`font-headline text-headline-lg tabular-nums ${color}`}>
                  {value}
                </p>
              </article>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Lista de Jugadores
              </h2>
              <span className="font-label text-label-md px-2.5 py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant">
                {categories.find(({ id }) => id === categoryId)?.name ?? "Sin categoría"}
                {groups.find(({ id }) => id === trainingGroupId)
                  ? ` · ${groups.find(({ id }) => id === trainingGroupId)?.name}`
                  : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={markAllPresent}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-title-md text-light-success dark:text-dark-success" aria-hidden="true">
                done_all
              </span>
              <span className="font-label text-label-lg">Marcar todos Presente</span>
            </button>
          </div>
        </section>

        <section aria-label="Tabla de asistencia" className="hidden md:block">
          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high">
                  {["Jugador", "Edad / Año", "N° de Camiseta", "Estado", "Observación"].map((heading) => (
                    <th key={heading} scope="col" className="py-2.5 px-3">
                      <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">
                        {heading}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {players.map((player) => (
                  <tr
                    key={player.id}
                    className="hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
                  >
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-gutter-sm">
                        <div className="w-8 h-8 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center font-headline text-label-sm text-light-primary dark:text-dark-primary shrink-0">
                          {player.initials}
                        </div>
                        <div className="flex flex-col">
                          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                            {player.name}
                          </span>
                          {(player.hasOverdueInvoice || player.hasMedicalNotes) && (
                            <span className="flex gap-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {player.hasOverdueInvoice && <span title="Tiene cuotas vencidas">Cuota vencida</span>}
                              {player.hasMedicalNotes && <span title="Tiene notas médicas">Nota médica</span>}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="font-body text-body-md tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {player.age === null || player.year === null
                          ? "Edad sin registrar"
                          : `${player.age}a (${player.year})`}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <span className="font-mono text-mono-md tabular-nums px-2 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface">
                        #{player.dorsal}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <StatusButtons player={player} onChange={setPlayerStatus} />
                    </td>
                    <td className="py-2 px-3 min-w-36">
                      <input
                        type="text"
                        value={player.note}
                        onChange={(event) => setPlayerNote(player.id, event.target.value)}
                        placeholder="Observación..."
                        aria-label={`Observación para ${player.name}`}
                        className="w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {players.length === 0 && (
              <p className="p-gutter-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No hay alumnos con matrícula vigente en este grupo.
              </p>
            )}
          </div>
        </section>

        <section aria-label="Lista móvil de asistencia" className="md:hidden flex flex-col gap-gutter-md">
          {players.map((player) => (
            <article
              key={player.id}
              className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
            >
              <header className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <div className="w-10 h-10 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center font-headline text-label-lg text-light-primary dark:text-dark-primary shrink-0">
                    {player.initials}
                  </div>
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                      {player.name}
                    </h3>
                    <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {player.age === null || player.year === null
                        ? "Edad sin registrar"
                        : `${player.age} años · Nac. ${player.year}`}
                    </p>
                    {(player.hasOverdueInvoice || player.hasMedicalNotes) && (
                      <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {player.hasOverdueInvoice ? "Cuota vencida" : ""}
                        {player.hasOverdueInvoice && player.hasMedicalNotes ? " · " : ""}
                        {player.hasMedicalNotes ? "Nota médica" : ""}
                      </p>
                    )}
                  </div>
                </div>
                <span className="font-mono text-mono-md tabular-nums px-2.5 py-1 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface">
                  #{player.dorsal}
                </span>
              </header>
              <StatusButtons player={player} mobile onChange={setPlayerStatus} />
              <input
                type="text"
                value={player.note}
                onChange={(event) => setPlayerNote(player.id, event.target.value)}
                placeholder="Añadir observación..."
                aria-label={`Observación para ${player.name}`}
                className="w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none"
              />
            </article>
          ))}
          {players.length === 0 && (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No hay alumnos con matrícula vigente en este grupo.
            </p>
          )}
        </section>
      </main>

      <div className="sticky bottom-14 lg:bottom-0 z-30 bg-light-surface-container-low dark:bg-dark-surface-container-high border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-md lg:px-gutter-lg py-2.5 flex items-center justify-between gap-gutter-md mb-14 lg:mb-0">
        <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-xs sm:gap-gutter-md min-w-0">
          <span
            id="bottom-summary-text"
            className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums whitespace-nowrap"
          >
            {present}/{total} presentes
          </span>
          {isSaved && (
            <span role="status" className="font-label text-label-md text-light-success dark:text-dark-success">
              Asistencia guardada correctamente.
            </span>
          )}
          {error && (
            <span role="alert" className="font-label text-label-md text-light-error dark:text-dark-error">
              {error}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={saveAttendance}
          disabled={isSaving || !categoryId || !trainingGroupId}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            save
          </span>
          <span className="font-label text-label-lg">
            {isSaving ? "Guardando..." : "Guardar Asistencia"}
          </span>
        </button>
      </div>
    </>
  );
}
