"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteCoach, toggleCoachStatus } from "@/actions/coach.actions";
import ConfirmModal from "@/components/ui/ConfirmModal";

type Coach = {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string;
  phone: string | null;
  specialty: string;
  active: boolean;
  trainingGroups: {
    id: string;
    name: string;
    categoryName: string;
  }[];
};

export default function CoachesClient({ coaches }: { coaches: Coach[] }) {
  const router = useRouter();
  const [pendingDelete, setPendingDelete] = useState<Coach | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleStatusToggle(coach: Coach) {
    const isActivating = !coach.active;
    startTransition(async () => {
      try {
        await toggleCoachStatus(coach.id, isActivating);
        router.refresh();
        toast.success(
          isActivating ? "Docente activado correctamente." : "Docente desactivado.",
        );
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo actualizar el estado del docente.",
        );
      }
    });
  }

  function handleConfirmDelete() {
    if (!pendingDelete) return;
    startTransition(async () => {
      try {
        await deleteCoach(pendingDelete.id);
        setPendingDelete(null);
        router.refresh();
        toast.success("Docente eliminado permanentemente.");
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "No se pudo eliminar al docente.",
        );
      }
    });
  }

  return (
    <>
      {coaches.length ? (
        <section
          aria-label="Docentes registrados"
          className="overflow-hidden rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead className="bg-light-surface-container dark:bg-dark-surface-container-high">
                <tr>
                  {[
                    "Docente",
                    "DNI",
                    "Teléfono",
                    "Especialidad",
                    "Grupos",
                    "Estado",
                    "Acciones",
                  ].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="px-4 py-3 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {coaches.map((coach) => (
                  <tr key={coach.id}>
                    <td className="px-4 py-4 font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      {coach.firstName} {coach.lastName}
                    </td>
                    <td className="px-4 py-4 font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {coach.documentNumber}
                    </td>
                    <td className="px-4 py-4 font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {coach.phone ?? "Sin teléfono"}
                    </td>
                    <td className="px-4 py-4 font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {coach.specialty}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex max-w-sm flex-wrap gap-gutter-xs">
                        {coach.trainingGroups.length ? (
                          coach.trainingGroups.map((group) => (
                            <span
                              key={group.id}
                              className="inline-flex rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high px-2 py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"
                            >
                              {group.categoryName} · {group.name}
                            </span>
                          ))
                        ) : (
                          <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            Sin asignar
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={
                          coach.active
                            ? "inline-flex rounded-full border border-light-success/40 dark:border-dark-success/40 bg-light-success-container/30 dark:bg-dark-success-container/30 px-2.5 py-1 font-label text-label-sm text-light-success dark:text-dark-success"
                            : "inline-flex rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high px-2.5 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        }
                      >
                        {coach.active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="inline-flex items-center justify-end gap-gutter-sm">
                        <Link
                          href={`/docentes/nuevo?editId=${encodeURIComponent(coach.id)}`}
                          aria-label={`Editar a ${coach.firstName} ${coach.lastName}`}
                          title="Editar docente"
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors"
                        >
                          <span
                            className="material-symbols-outlined text-title-md"
                            aria-hidden="true"
                          >
                            edit
                          </span>
                        </Link>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={coach.active}
                          aria-label={`${coach.active ? "Desactivar" : "Activar"} a ${coach.firstName} ${coach.lastName}`}
                          title={coach.active ? "Desactivar docente" : "Activar docente"}
                          disabled={isPending}
                          onClick={() => handleStatusToggle(coach)}
                          className={`relative inline-flex items-center w-9 h-5 rounded-full transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-50 ${
                            coach.active
                              ? "bg-light-success dark:bg-dark-success"
                              : "bg-light-error dark:bg-dark-error"
                          }`}
                        >
                          <span
                            className={`inline-block w-4 h-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest transform transition-transform duration-state-change ease-state-change ${
                              coach.active ? "translate-x-4" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(coach)}
                          aria-label={`Eliminar a ${coach.firstName} ${coach.lastName}`}
                          title="Eliminar docente permanentemente"
                          disabled={isPending}
                          className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-error/40 dark:border-dark-error/40 bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-error dark:text-dark-error hover:bg-light-error-container dark:hover:bg-dark-error-container transition-colors disabled:opacity-50"
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-lg text-center">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Aún no hay docentes registrados
          </h2>
          <p className="mt-gutter-xs font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Registra al primer entrenador para poder asignarlo a un grupo.
          </p>
          <Link
            href="/docentes/nuevo"
            className="mt-gutter-md inline-flex items-center justify-center rounded bg-light-primary dark:bg-dark-primary px-4 py-2 font-label text-label-lg text-light-on-primary dark:text-dark-on-primary hover:opacity-90"
          >
            Registrar docente
          </Link>
        </section>
      )}
      <ConfirmModal
        isOpen={pendingDelete !== null}
        title={`¿Eliminar permanentemente a ${pendingDelete ? `${pendingDelete.firstName} ${pendingDelete.lastName}` : "este docente"}?`}
        description="¿Estás seguro de que deseas eliminar permanentemente al docente y sus asignaciones a grupos? Esta acción no se puede deshacer."
        isLoading={isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
