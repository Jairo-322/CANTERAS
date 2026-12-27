"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  assignCoachToGroup,
  createTrainingGroup,
  deleteCategory,
  deleteTrainingGroup,
  updateTrainingGroup,
  upsertCategory,
} from "@/actions/category.actions";
import ConfirmModal from "@/components/ui/ConfirmModal";

type Branch = "Mixto" | "Masculino" | "Femenino";
type CoachRole = "principal" | "asistente" | "preparador_fisico";

type TrainingGroup = {
  id: string;
  name: string;
  schedule: string;
  pitch: string;
  enrolled: number;
  capacity: number;
  coaches: { coachId: string; name: string; role: CoachRole }[];
};

type Category = {
  id: string;
  name: string;
  branch: Branch;
  minAge: number;
  maxAge: number;
  referenceBirthYear: number;
  enrolled: number;
  capacity: number;
  fee: number;
  dayFilter: string;
  groups: TrainingGroup[];
};

type CategoryDraft = {
  name: string;
  minAge: number;
  maxAge: number;
  referenceBirthYear: number;
  branch: Branch;
  fee: string;
};

type AssignmentDraft = {
  categoryId: string;
  groupId: string;
  coachId: string;
  role: CoachRole;
};

type CoachOption = { id: string; name: string };
type GroupDraft = {
  name: string;
  selectedDays: string[];
  startTime: string;
  endTime: string;
  trainingField: string;
  maxCapacity: string;
  coachId: string;
};

type PendingDeletion =
  | { kind: "category"; id: string; name: string }
  | { kind: "group"; id: string; name: string; schedule: string };

type CategoriesClientProps = {
  categories: Category[];
  activeCoaches: CoachOption[];
};

const inputClasses =
  "w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none";

const weekDays = [
  { short: "Lun", label: "Lunes" },
  { short: "Mar", label: "Martes" },
  { short: "Mié", label: "Miércoles" },
  { short: "Jue", label: "Jueves" },
  { short: "Vie", label: "Viernes" },
  { short: "Sáb", label: "Sábado" },
  { short: "Dom", label: "Domingo" },
] as const;

function parseSchedule(schedule: string): {
  selectedDays: string[];
  startTime: string;
  endTime: string;
} {
  const dayAliases: Record<string, string> = {
    Lun: "Lun",
    Mar: "Mar",
    Mié: "Mié",
    Mie: "Mié",
    Jue: "Jue",
    Vie: "Vie",
    Sáb: "Sáb",
    Sab: "Sáb",
    Dom: "Dom",
  };
  const dayMatches = schedule.match(
    /\b(Lun|Mar|Mié|Mie|Jue|Vie|Sáb|Sab|Dom)\b/giu,
  );
  const selectedDays = weekDays
    .map(({ short }) => short)
    .filter((day) =>
      dayMatches?.some((match) => dayAliases[match] === day),
    );
  const timeMatch = schedule.match(
    /\b(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})\b/,
  );

  return {
    selectedDays,
    startTime: timeMatch?.[1] ?? "",
    endTime: timeMatch?.[2] ?? "",
  };
}

function composeSchedule(
  selectedDays: string[],
  startTime: string,
  endTime: string,
): string {
  if (!selectedDays.length || !startTime || !endTime) return "";
  const days =
    selectedDays.length === 1
      ? selectedDays[0]
      : selectedDays.length === 2
        ? `${selectedDays[0]} y ${selectedDays[1]}`
        : `${selectedDays.slice(0, -1).join(", ")} y ${selectedDays.at(-1)}`;
  return `${days} ${startTime} - ${endTime}`;
}

function getBranchClasses(branch: Branch) {
  if (branch === "Mixto") {
    return "bg-light-primary-container/20 dark:bg-dark-primary-container/25 text-light-primary dark:text-dark-primary border-light-primary/40 dark:border-dark-primary/40";
  }
  if (branch === "Masculino") {
    return "bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant";
  }
  return "bg-light-secondary-container/20 dark:bg-dark-secondary-container/25 text-light-secondary dark:text-dark-secondary border-light-secondary/40 dark:border-dark-secondary/40";
}

