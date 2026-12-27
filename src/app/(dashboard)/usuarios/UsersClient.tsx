"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import {
  createUserAccount,
  resetUserPassword,
  setUserActive,
  updateUserRole,
} from "@/actions/user.actions";
import ConfirmModal from "@/components/ui/ConfirmModal";

type UserRole = "ADMIN" | "DOCENTE";

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  coachName: string | null;
};

type CoachOption = {
  id: string;
  name: string;
  email: string | null;
};

type RoleChange = {
  user: UserRow;
  role: UserRole;
};

type UsersClientProps = {
  currentUserId: string;
  users: UserRow[];
  coaches: CoachOption[];
};

const inputClasses =
  "w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface outline-none focus:border-light-primary dark:focus:border-dark-primary";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

function formatCreatedAt(value: string): string {
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeZone: "America/Lima",
  }).format(new Date(value));
}

export default function UsersClient({
  currentUserId,
  users,
  coaches,
}: UsersClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [visibleResetPasswords, setVisibleResetPasswords] = useState<
    Set<string>
  >(new Set());
  const [role, setRole] = useState<UserRole>("DOCENTE");
  const [coachId, setCoachId] = useState("");
  const [userToDeactivate, setUserToDeactivate] = useState<UserRow | null>(null);
  const [roleChange, setRoleChange] = useState<RoleChange | null>(null);

  function handleCoachChange(value: string) {
    setCoachId(value);
    const coach = coaches.find((item) => item.id === value);
    if (coach) {
      setName(coach.name);
      setEmail(coach.email ?? "");
    }
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      try {
        await createUserAccount({ name, email, password, role, coachId });
        toast.success("Cuenta creada correctamente.");
        setName("");
        setEmail("");
        setPassword("");
        setCoachId("");
        setRole("DOCENTE");
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  }

  function handleActivation(user: UserRow, isActive: boolean) {
    startTransition(async () => {
      try {
        await setUserActive(user.id, isActive);
        toast.success(
          isActive ? "Acceso activado correctamente." : "Acceso desactivado.",
        );
        setUserToDeactivate(null);
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  }

  function handleToggle(user: UserRow) {
    if (user.isActive) {
      setUserToDeactivate(user);
      return;
    }
    handleActivation(user, true);
  }

  function handleConfirmDeactivation() {
    if (userToDeactivate) {
      handleActivation(userToDeactivate, false);
    }
  }

  function handleConfirmRoleChange() {
    if (!roleChange) return;

    const { user, role: nextRole } = roleChange;
    startTransition(async () => {
      try {
        await updateUserRole(user.id, nextRole);
        toast.success(
          nextRole === "ADMIN"
            ? "Rol actualizado a administrador."
            : "Rol actualizado a docente.",
        );
        setRoleChange(null);
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  }

  function handlePasswordReset(
    event: FormEvent<HTMLFormElement>,
    userId: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const newPassword = formData.get("newPassword");
    if (typeof newPassword !== "string") {
      toast.error("Ingresa una contraseña válida.");
      return;
    }

    startTransition(async () => {
      try {
        await resetUserPassword(userId, newPassword);
        form.reset();
        toast.success("Contraseña restablecida correctamente.");
        router.refresh();
      } catch (error) {
        toast.error(errorMessage(error));
      }
    });
  }

  function toggleResetPassword(userId: string) {
    setVisibleResetPasswords((current) => {
      const next = new Set(current);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }

  return (
    <>
      <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
        <header className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Gestión de usuarios
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Administra las cuentas y el acceso al sistema.
          </p>
        </header>

        <section className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-md lg:p-gutter-lg">
          <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Crear cuenta
          </h2>
          <form
            onSubmit={handleCreate}
            autoComplete="off"
            className="mt-gutter-md grid grid-cols-1 gap-gutter-md md:grid-cols-2"
          >
            <label className="flex flex-col gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Rol de acceso
              <select
                value={role}
                onChange={(event) => {
                  const nextRole =
                    event.target.value === "ADMIN" ? "ADMIN" : "DOCENTE";
                  setRole(nextRole);
                  if (nextRole === "ADMIN") setCoachId("");
                }}
                className={inputClasses}
              >
                <option value="DOCENTE">Docente</option>
                <option value="ADMIN">Administrador</option>
              </select>
            </label>

            {role === "DOCENTE" ? (
              <label className="flex flex-col gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Vincular ficha de docente (opcional)
                <select
                  value={coachId}
                  onChange={(event) => handleCoachChange(event.target.value)}
                  className={inputClasses}
                >
                  <option value="">Ingresar datos manualmente</option>
                  {coaches.map((coach) => (
                    <option key={coach.id} value={coach.id}>
                      {coach.name}
                      {coach.email ? ` · ${coach.email}` : ""}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="flex flex-col gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Nombre completo
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={120}
                className={inputClasses}
              />
            </label>
            <label className="flex flex-col gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Correo electrónico
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                maxLength={254}
                className={inputClasses}
              />
            </label>
            <label className="flex flex-col gap-gutter-xs font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
              Contraseña inicial
              <span className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  minLength={12}
                  maxLength={1024}
                  className={`${inputClasses} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                >
                  {showPassword ? (
                    <EyeOff size={18} aria-hidden="true" />
                  ) : (
                    <Eye size={18} aria-hidden="true" />
                  )}
                </button>
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Debe tener al menos 12 caracteres.
              </span>
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-10 items-center justify-center gap-gutter-xs rounded bg-light-primary dark:bg-dark-primary px-4 py-2 font-label text-label-lg text-light-on-primary dark:text-dark-on-primary hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  person_add
                </span>
                Crear cuenta
              </button>
            </div>
          </form>
        </section>

        <section
          aria-label="Usuarios registrados"
          className="overflow-hidden rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead className="bg-light-surface-container dark:bg-dark-surface-container-high">
                <tr>
                  {["Usuario", "Correo", "Rol", "Estado", "Creado", "Acciones"].map(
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
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {users.map((user) => (
                  <tr key={user.id}>
                    <td className="px-4 py-4">
                      <span className="block font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {user.name}
                      </span>
                      {user.coachName ? (
                        <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Ficha: {user.coachName}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {user.email}
                    </td>
                    <td className="px-4 py-4 font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      {user.role === "ADMIN" ? "Administrador" : "Docente"}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={
                          user.isActive
                            ? "inline-flex rounded-full border border-light-success/40 dark:border-dark-success/40 bg-light-success-container/30 dark:bg-dark-success-container/30 px-2.5 py-1 font-label text-label-sm text-light-success dark:text-dark-success"
                            : "inline-flex rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high px-2.5 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                        }
                      >
                        {user.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="px-4 py-4 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {formatCreatedAt(user.createdAt)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex min-w-64 flex-col gap-gutter-sm">
                        <select
                          aria-label={`Cambiar rol de ${user.email}`}
                          value={user.role}
                          disabled={isPending}
                          onChange={(event) => {
                            const nextRole =
                              event.target.value === "ADMIN"
                                ? "ADMIN"
                                : "DOCENTE";
                            if (nextRole !== user.role) {
                              setRoleChange({ user, role: nextRole });
                            }
                          }}
                          className={`${inputClasses} min-h-8 py-1`}
                        >
                          <option value="DOCENTE">Docente</option>
                          <option value="ADMIN">Administrador</option>
                        </select>
                        <button
                          type="button"
                          disabled={isPending || user.id === currentUserId}
                          onClick={() => handleToggle(user)}
                          className="inline-flex min-h-8 items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high px-2 py-1 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {user.isActive ? "Desactivar acceso" : "Activar acceso"}
                        </button>
                        <form
                          autoComplete="off"
                          onSubmit={(event) => handlePasswordReset(event, user.id)}
                          className="flex gap-gutter-xs"
                        >
                          <span className="relative min-w-0 flex-1">
                            <input
                              type={
                                visibleResetPasswords.has(user.id)
                                  ? "text"
                                  : "password"
                              }
                              name="newPassword"
                              aria-label={`Nueva contraseña para ${user.email}`}
                              placeholder="Nueva contraseña (12+)"
                              required
                              minLength={12}
                              maxLength={1024}
                              className={`${inputClasses} min-w-0 pr-10`}
                            />
                            <button
                              type="button"
                              onClick={() => toggleResetPassword(user.id)}
                              aria-label={
                                visibleResetPasswords.has(user.id)
                                  ? `Ocultar nueva contraseña para ${user.email}`
                                  : `Mostrar nueva contraseña para ${user.email}`
                              }
                              aria-pressed={visibleResetPasswords.has(user.id)}
                              className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                            >
                              {visibleResetPasswords.has(user.id) ? (
                                <EyeOff size={18} aria-hidden="true" />
                              ) : (
                                <Eye size={18} aria-hidden="true" />
                              )}
                            </button>
                          </span>
                          <button
                            type="submit"
                            disabled={isPending}
                            aria-label={`Restablecer contraseña de ${user.email}`}
                            title="Restablecer contraseña"
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined" aria-hidden="true">
                              key
                            </span>
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
                {users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-gutter-lg text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    >
                      No hay usuarios registrados.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <ConfirmModal
        isOpen={roleChange !== null}
        title="Cambiar rol de usuario"
        description={
          roleChange
            ? roleChange.role === "ADMIN"
              ? `${roleChange.user.name} será administrador y podrá acceder a todos los módulos del sistema.`
              : `${roleChange.user.name} será docente y quedará restringido a /asistencia.`
            : ""
        }
        isLoading={isPending}
        confirmLabel="Cambiar rol"
        loadingLabel="Cambiando..."
        onCancel={() => setRoleChange(null)}
        onConfirm={handleConfirmRoleChange}
      />

      <ConfirmModal
        isOpen={userToDeactivate !== null}
        title="Desactivar acceso"
        description={
          userToDeactivate
            ? `La cuenta de ${userToDeactivate.name} ya no podrá iniciar sesión.`
            : ""
        }
        isLoading={isPending}
        confirmLabel="Desactivar"
        loadingLabel="Desactivando..."
        onCancel={() => setUserToDeactivate(null)}
        onConfirm={handleConfirmDeactivation}
      />
    </>
  );
}
