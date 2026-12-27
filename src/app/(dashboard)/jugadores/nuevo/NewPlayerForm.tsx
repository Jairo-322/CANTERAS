"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserRound } from "lucide-react";
import { enrollPlayer, updatePlayer } from "@/actions/player.actions";
import type { EnrollPlayerInput } from "@/actions/player.actions";

type TrainingGroupOption = {
  id: string;
  name: string;
  scheduleText: string;
};

type CategoryOption = {
  id: string;
  name: string;
  minAge: number;
  maxAge: number;
  referenceBirthYear: number;
  monthlyFee: number;
  groups: TrainingGroupOption[];
};

type NewPlayerFormProps = {
  categories: CategoryOption[];
  editing: {
    id: string;
    player: {
      firstName: string;
      lastName: string;
      documentType: string;
      documentNumber: string;
      birthDate: string;
      gender: string;
      photoUrl: string | null;
      position: string;
      dominantFoot: string;
      jerseyNumber: string;
      medicalNotes: string;
      status: string;
    };
    guardian: {
      firstName: string;
      lastName: string;
      documentType: string;
      documentNumber: string;
      birthDate: string;
      gender: string;
      phone: string;
      email: string;
      relationship: string;
      isEmergencyContact: boolean;
    } | null;
    categoryId: string;
    trainingGroupId: string;
    paymentPlan: "regular" | "beca";
  } | null;
};

const maxPhotoSize = 2 * 1024 * 1024;
const maxCompressedPhotoSize = 30 * 1024;
const defaultEnrollmentFee = 80;
const playerDraftKeyPattern =
  /(?:player|jugador|alumno|enrollment|inscrip|matr[ií]cula).*(?:draft|borrador|form|registro)|(?:draft|borrador|form|registro).*(?:player|jugador|alumno|enrollment|inscrip|matr[ií]cula)/i;
const playerDraftFieldNames = [
  "playerFirstName",
  "playerLastName",
  "playerDocumentNumber",
  "guardianFirstName",
  "guardianLastName",
  "guardianDocumentNumber",
];

function clearPlayerRegistrationDrafts(): boolean {
  try {
    for (const storage of [window.localStorage, window.sessionStorage]) {
      for (let index = storage.length - 1; index >= 0; index -= 1) {
        const key = storage.key(index);
        if (!key) continue;

        const value = storage.getItem(key) ?? "";
        if (
          playerDraftKeyPattern.test(key) ||
          playerDraftFieldNames.some((fieldName) => value.includes(fieldName))
        ) {
          storage.removeItem(key);
        }
      }
    }
    return true;
  } catch (error) {
    console.error("No se pudieron limpiar los borradores de inscripción.", error);
    return false;
  }
}

function dataUrlByteLength(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

async function compressProfilePhoto(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const image = document.createElement("img");
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("No se pudo cargar la imagen."));
      image.src = objectUrl;
    });

    const scale = Math.min(
      1,
      256 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    let width = Math.max(1, Math.round(image.naturalWidth * scale));
    let height = Math.max(1, Math.round(image.naturalHeight * scale));
    let quality = 0.8;
    const canvas = document.createElement("canvas");

    for (let attempt = 0; attempt < 12; attempt += 1) {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("No se pudo procesar la imagen.");
      }

      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      const photoUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrlByteLength(photoUrl) < maxCompressedPhotoSize) {
        return photoUrl;
      }

      if (quality > 0.5) {
        quality = Math.max(0.5, Number((quality - 0.1).toFixed(1)));
      } else if (Math.max(width, height) > 64) {
        width = Math.max(1, Math.round(width * 0.8));
        height = Math.max(1, Math.round(height * 0.8));
      } else {
        break;
      }
    }

    throw new Error("No se pudo comprimir la imagen por debajo de los 30 KB.");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function getLimaDate() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