function emptyCategoryDraft(): CategoryDraft {
  return {
    name: "Sub-14",
    minAge: 12,
    maxAge: 13,
    referenceBirthYear: new Date().getFullYear() - 13,
    branch: "Masculino",
    fee: "150.00",
  };
}

function emptyGroupDraft(): GroupDraft {
  return {
    name: "",
    selectedDays: [],
    startTime: "",
    endTime: "",
    trainingField: "",
    maxCapacity: "20",
    coachId: "",
  };
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Ocurrió un error inesperado.";
}

function formatRole(role: CoachRole): string {
  if (role === "preparador_fisico") return "Preparador físico";
  return role === "principal" ? "Principal" : "Asistente";
}

export default function CategoriesClient({
  categories,
  activeCoaches,
}: CategoriesClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState("Todas");
  const [daysFilter, setDaysFilter] = useState("Todos");
  const [categoryDrawerOpen, setCategoryDrawerOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryDraft, setCategoryDraft] = useState<CategoryDraft>(emptyCategoryDraft);
  const [categoryError, setCategoryError] = useState("");
  const [assignmentDrawerOpen, setAssignmentDrawerOpen] = useState(false);
  const [assignment, setAssignment] = useState<AssignmentDraft>({
    categoryId: "",
    groupId: "",
    coachId: "",
    role: "principal",
  });
  const [assignmentError, setAssignmentError] = useState("");
  const [groupDrawerOpen, setGroupDrawerOpen] = useState(false);
  const [groupCategoryId, setGroupCategoryId] = useState("");
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupDraft, setGroupDraft] = useState<GroupDraft>(emptyGroupDraft);
  const [groupError, setGroupError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);
  const [isDeleting, startDeleteTransition] = useTransition();
  const groupSchedulePreview = composeSchedule(
    groupDraft.selectedDays,
    groupDraft.startTime,
    groupDraft.endTime,
  );

  const filteredCategories = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("es");
    return categories.filter((category) => {
      const matchesText =
        !search ||
        category.name.toLocaleLowerCase("es").includes(search) ||
        category.groups.some((group) =>
          group.coaches.some((coach) => coach.name.toLocaleLowerCase("es").includes(search)),
        );
      const matchesBranch =
        branchFilter === "Todas" || category.branch === branchFilter;
      const matchesDays =
        daysFilter === "Todos" || category.dayFilter === daysFilter;
      return matchesText && matchesBranch && matchesDays;
    });
  }, [branchFilter, categories, daysFilter, query]);

  const activeCategories = categories;
  const groupCount = categories.reduce((total, category) => total + category.groups.length, 0);
  const enrolledCount = activeCategories.reduce((total, category) => total + category.enrolled, 0);
  const capacityCount = activeCategories.reduce((total, category) => total + category.capacity, 0);
  const occupancy = capacityCount ? Math.round((enrolledCount / capacityCount) * 100) : 0;
  const coachCount = activeCoaches.length;

  function announce(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  }

  function confirmDeletion() {
    if (!pendingDeletion) return;

    startDeleteTransition(async () => {
      try {
        if (pendingDeletion.kind === "category") {
          await deleteCategory(pendingDeletion.id);
          toast.success("Categoría eliminada correctamente");
        } else {
          await deleteTrainingGroup(pendingDeletion.id);
          toast.success("Grupo / turno eliminado correctamente");
        }
        setPendingDeletion(null);
        router.refresh();
      } catch (error) {
        toast.error(getErrorMessage(error));
      }
    });
  }

  function openCategoryDrawer(category?: Category) {
    setEditingCategoryId(category?.id ?? null);
    setCategoryDraft(
      category
        ? {
            name: category.name,
            minAge: category.minAge,
            maxAge: category.maxAge,
            referenceBirthYear: category.referenceBirthYear,
            branch: category.branch,
            fee: category.fee.toFixed(2),
          }
        : emptyCategoryDraft(),
    );
    setCategoryError("");
    setCategoryDrawerOpen(true);
    setOpenMenuId(null);
  }

  function updateAge(field: "minAge" | "maxAge", value: string) {
    const age = Number(value);
    setCategoryDraft((current) => {
      const next = { ...current, [field]: Number.isFinite(age) ? age : 0 };
      return {
        ...next,
        referenceBirthYear: new Date().getFullYear() - next.maxAge,
      };
    });
  }

  async function saveCategory() {
    const name = categoryDraft.name.trim();
    const fee = Number(categoryDraft.fee);
    if (!name) {
      setCategoryError("Ingresa el nombre de la categoría.");
      return;
    }
    if (
      categoryDraft.minAge < 4 ||
      categoryDraft.maxAge > 25 ||
      categoryDraft.minAge > categoryDraft.maxAge
    ) {
      setCategoryError("Revisa el rango de edad (de 4 a 25 años).");
      return;
    }
    if (!Number.isFinite(fee) || fee < 0) {
      setCategoryError("Ingresa una tarifa mensual válida.");
      return;
    }

    setIsSaving(true);
    try {
      await upsertCategory({
        id: editingCategoryId ?? undefined,
        name,
        minAge: categoryDraft.minAge,
        maxAge: categoryDraft.maxAge,
        referenceBirthYear: categoryDraft.referenceBirthYear,
        gender: categoryDraft.branch,
        monthlyFee: fee,
      });
      setCategoryDrawerOpen(false);
      router.refresh();
      announce(`Categoría "${name}" guardada correctamente.`);
    } catch (error) {
      setCategoryError(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  function openAssignmentDrawer(category: Category, group?: TrainingGroup) {
    const targetGroup = group ?? category.groups[0];
    if (!targetGroup) {
      announce("Esta categoría aún no tiene grupos para asignar.");
      return;
    }
    const currentAssignment = targetGroup.coaches[0];
    setAssignment({
      categoryId: category.id,
      groupId: targetGroup.id,
      coachId: currentAssignment?.coachId ?? activeCoaches[0]?.id ?? "",
      role: currentAssignment?.role ?? "principal",
    });
    setAssignmentError("");
    setAssignmentDrawerOpen(true);
    setOpenMenuId(null);
  }

  async function saveAssignment() {
    if (!assignment.groupId || !assignment.coachId) {
      setAssignmentError("Selecciona un grupo y un docente activo.");
      return;
    }
    const category = categories.find((item) => item.id === assignment.categoryId);
    const group = category?.groups.find((item) => item.id === assignment.groupId);
    setIsSaving(true);
    try {
      await assignCoachToGroup(assignment.groupId, assignment.coachId, assignment.role);
      setAssignmentDrawerOpen(false);
      router.refresh();
      announce(`Docente asignado a ${category?.name} · ${group?.name}.`);
    } catch (error) {
      setAssignmentError(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  function openGroupDrawer(category: Category, group?: TrainingGroup) {
    const parsedSchedule = parseSchedule(group?.schedule ?? "");
    setGroupCategoryId(category.id);
    setEditingGroupId(group?.id ?? null);
    setGroupDraft(
      group
        ? {
            name: group.name,
            selectedDays: parsedSchedule.selectedDays,
            startTime: parsedSchedule.startTime,
            endTime: parsedSchedule.endTime,
            trainingField: group.pitch,
            maxCapacity: String(group.capacity),
            coachId: group.coaches[0]?.coachId ?? "",
          }
        : emptyGroupDraft(),
    );
    setGroupError("");
    setGroupDrawerOpen(true);
    setOpenMenuId(null);
  }

  function toggleGroupDay(day: string) {
    setGroupDraft((current) => ({
      ...current,
      selectedDays: weekDays
        .map(({ short }) => short)
        .filter(
          (short) =>
            short === day
              ? !current.selectedDays.includes(short)
              : current.selectedDays.includes(short),
        ),
    }));
  }

  async function saveGroup() {
    const maxCapacity = Number(groupDraft.maxCapacity);
    const scheduleText = composeSchedule(
      groupDraft.selectedDays,
      groupDraft.startTime,
      groupDraft.endTime,
    );
    if (
      !groupCategoryId ||
      !groupDraft.name.trim() ||
      !groupDraft.trainingField.trim()
    ) {
      setGroupError("Completa el nombre, horario y cancha del grupo.");
      return;
    }
    if (!groupDraft.selectedDays.length) {
      setGroupError("Selecciona al menos un día.");
      return;
    }
    if (!groupDraft.startTime || !groupDraft.endTime) {
      setGroupError("Selecciona la hora de inicio y la hora de fin.");
      return;
    }
    if (groupDraft.endTime <= groupDraft.startTime) {
      setGroupError("La hora de fin debe ser posterior a la hora de inicio.");
      return;
    }
    if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
      setGroupError("La capacidad máxima debe ser un número entero mayor que cero.");
      return;
    }

    setIsSaving(true);
    try {
      const groupInput = {
        categoryId: groupCategoryId,
        name: groupDraft.name,
        scheduleText,
        trainingField: groupDraft.trainingField,
        maxCapacity,
        coachId: groupDraft.coachId || undefined,
      };
      if (editingGroupId) {
        await updateTrainingGroup({ id: editingGroupId, ...groupInput });
      } else {
        await createTrainingGroup(groupInput);
      }
      setGroupDrawerOpen(false);
      router.refresh();
      announce(
        editingGroupId
          ? "Grupo de entrenamiento actualizado correctamente."
          : "Grupo de entrenamiento creado correctamente.",
      );
    } catch (error) {
      setGroupError(getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  function renderDrawerBackdrop(onClose: () => void) {
    return (
      <button
        type="button"
        aria-label="Cerrar panel"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-light-on-surface/40 dark:bg-dark-surface-container-lowest/70"
      />
    );
  }

  const formInputClasses = inputClasses;

  return (
    <>
      <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
        <section
          aria-labelledby="page-title"
          className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-gutter-md"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h1 id="page-title" className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
              Categorías y Grupos de Entrenamiento
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Configuración de rangos de edad, turnos en cancha, profesores y cupos disponibles.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button type="button" onClick={() => openCategoryDrawer()} className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">add</span>
              <span className="font-label text-label-lg whitespace-nowrap">Nueva Categoría</span>
            </button>
          </div>
        </section>

        <section aria-label="Indicadores de categorías" className="grid grid-cols-2 xl:grid-cols-4 gap-gutter-md items-stretch">
          {[
            { title: "Categorías", value: activeCategories.length, detail: "Rangos de edad configurados", icon: "category", color: "text-light-primary dark:text-dark-primary" },
            { title: "Grupos / Horarios", value: groupCount, detail: `${groupCount} grupos activos en cancha`, icon: "schedule", color: "text-light-primary dark:text-dark-primary" },
            { title: "Ocupación Total", value: `${occupancy}%`, detail: `${enrolledCount} de ${capacityCount} cupos ocupados`, icon: "donut_large", color: "text-light-success dark:text-dark-success" },
            { title: "Profesores Activos", value: coachCount, detail: "Disponibles para asignación", icon: "sports", color: "text-light-primary dark:text-dark-primary" },
          ].map((kpi) => (
            <article key={kpi.title} className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-xs">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">{kpi.title}</h2>
                <span className={`material-symbols-outlined text-title-md shrink-0 ${kpi.color}`} aria-hidden="true">{kpi.icon}</span>
              </header>
              <div className="flex flex-col gap-0.5 min-w-0">
                <p className="font-headline text-headline-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">{kpi.value}</p>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">{kpi.detail}</span>
              </div>
            </article>
          ))}
        </section>

        <section aria-label="Filtros de categorías" className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-sm items-end">
            <label className="md:col-span-6 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Buscar categoría o entrenador</span>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none" aria-hidden="true">search</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ej. Sub-12 o Carlos Mendoza..." className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none" />
              </div>
            </label>
            <label className="md:col-span-3 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Rama</span>
              <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} className={formInputClasses}>
                <option>Todas</option><option>Mixto</option><option>Masculino</option><option>Femenino</option>
              </select>
            </label>
            <label className="md:col-span-3 flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Días de entrenamiento</span>
              <select value={daysFilter} onChange={(event) => setDaysFilter(event.target.value)} className={formInputClasses}>
                <option>Todos</option><option value="Lun-Mié-Vie">Lun-Mié-Vie</option><option value="Mar-Jue-Sáb">Mar-Jue-Sáb</option>
              </select>
            </label>
          </div>
        </section>

        {notice && (
          <div role="status" aria-live="polite" className="flex items-center justify-between gap-gutter-sm rounded-md bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container px-gutter-md py-2.5">
            <div className="flex items-center gap-gutter-sm"><span className="material-symbols-outlined text-title-lg" aria-hidden="true">check_circle</span><span className="font-label text-label-lg">{notice}</span></div>
            <button type="button" onClick={() => setNotice("")} className="font-label text-label-md underline">Cerrar</button>
          </div>
        )}

        <section aria-label="Listado de categorías" className="grid grid-cols-1 xl:grid-cols-2 gap-gutter-md items-stretch">
          {filteredCategories.length === 0 ? (
            <div className="xl:col-span-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No se encontraron categorías con los filtros aplicados.
            </div>
          ) : (
            filteredCategories.map((category) => {
              const percentage = category.capacity ? Math.round((category.enrolled / category.capacity) * 100) : 0;
              const nearCapacity = percentage >= 90;
              return (
                <article key={category.id} className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md relative">
                  <div className="flex flex-col gap-gutter-sm">
                    <header className="flex items-start justify-between gap-gutter-sm">
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">{category.name}</h2>
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-sm ${getBranchClasses(category.branch)}`}>{category.branch}</span>
                      </div>
                      <div className="relative">
                        <button type="button" onClick={() => setOpenMenuId(openMenuId === category.id ? null : category.id)} aria-label={`Opciones de ${category.name}`} className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high">
                          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">more_vert</span>
                        </button>
                        {openMenuId === category.id && (
                          <div className="absolute right-0 mt-1 w-48 rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant py-1 z-20 shadow-lg">
                            <button type="button" onClick={() => openCategoryDrawer(category)} className="w-full text-left px-3 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest">Editar</button>
                            <button type="button" onClick={() => openAssignmentDrawer(category)} className="w-full text-left px-3 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest">Asignar docente</button>
                            <button type="button" onClick={() => openGroupDrawer(category)} className="w-full text-left px-3 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest">Agregar grupo</button>
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeletion({
                                  kind: "category",
                                  id: category.id,
                                  name: category.name,
                                });
                                setOpenMenuId(null);
                              }}
                              className="mt-1 w-full border-t border-light-outline-variant dark:border-dark-outline-variant pt-2 text-left px-3 py-1.5 font-label text-label-md text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/40"
                            >
                              Eliminar categoría
                            </button>
                          </div>
                        )}
                      </div>
                    </header>

                    <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Rango: {category.minAge} a {category.maxAge} años (Año de referencia: {category.referenceBirthYear})
                    </p>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-sm tabular-nums text-light-on-surface dark:text-dark-on-surface">{category.enrolled} / {category.capacity} alumnos inscritos</span>
                        <span className={`font-mono text-label-sm tabular-nums ${nearCapacity ? "text-light-warning dark:text-dark-warning" : "text-light-primary dark:text-dark-primary"}`}>{percentage}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-highest overflow-hidden">
                        <div className={`h-full rounded-full ${nearCapacity ? "bg-light-warning dark:bg-dark-warning" : "bg-light-primary dark:bg-dark-primary"}`} style={{ width: `${percentage}%` }} />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 pt-1">
                      <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">Grupos / Turnos</span>
                      {category.groups.length > 0 ? (
                        <div className="flex flex-col gap-1.5">
                          {category.groups.map((group) => (
                            <div key={group.id} className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 flex flex-col gap-0.5">
                              <div className="flex items-center justify-between gap-gutter-sm">
                                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{group.name} · {group.pitch}</span>
                                <span className="font-mono text-label-sm tabular-nums text-light-primary dark:text-dark-primary whitespace-nowrap">{group.enrolled}/{group.capacity} cupos</span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {group.schedule} · {group.coaches.length
                                    ? group.coaches.map(({ name, role }) => `${name} (${formatRole(role)})`).join(", ")
                                    : "Sin docente asignado"}
                                </span>
                                <div className="flex items-center gap-gutter-xs">
                                  <button type="button" onClick={() => openGroupDrawer(category, group)} className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline">
                                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">edit</span>
                                    Editar
                                  </button>
                                  <button type="button" onClick={() => openAssignmentDrawer(category, group)} className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline">
                                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">manage_accounts</span>
                                    Asignar docente
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Eliminar grupo ${group.name}, horario ${group.schedule}`}
                                    title="Eliminar grupo / turno"
                                    onClick={() =>
                                      setPendingDeletion({
                                        kind: "group",
                                        id: group.id,
                                        name: group.name,
                                        schedule: group.schedule,
                                      })
                                    }
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-light-error dark:text-dark-error hover:bg-light-error-container/40 dark:hover:bg-dark-error-container/40"
                                  >
                                    <Trash2 size={15} aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Aún no hay grupos asignados.</p>
                      )}
                    </div>
                  </div>
                  <footer className="pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                    <button type="button" onClick={() => openGroupDrawer(category)} className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline">+ Añadir grupo/horario</button>
                    <Link href={`/jugadores?categoryId=${encodeURIComponent(category.id)}`} className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface">Ver lista de jugadores →</Link>
                  </footer>
                </article>
              );
            })
          )}
        </section>
      </main>

      {categoryDrawerOpen && (
        <>
          {renderDrawerBackdrop(() => setCategoryDrawerOpen(false))}
          <aside role="dialog" aria-modal="true" aria-labelledby="category-drawer-title" className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col justify-between overflow-y-auto border-l border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low shadow-2xl">
            <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary" aria-hidden="true">category</span>
                  <h2 id="category-drawer-title" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">Crear / Editar Categoría</h2>
                </div>
                <button type="button" onClick={() => setCategoryDrawerOpen(false)} aria-label="Cerrar panel de categoría" className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
                </button>
              </header>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Nombre de la categoría</span>
                <input value={categoryDraft.name} onChange={(event) => setCategoryDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Ej. Sub-14" className={inputClasses} />
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Edad mínima</span>
                  <input type="number" min={4} max={20} value={categoryDraft.minAge} onChange={(event) => updateAge("minAge", event.target.value)} className={inputClasses} />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Edad máxima</span>
                  <input type="number" min={4} max={20} value={categoryDraft.maxAge} onChange={(event) => updateAge("maxAge", event.target.value)} className={inputClasses} />
                </label>
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Año de nacimiento de referencia</span>
                <input type="number" min={1900} max={2100} value={categoryDraft.referenceBirthYear} onChange={(event) => setCategoryDraft((current) => ({ ...current, referenceBirthYear: Number(event.target.value) }))} className={`${inputClasses} font-mono tabular-nums`} />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Rama</span>
                  <select value={categoryDraft.branch} onChange={(event) => setCategoryDraft((current) => ({ ...current, branch: event.target.value as Branch }))} className={inputClasses}>
                    <option>Mixto</option><option>Masculino</option><option>Femenino</option>
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Tarifa mensual (S/)</span>
                  <input type="number" min="0" step="0.01" value={categoryDraft.fee} onChange={(event) => setCategoryDraft((current) => ({ ...current, fee: event.target.value }))} className={`${inputClasses} font-mono tabular-nums`} />
                </label>
              </div>
              {categoryError && <p role="alert" className="font-label text-label-md text-light-error dark:text-dark-error">{categoryError}</p>}
            </div>
            <footer className="p-gutter-md lg:px-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high flex flex-col sm:flex-row gap-gutter-sm">
              <button type="button" onClick={() => setCategoryDrawerOpen(false)} className="sm:w-1/3 inline-flex items-center justify-center px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest transition-colors">
                <span className="font-label text-label-lg">Cancelar</span>
              </button>
              <button type="button" onClick={saveCategory} disabled={isSaving} className="sm:w-2/3 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">save</span>
                <span className="font-label text-label-lg whitespace-nowrap">Guardar Categoría</span>
              </button>
            </footer>
          </aside>
        </>
      )}

      {assignmentDrawerOpen && (
        <>
          {renderDrawerBackdrop(() => setAssignmentDrawerOpen(false))}
          <aside role="dialog" aria-modal="true" aria-labelledby="assignment-drawer-title" className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col justify-between overflow-y-auto border-l border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low shadow-2xl">
            <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary" aria-hidden="true">manage_accounts</span>
                  <h2 id="assignment-drawer-title" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Asignar Docente a Categoría / Grupo</h2>
                </div>
                <button type="button" onClick={() => setAssignmentDrawerOpen(false)} aria-label="Cerrar asignación" className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
                </button>
              </header>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Categoría</span>
                <select value={assignment.categoryId} onChange={(event) => {
                  const categoryId = event.target.value;
                  const nextCategory = categories.find((category) => category.id === categoryId);
                  const nextGroup = nextCategory?.groups[0];
                  const currentAssignment = nextGroup?.coaches[0];
                  setAssignment({
                    categoryId,
                    groupId: nextGroup?.id ?? "",
                    coachId: currentAssignment?.coachId ?? activeCoaches[0]?.id ?? "",
                    role: currentAssignment?.role ?? "principal",
                  });
                  setAssignmentError("");
                }} className={inputClasses}>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Grupo / Turno</span>
                <select value={assignment.groupId} onChange={(event) => {
                  const groupId = event.target.value;
                  const selectedGroup = categories
                    .find((category) => category.id === assignment.categoryId)
                    ?.groups.find((group) => group.id === groupId);
                  const currentAssignment = selectedGroup?.coaches[0];
                  setAssignment((current) => ({
                    ...current,
                    groupId,
                    coachId: currentAssignment?.coachId ?? activeCoaches[0]?.id ?? "",
                    role: currentAssignment?.role ?? "principal",
                  }));
                  setAssignmentError("");
                }} disabled={!categories.find((category) => category.id === assignment.categoryId)?.groups.length} className={inputClasses}>
                  {(categories.find((category) => category.id === assignment.categoryId)?.groups ?? []).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                  {!categories.find((category) => category.id === assignment.categoryId)?.groups.length && <option value="">Sin grupos disponibles</option>}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Docente responsable</span>
                <select value={assignment.coachId} onChange={(event) => setAssignment((current) => ({ ...current, coachId: event.target.value }))} disabled={!activeCoaches.length} className={inputClasses}>
                  {activeCoaches.map((coach) => <option key={coach.id} value={coach.id}>{coach.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Rol en el grupo</span>
                <select value={assignment.role} onChange={(event) => setAssignment((current) => ({ ...current, role: event.target.value as CoachRole }))} className={inputClasses}>
                  <option value="principal">Principal</option>
                  <option value="asistente">Asistente</option>
                  <option value="preparador_fisico">Preparador físico</option>
                </select>
              </label>
              {assignmentError && <p role="alert" className="font-label text-label-md text-light-error dark:text-dark-error">{assignmentError}</p>}
              <p className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-3 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Asigna el docente al rol seleccionado. Si ese rol ya tiene otro docente, se reemplazará.
              </p>
            </div>
            <footer className="p-gutter-md lg:px-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high flex flex-col sm:flex-row gap-gutter-sm">
              <button type="button" onClick={() => setAssignmentDrawerOpen(false)} className="sm:w-1/3 inline-flex items-center justify-center px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest transition-colors">
                <span className="font-label text-label-lg">Cancelar</span>
              </button>
              <button type="button" onClick={saveAssignment} disabled={isSaving || !activeCoaches.length} className="sm:w-2/3 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">save</span>
                <span className="font-label text-label-lg whitespace-nowrap">Guardar Asignación</span>
              </button>
            </footer>
          </aside>
        </>
      )}

      {groupDrawerOpen && (
        <>
          {renderDrawerBackdrop(() => setGroupDrawerOpen(false))}
          <aside role="dialog" aria-modal="true" aria-labelledby="group-drawer-title" className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col justify-between overflow-y-auto border-l border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low shadow-2xl">
            <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary" aria-hidden="true">schedule</span>
                  <h2 id="group-drawer-title" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {editingGroupId ? "Editar grupo / horario" : "Nuevo grupo / horario"}
                  </h2>
                </div>
                <button type="button" onClick={() => setGroupDrawerOpen(false)} aria-label="Cerrar panel de grupo" className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
                </button>
              </header>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Nombre del grupo</span>
                <input value={groupDraft.name} onChange={(event) => setGroupDraft((current) => ({ ...current, name: event.target.value }))} placeholder="Ej. Grupo A" className={inputClasses} />
              </label>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Días</span>
                <div className="flex flex-wrap gap-gutter-xs">
                  {weekDays.map(({ short, label }) => {
                    const selected = groupDraft.selectedDays.includes(short);
                    return (
                      <button
                        key={short}
                        type="button"
                        aria-label={label}
                        aria-pressed={selected}
                        onClick={() => toggleGroupDay(short)}
                        className={`rounded-full border px-3 py-1.5 font-label text-label-md transition-colors ${
                          selected
                            ? "border-light-primary bg-light-primary text-light-on-primary dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary"
                            : "border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface dark:border-dark-outline-variant dark:bg-dark-surface-container-low dark:text-dark-on-surface"
                        }`}
                      >
                        {short}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Hora inicio</span>
                  <input
                    type="time"
                    value={groupDraft.startTime}
                    onChange={(event) =>
                      setGroupDraft((current) => ({
                        ...current,
                        startTime: event.target.value,
                      }))
                    }
                    className={inputClasses}
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Hora fin</span>
                  <input
                    type="time"
                    value={groupDraft.endTime}
                    min={groupDraft.startTime || undefined}
                    onChange={(event) =>
                      setGroupDraft((current) => ({
                        ...current,
                        endTime: event.target.value,
                      }))
                    }
                    className={inputClasses}
                  />
                </label>
              </div>
              <p className="rounded bg-light-surface-container dark:bg-dark-surface-container-high px-3 py-2 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Horario a guardar: {groupSchedulePreview || "Selecciona días y horas"}
              </p>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Cancha</span>
                <input value={groupDraft.trainingField} onChange={(event) => setGroupDraft((current) => ({ ...current, trainingField: event.target.value }))} placeholder="Ej. Cancha 1" className={inputClasses} />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Capacidad máxima</span>
                <input type="number" min={1} max={1000} value={groupDraft.maxCapacity} onChange={(event) => setGroupDraft((current) => ({ ...current, maxCapacity: event.target.value }))} className={`${inputClasses} font-mono tabular-nums`} />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Docente principal (opcional)</span>
                <select value={groupDraft.coachId} onChange={(event) => setGroupDraft((current) => ({ ...current, coachId: event.target.value }))} className={inputClasses}>
                  <option value="">Sin asignar</option>
                  {activeCoaches.map((coach) => <option key={coach.id} value={coach.id}>{coach.name}</option>)}
                </select>
              </label>
              {groupError && <p role="alert" className="font-label text-label-md text-light-error dark:text-dark-error">{groupError}</p>}
            </div>
            <footer className="p-gutter-md lg:px-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high flex flex-col sm:flex-row gap-gutter-sm">
              <button type="button" onClick={() => setGroupDrawerOpen(false)} className="sm:w-1/3 inline-flex items-center justify-center px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest transition-colors">
                <span className="font-label text-label-lg">Cancelar</span>
              </button>
              <button type="button" onClick={saveGroup} disabled={isSaving} className="sm:w-2/3 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary disabled:opacity-60">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">save</span>
                <span className="font-label text-label-lg whitespace-nowrap">Guardar Grupo</span>
              </button>
            </footer>
          </aside>
        </>
      )}
      <ConfirmModal
        isOpen={pendingDeletion !== null}
        title={
          pendingDeletion?.kind === "category"
            ? `¿Eliminar la categoría "${pendingDeletion.name}"?`
            : `¿Eliminar el grupo "${pendingDeletion?.name ?? ""}"?`
        }
        description={
          pendingDeletion?.kind === "category"
            ? `Se eliminará permanentemente la categoría "${pendingDeletion.name}" y sus grupos/turnos asociados. La operación se bloqueará si tiene alumnos matriculados.`
            : `¿Está seguro de eliminar solo el grupo/turno "${pendingDeletion?.name ?? ""}" con horario "${pendingDeletion?.schedule ?? ""}"? La categoría y los demás grupos se conservarán. La operación se bloqueará si tiene alumnos matriculados.`
        }
        isLoading={isDeleting}
        onCancel={() => setPendingDeletion(null)}
        onConfirm={confirmDeletion}
      />
    </>
  );
}
