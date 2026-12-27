"use client";

import { useEffect, useId, useRef } from "react";
import { AlertTriangle } from "lucide-react";

type ConfirmModalProps = {
  isOpen: boolean;
  title: string;
  description: string;
  isLoading?: boolean;
  confirmLabel?: string;
  loadingLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function ConfirmModal({
  isOpen,
  title,
  description,
  isLoading = false,
  confirmLabel = "Sí, eliminar",
  loadingLabel = "Eliminando...",
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const titleId = useId();
  const descriptionId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    cancelButtonRef.current?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isLoading) {
        onCancel();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isLoading, isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/70 dark:bg-black/70 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isLoading) onCancel();
      }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={isLoading}
        className="w-full max-w-md rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 text-light-on-surface dark:text-dark-on-surface shadow-xl dark:shadow-2xl"
      >
        <div className="flex items-start gap-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-error-container dark:bg-red-500/10 text-light-error dark:text-red-400">
            <AlertTriangle size={22} aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-2">
            <h2 id={titleId} className="font-headline text-headline-md">
              {title}
            </h2>
            <p
              id={descriptionId}
              className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
            >
              {description}
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-high dark:bg-dark-surface-container-high px-4 py-2 font-label text-label-md text-light-on-surface dark:text-dark-on-surface transition-colors hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className="rounded bg-light-primary dark:bg-red-600 px-4 py-2 font-label text-label-md text-light-on-primary dark:text-white transition-colors hover:bg-[#A81622] dark:hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? loadingLabel : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