function calculateAge(birthDate: string, today: string) {
  if (!birthDate) return null;
  const [birthYear, birthMonth, birthDay] = birthDate.split("-").map(Number);
  const [currentYear, currentMonth, currentDay] = today.split("-").map(Number);
  let age = currentYear - birthYear;
  if (
    currentMonth < birthMonth ||
    (currentMonth === birthMonth && currentDay < birthDay)
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function categoryForAge(age: number, categories: CategoryOption[]) {
  return (
    categories.find(({ minAge, maxAge }) => age >= minAge && age <= maxAge)?.id ??
    (age > (categories[categories.length - 1]?.maxAge ?? age)
      ? categories[categories.length - 1]?.id ?? ""
      : "")
  );
}

function medicalField(notes: string, label: string): string {
  const line = notes
    .split("\n")
    .find((item) => item.startsWith(`${label}:`));
  return line?.slice(label.length + 1).trim() ?? "";
}

function medicalObservations(notes: string): string {
  return notes
    .split("\n")
    .filter(
      (line) =>
        !line.startsWith("Grupo sanguíneo:") && !line.startsWith("Alergias:"),
    )
    .join("\n")
    .replace(/^Observaciones: ?/, "")
    .trim();
}

export default function NewPlayerForm({
  categories,
  editing,
}: NewPlayerFormProps) {
  const router = useRouter();
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const initialCategory = categories.some(
    ({ id }) => id === editing?.categoryId,
  )
    ? editing?.categoryId ?? ""
    : categories[0]?.id ?? "";
  const initialGroup =
    categories
      .find(({ id }) => id === initialCategory)
      ?.groups.find(({ id }) => id === editing?.trainingGroupId)?.id ??
    categories.find(({ id }) => id === initialCategory)?.groups[0]
      ?.id ??
    "";
  const [firstName, setFirstName] = useState(editing?.player.firstName ?? "");
  const [lastName, setLastName] = useState(editing?.player.lastName ?? "");
  const [birthDate, setBirthDate] = useState(editing?.player.birthDate ?? "");
  const [age, setAge] = useState<number | null>(
    editing ? calculateAge(editing.player.birthDate, getLimaDate()) : null,
  );
  const [category, setCategory] = useState(initialCategory);
  const [group, setGroup] = useState(initialGroup);
  const [paymentPlan, setPaymentPlan] = useState<"regular" | "beca">(
    editing?.paymentPlan ?? "regular",
  );
  const [enrollmentFeeInput, setEnrollmentFeeInput] = useState(
    defaultEnrollmentFee.toFixed(2),
  );
  const [photoUrl, setPhotoUrl] = useState(editing?.player.photoUrl ?? "");
  const [photoChanged, setPhotoChanged] = useState(false);
  const [promoted, setPromoted] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const inputClasses =
    "w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none";
  const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");
  const selectedCategory = categories.find(({ id }) => id === category);
  const higherCategory = selectedCategory
    ? categories.find(({ minAge }) => minAge > selectedCategory.maxAge)
    : undefined;
  const assignedCategoryOption = promoted && higherCategory
    ? higherCategory
    : selectedCategory;
  const selectedGroup = assignedCategoryOption?.groups.find(({ id }) => id === group);
  const assignedCategory = assignedCategoryOption
    ? `${assignedCategoryOption.name}${promoted && higherCategory ? " (Eval. técnica)" : ""}`
    : "Sin categoría";
  const assignedCategoryId = assignedCategoryOption?.id ?? "";
  const schedule = selectedGroup
    ? `${selectedGroup.name} · ${selectedGroup.scheduleText}`
    : "Sin grupo seleccionado";
  const parsedEnrollmentFee = Number(enrollmentFeeInput);
  const enrollmentFeeIsValid =
    enrollmentFeeInput.trim() !== "" &&
    Number.isFinite(parsedEnrollmentFee) &&
    parsedEnrollmentFee >= 0 &&
    parsedEnrollmentFee <= 99_999_999.99 &&
    Math.abs(parsedEnrollmentFee * 100 - Math.round(parsedEnrollmentFee * 100)) <=
      0.00001;
  const enrollmentFee = enrollmentFeeIsValid
    ? Math.round(parsedEnrollmentFee * 100) / 100
    : 0;
  const categoryFee = assignedCategoryOption?.monthlyFee ?? 0;
  const monthlyFee =
    paymentPlan === "beca"
      ? Math.round((categoryFee * 100) / 2) / 100
      : categoryFee;
  const total = Math.round((enrollmentFee + monthlyFee) * 100) / 100;
  const editingId = editing?.id ?? null;
  const initialCategoryId = initialCategory;
  const initialGroupId = initialGroup;

  const resetNewPlayerFormState = useCallback(() => {
    formRef.current?.reset();
    setFirstName("");
    setLastName("");
    setBirthDate("");
    setAge(null);
    setCategory(initialCategoryId);
    setGroup(initialGroupId);
    setPaymentPlan("regular");
    setEnrollmentFeeInput(defaultEnrollmentFee.toFixed(2));
    setPhotoUrl("");
    setPhotoChanged(false);
    setPromoted(false);
    setIsProcessingPhoto(false);
    setIsSubmitting(false);
  }, [
    initialCategoryId,
    initialGroupId,
  ]);

  useEffect(() => {
    if (editingId) return;
    if (!clearPlayerRegistrationDrafts()) {
      toast.error("No se pudieron limpiar los borradores de inscripción.");
    }
    formRef.current?.reset();
  }, [editingId, pathname]);

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    if (file.size > maxPhotoSize) {
      toast.error("La imagen no debe superar los 2 MB");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Selecciona una imagen JPEG, PNG o WebP.");
      return;
    }

    setIsProcessingPhoto(true);
    try {
      setPhotoUrl(await compressProfilePhoto(file));
      setPhotoChanged(true);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "No se pudo procesar la imagen.",
      );
    } finally {
      setIsProcessingPhoto(false);
    }
  }

  function handleBirthDateChange(event: ChangeEvent<HTMLInputElement>) {
    const newBirthDate = event.target.value;
    setBirthDate(newBirthDate);
    const calculatedAge = calculateAge(newBirthDate, getLimaDate());
    setAge(calculatedAge === null ? null : Math.max(4, calculatedAge));
    if (calculatedAge !== null) {
      const suggestedCategoryId = categoryForAge(calculatedAge, categories);
      setCategory(suggestedCategoryId);
      setPromoted(false);
      setGroup(
        categories.find(({ id }) => id === suggestedCategoryId)?.groups[0]?.id ?? "",
      );
    }
  }

  function handleCategoryChange(categoryId: string) {
    setCategory(categoryId);
    setPromoted(false);
    setGroup(categories.find(({ id }) => id === categoryId)?.groups[0]?.id ?? "");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formRef.current || isProcessingPhoto) return;
    if (!enrollmentFeeIsValid) {
      toast.error("Ingresa un monto de matrícula válido, con máximo dos decimales.");
      return;
    }

    setIsSubmitting(true);
    const formData = new FormData(formRef.current);
    const medicalNotes = [
      formData.get("bloodType") ? `Grupo sanguíneo: ${formData.get("bloodType")}` : "",
      formData.get("allergies") ? `Alergias: ${formData.get("allergies")}` : "",
      formData.get("medicalObservations")
        ? `Observaciones: ${formData.get("medicalObservations")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const input: EnrollPlayerInput = {
      player: {
        firstName: String(formData.get("playerFirstName") ?? ""),
        lastName: String(formData.get("playerLastName") ?? ""),
        documentType: String(formData.get("playerDocumentType") ?? ""),
        documentNumber: String(formData.get("playerDocumentNumber") ?? ""),
        birthDate: String(formData.get("playerBirthDate") ?? ""),
        gender: String(formData.get("playerGender") ?? ""),
        position: String(formData.get("position") ?? ""),
        dominantFoot: String(formData.get("dominantFoot") ?? ""),
        jerseyNumber: String(formData.get("jerseyNumber") ?? ""),
        medicalNotes,
        status: String(formData.get("playerStatus") ?? ""),
      },
      guardian: {
        firstName: String(formData.get("guardianFirstName") ?? ""),
        lastName: String(formData.get("guardianLastName") ?? ""),
        documentType: String(formData.get("guardianDocumentType") ?? ""),
        documentNumber: String(formData.get("guardianDocumentNumber") ?? ""),
        birthDate: String(formData.get("guardianBirthDate") ?? ""),
        gender: String(formData.get("guardianGender") ?? ""),
        phone: String(formData.get("guardianPhone") ?? ""),
        email: String(formData.get("guardianEmail") ?? ""),
        relationship: String(formData.get("relationship") ?? ""),
        isEmergencyContact: formData.get("isEmergencyContact") === "on",
      },
      categoryId: assignedCategoryId,
      trainingGroupId: group,
      paymentPlan,
      enrollmentFee,
      photoUrl: photoChanged ? photoUrl : null,
    };

    try {
      if (editing) {
        await updatePlayer(editing.id, input);
        toast.success("Cambios guardados correctamente");
      } else {
        await enrollPlayer(input);
        if (!clearPlayerRegistrationDrafts()) {
          toast.error(
            "La matrícula se guardó, pero no se pudieron limpiar los borradores.",
          );
        }
        resetNewPlayerFormState();
        toast.success("Matrícula registrada correctamente");
      }
      router.push("/jugadores");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : editing
            ? "No se pudieron guardar los cambios. Inténtalo nuevamente."
            : "No se pudo registrar la matrícula. Inténtalo nuevamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function resetForm() {
    resetNewPlayerFormState();
    if (editing) {
      router.push("/jugadores");
    } else {
      toast.success("Formulario restablecido");
    }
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
            {editing ? "Editar Alumno" : "Inscribir Alumno"}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            {editing
              ? "Actualiza los datos personales, médicos, del apoderado y de matrícula."
              : "Nueva Matrícula · Completa los datos del jugador, apoderado y plan de entrenamiento."}
          </p>
        </div>
      </section>

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        autoComplete="off"
        aria-busy={isSubmitting || isProcessingPhoto}
        className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start"
      >
        <div className="xl:col-span-8 flex flex-col gap-gutter-md">
          <section
            aria-labelledby="sec-player-title"
            className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-mono text-mono-md tabular-nums shrink-0">
                1
              </span>
              <h2
                id="sec-player-title"
                className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
              >
                Datos del Jugador
              </h2>
            </header>

            <div className="flex flex-col sm:flex-row sm:items-center gap-gutter-md p-3 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
              <div className="w-16 h-16 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center overflow-hidden shrink-0">
                {photoUrl ? (
                  <Image
                    src={photoUrl}
                    alt="Vista previa del alumno"
                    width={64}
                    height={64}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <UserRound
                    size={28}
                    aria-label="Sin foto de perfil"
                    className="text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  />
                )}
              </div>
              <div className="flex-1 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  Foto de perfil del jugador
                </span>
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Formato JPG, PNG o WebP, tamaño máximo 2 MB.
                </span>
              </div>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={isProcessingPhoto || isSubmitting}
                className="inline-flex items-center justify-center gap-gutter-xs px-3 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest cursor-pointer transition-colors duration-state-change shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-md text-light-primary dark:text-dark-primary" aria-hidden="true">
                  upload
                </span>
                <span className="font-label text-label-md">
                  {isProcessingPhoto ? "Procesando..." : "Subir foto"}
                </span>
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={handlePhotoChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nombres
                </span>
                <input
                  type="text"
                  name="playerFirstName"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="Ej. Mateo"
                  required
                  className={inputClasses}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Apellidos
                </span>
                <input
                  type="text"
                  name="playerLastName"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  placeholder="Ej. Quispe Huamán"
                  required
                  className={inputClasses}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tipo de documento
                </span>
                <select
                  name="playerDocumentType"
                  defaultValue={editing?.player.documentType ?? "DNI"}
                  className={inputClasses}
                >
                  <option value="DNI">DNI</option>
                  <option value="CE">Carné de Extranjería</option>
                  <option value="Pasaporte">Pasaporte</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Número de documento
                </span>
                <input
                  type="text"
                  name="playerDocumentNumber"
                  defaultValue={editing?.player.documentNumber ?? ""}
                  inputMode="numeric"
                  placeholder="DNI, CE o pasaporte"
                  required
                  className={`${inputClasses} tabular-nums`}
                />
              </label>
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-xs">
                  <label
                    htmlFor="player-dob"
                    className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    Fecha de nacimiento
                  </label>
                  <span
                    id="calculated-age-badge"
                    aria-live="polite"
                    className="font-label text-label-sm tabular-nums px-2 py-0.5 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container"
                  >
                    {age === null ? "—" : `${age} años`}
                  </span>
                </div>
                <input
                  id="player-dob"
                  type="date"
                  name="playerBirthDate"
                  value={birthDate}
                  onChange={handleBirthDateChange}
                  required
                  className={`${inputClasses} tabular-nums`}
                />
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sexo
                </span>
                <select name="playerGender" defaultValue={editing?.player.gender ?? ""} required className={inputClasses}>
                  <option value="" disabled>Selecciona una opción</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Femenino">Femenino</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Posición principal
                </span>
                <select name="position" defaultValue={editing?.player.position ?? ""} required className={inputClasses}>
                  <option value="" disabled>Selecciona una opción</option>
                  <option value="Arquero">Arquero</option>
                  <option value="Defensa">Defensa</option>
                  <option value="Mediocampista">Mediocampista</option>
                  <option value="Delantero">Delantero</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Pie dominante
                </span>
                <select name="dominantFoot" defaultValue={editing?.player.dominantFoot ?? ""} required className={inputClasses}>
                  <option value="" disabled>Selecciona una opción</option>
                  <option value="Derecho">Derecho</option>
                  <option value="Zurdo">Zurdo</option>
                  <option value="Ambidiestro">Ambidiestro</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  N° de camiseta
                </span>
                <input
                  type="number"
                  name="jerseyNumber"
                  defaultValue={editing?.player.jerseyNumber ?? ""}
                  min={0}
                  max={99}
                  placeholder="Opcional"
                  className={`${inputClasses} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Estado deportivo
                </span>
                <select name="playerStatus" defaultValue={editing?.player.status ?? "activo"} className={inputClasses}>
                  <option value="activo">Activo</option>
                  <option value="lesionado">Lesionado</option>
                  <option value="inactivo">Inactivo</option>
                </select>
              </label>
            </div>

            <details open={Boolean(editing?.player.medicalNotes)} className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
              <summary className="px-gutter-md py-3 flex items-center justify-between cursor-pointer select-none">
                <div className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-title-md text-light-secondary dark:text-dark-secondary" aria-hidden="true">
                    medical_services
                  </span>
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Ficha Médica y Emergencia
                  </span>
                </div>
                <span className="material-symbols-outlined text-title-md text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
                  expand_more
                </span>
              </summary>
              <div className="px-gutter-md pb-gutter-md pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Grupo sanguíneo
                  </span>
                  <select name="bloodType" defaultValue={medicalField(editing?.player.medicalNotes ?? "", "Grupo sanguíneo")} className={inputClasses}>
                    <option value="">No especificado</option>
                    {["O+", "O-", "A+", "A-", "B+", "AB+"].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Alergias
                  </span>
                  <input
                    type="text"
                    name="allergies"
                    defaultValue={medicalField(editing?.player.medicalNotes ?? "", "Alergias")}
                    placeholder="Ej. Ninguna / Penicilina"
                    className={`${inputClasses} placeholder:text-light-outline dark:placeholder:text-dark-outline`}
                  />
                </label>
                <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Observaciones médicas
                  </span>
                  <textarea
                    rows={2}
                    name="medicalObservations"
                    defaultValue={medicalObservations(editing?.player.medicalNotes ?? "")}
                    placeholder="Condiciones físicas, uso de inhalador o recomendaciones..."
                    className={`${inputClasses} placeholder:text-light-outline dark:placeholder:text-dark-outline`}
                  />
                </label>
              </div>
            </details>
          </section>

          <section
            aria-labelledby="sec-guardian-title"
            className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-mono text-mono-md tabular-nums shrink-0">
                2
              </span>
              <h2
                id="sec-guardian-title"
                className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
              >
                Datos del Apoderado / Tutor
              </h2>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Nombres del apoderado
                </span>
                <input
                  type="text"
                  name="guardianFirstName"
                  defaultValue={editing?.guardian?.firstName ?? ""}
                  placeholder="Nombres"
                  required
                  className={inputClasses}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Apellidos del apoderado
                </span>
                <input
                  type="text"
                  name="guardianLastName"
                  defaultValue={editing?.guardian?.lastName ?? ""}
                  placeholder="Apellidos"
                  required
                  className={inputClasses}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tipo de documento del apoderado
                </span>
                <select
                  name="guardianDocumentType"
                  defaultValue={editing?.guardian?.documentType ?? "DNI"}
                  className={inputClasses}
                >
                  <option value="DNI">DNI</option>
                  <option value="CE">Carné de Extranjería</option>
                  <option value="Pasaporte">Pasaporte</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Documento del apoderado
                </span>
                <input
                  type="text"
                  name="guardianDocumentNumber"
                  defaultValue={editing?.guardian?.documentNumber ?? ""}
                  inputMode="numeric"
                  placeholder="DNI, CE o pasaporte"
                  required
                  className={`${inputClasses} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Parentesco
                </span>
                <select name="relationship" defaultValue={editing?.guardian?.relationship ?? ""} required className={inputClasses}>
                  <option value="" disabled>Selecciona una opción</option>
                  <option value="Padre">Padre</option>
                  <option value="Madre">Madre</option>
                  <option value="Tutor">Tutor</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Fecha de nacimiento del apoderado
                </span>
                <input
                  type="date"
                  name="guardianBirthDate"
                  defaultValue={editing?.guardian?.birthDate ?? ""}
                  required
                  className={`${inputClasses} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sexo del apoderado
                </span>
                <select name="guardianGender" defaultValue={editing?.guardian?.gender ?? "No especificado"} className={inputClasses}>
                  <option value="No especificado">No especificado</option>
                  <option value="Femenino">Femenino</option>
                  <option value="Masculino">Masculino</option>
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Teléfono WhatsApp
                </span>
                <input
                  type="tel"
                  name="guardianPhone"
                  defaultValue={editing?.guardian?.phone ?? ""}
                  inputMode="tel"
                  placeholder="9XX XXX XXX"
                  className={`${inputClasses} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Correo electrónico
                </span>
                <input
                  type="email"
                  name="guardianEmail"
                  defaultValue={editing?.guardian?.email ?? ""}
                  inputMode="email"
                  placeholder="nombre@correo.com"
                  className={inputClasses}
                />
              </label>
              <label className="sm:col-span-2 flex items-center gap-gutter-sm pt-gutter-xs cursor-pointer">
                <input
                  type="checkbox"
                  name="isEmergencyContact"
                  defaultChecked={editing?.guardian?.isEmergencyContact ?? true}
                  className="w-4 h-4 rounded border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  Contacto principal de emergencia
                </span>
              </label>
            </div>
          </section>

          <section
            aria-labelledby="sec-plan-title"
            className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <span className="w-7 h-7 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-mono text-mono-md tabular-nums shrink-0">
                3
              </span>
              <h2
                id="sec-plan-title"
                className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
              >
                Categoría y Plan de Pago
              </h2>
            </header>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Categoría asignada por edad
                </span>
                <select
                  id="plan-category"
                  value={category}
                  onChange={(event) => handleCategoryChange(event.target.value)}
                  className={inputClasses}
                >
                  {categories.length === 0 && (
                    <option value="">No hay categorías disponibles</option>
                  )}
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.minAge}-{item.maxAge} años
                    </option>
                  ))}
                </select>
              </label>

              <div className="sm:col-span-2 flex items-center justify-between gap-gutter-md p-3 rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Asignar a categoría superior por evaluación técnica
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Requiere visto bueno del coordinador deportivo
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={promoted}
                  aria-label="Asignar a categoría superior por evaluación técnica"
                  disabled={!higherCategory}
                  onClick={() => {
                    const nextPromoted = !promoted;
                    setPromoted(nextPromoted);
                    setGroup(
                      (nextPromoted ? higherCategory : selectedCategory)?.groups[0]?.id ?? "",
                    );
                  }}
                  className={`relative inline-flex items-center w-10 h-6 rounded-full transition-colors duration-state-change ease-state-change shrink-0 ${
                    promoted
                      ? "bg-light-primary dark:bg-dark-primary"
                      : "bg-light-surface-variant dark:bg-dark-surface-variant"
                  }`}
                >
                  <span
                    className={`inline-block w-4 h-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest transform transition-transform duration-state-change ease-state-change ${
                      promoted ? "translate-x-5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Grupo / Turno de entrenamiento
                </span>
                <select
                  value={group}
                  onChange={(event) => setGroup(event.target.value)}
                  disabled={!selectedCategory}
                  className={inputClasses}
                >
                  {(promoted && higherCategory ? higherCategory : selectedCategory)
                    ?.groups.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.scheduleText}
                      </option>
                    ))}
                </select>
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Plan de pago
                </span>
                <select
                  name="paymentPlan"
                  value={paymentPlan}
                  onChange={(event) =>
                    setPaymentPlan(event.target.value as "regular" | "beca")
                  }
                  className={inputClasses}
                >
                  <option value="regular">Matrícula + Mensualidad Regular</option>
                  <option value="beca">Matrícula + Media Beca Deportiva</option>
                </select>
              </label>
            </div>
          </section>
        </div>

        <aside
          aria-labelledby="summary-title"
          className="xl:col-span-4 xl:sticky xl:top-20 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md"
        >
          <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
            <h2
              id="summary-title"
              className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
            >
              Resumen de Inscripción
            </h2>
            <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary" aria-hidden="true">
              receipt_long
            </span>
          </header>
          <div className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Alumno
              </span>
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface text-right">
                {name || "Por completar"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Categoría
              </span>
              <span
                id="sum-category"
                className="font-label text-label-lg text-light-primary dark:text-dark-primary text-right"
              >
                {assignedCategory}
              </span>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Horario
              </span>
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface text-right">
                {schedule}
              </span>
            </div>
          </div>
          <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md flex flex-col gap-gutter-sm">
            {editing ? (
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Matrícula
                </span>
                <span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  S/ {enrollmentFee.toFixed(2)}
                </span>
              </div>
            ) : (
              <label
                htmlFor="enrollment-fee"
                className="flex items-center justify-between gap-gutter-sm"
              >
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Matrícula
                </span>
                <span className="flex items-center gap-2 font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                  S/
                  <input
                    id="enrollment-fee"
                    name="enrollmentFee"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={enrollmentFeeInput}
                    onChange={(event) =>
                      setEnrollmentFeeInput(event.target.value)
                    }
                    className="w-32 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-right font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none"
                  />
                </span>
              </label>
            )}
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Primera mensualidad
              </span>
              <span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                S/ {monthlyFee.toFixed(2)}
              </span>
            </div>
          </div>
          <div className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-3 flex items-center justify-between gap-gutter-sm">
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Total a pagar
            </span>
            <span className="font-headline text-headline-lg tabular-nums text-light-success dark:text-dark-success">
              S/ {total.toFixed(2)}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row xl:flex-col gap-gutter-sm pt-gutter-xs">
            <button
              type="submit"
              disabled={
                isSubmitting ||
                isProcessingPhoto ||
                !selectedCategory ||
                !group
              }
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                how_to_reg
              </span>
              <span className="font-label text-label-lg">
                {isSubmitting
                  ? editing
                    ? "Guardando..."
                    : "Registrando..."
                  : editing
                    ? "Guardar cambios"
                    : "Registrar matrícula"}
              </span>
            </button>
            <button
              type="button"
              onClick={resetForm}
              disabled={isProcessingPhoto || isSubmitting}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-lg">Cancelar</span>
            </button>
          </div>
        </aside>
      </form>
    </main>
  );
}
