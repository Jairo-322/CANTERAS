"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { registerCoach, updateCoach } from "@/actions/coach.actions";
import type { RegisterCoachInput } from "@/actions/coach.actions";

type TrainingGroupOption = {
  id: string;
  name: string;
  categoryName: string;
};

type CoachFormProps = {
  trainingGroups: TrainingGroupOption[];
  editing: {
    id: string;
    firstName: string;
    lastName: string;
    documentNumber: string;
    phone: string;
    email: string;
    specialty: string;
    active: boolean;
  } | null;
};

const inputClasses =
  "w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

export default function CoachForm({
  trainingGroups,
  editing,
}: CoachFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const input: RegisterCoachInput = {
      firstName: String(formData.get("firstName") ?? ""),
      lastName: String(formData.get("lastName") ?? ""),
      documentNumber: String(formData.get("documentNumber") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      email: String(formData.get("email") ?? ""),
      specialty: String(formData.get("specialty") ?? ""),
      active: String(formData.get("active") ?? ""),
      trainingGroupId: String(formData.get("trainingGroupId") ?? ""),
      groupRole: String(formData.get("groupRole") ?? ""),
    };

    try {
      if (editing) {
        await updateCoach(editing.id, input);
        toast.success("Cambios guardados correctamente.");
      } else {
        await registerCoach(input);
        toast.success("Docente registrado correctamente.");
      }
      router.push("/docentes");
      router.refresh();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-4xl w-full mx-auto flex flex-col gap-gutter-md">
      <header className="flex flex-col gap-gutter-xs">
        <Link
          href="/docentes"
          className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline w-fit"
        >
          ← Volver a docentes
        </Link>
        <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
          {editing ? "Editar docente" : "Inscribir docente"}
        </h1>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {editing
            ? "Actualiza los datos personales y la especialidad del docente."
            : "Registra los datos de contacto y la especialidad del entrenador."}
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
      >
        <section className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Nombres
            </span>
            <input
              className={inputClasses}
              name="firstName"
              defaultValue={editing?.firstName}
              autoComplete="given-name"
              maxLength={120}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Apellidos
            </span>
            <input
              className={inputClasses}
              name="lastName"
              defaultValue={editing?.lastName}
              autoComplete="family-name"
              maxLength={120}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              DNI
            </span>
            <input
              className={inputClasses}
              name="documentNumber"
              defaultValue={editing?.documentNumber}
              inputMode="numeric"
              pattern="[0-9]{8}"
              maxLength={8}
              autoComplete="off"
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Teléfono
            </span>
            <input
              className={inputClasses}
              name="phone"
              defaultValue={editing?.phone}
              type="tel"
              autoComplete="tel"
              maxLength={40}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Correo electrónico <span className="font-normal"></span>
            </span>
            <input
              className={inputClasses}
              name="email"
              defaultValue={editing?.email}
              type="email"
              autoComplete="email"
              maxLength={254}
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Especialidad o rol
            </span>
            <input
              className={inputClasses}
              name="specialty"
              defaultValue={editing?.specialty}
              placeholder="Ej. Formación de arqueros"
              maxLength={100}
              required
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Estado
            </span>
            <select
              className={inputClasses}
              name="active"
              defaultValue={editing ? String(editing.active) : "true"}
            >
              <option value="true">Activo</option>
              <option value="false">Inactivo</option>
            </select>
          </label>
          {!editing && (
            <>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Grupo de entrenamiento (opcional)
                </span>
                <select
                  className={inputClasses}
                  name="trainingGroupId"
                  defaultValue=""
                  disabled={!trainingGroups.length}
                >
                  <option value="">
                    {trainingGroups.length
                      ? "Sin asignar"
                      : "No hay grupos disponibles"}
                  </option>
                  {trainingGroups.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.categoryName} · {group.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Rol en el grupo
                </span>
                <select
                  className={inputClasses}
                  name="groupRole"
                  defaultValue="principal"
                >
                  <option value="principal">Principal</option>
                  <option value="asistente">Asistente</option>
                  <option value="preparador_fisico">Preparador físico</option>
                </select>
              </label>
            </>
          )}
        </section>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md">
          <Link
            href="/docentes"
            className="inline-flex items-center justify-center rounded px-4 py-2 font-label text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
          >
            Cancelar
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-gutter-xs rounded bg-light-primary dark:bg-dark-primary px-4 py-2 font-label text-label-lg text-light-on-primary dark:text-dark-on-primary hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting
              ? editing
                ? "Guardando..."
                : "Registrando..."
              : editing
                ? "Guardar cambios"
                : "Registrar docente"}
          </button>
        </div>
      </form>
    </main>
  );
}
