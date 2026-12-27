"use client";

import Link from "next/link";
import { useState } from "react";

type DueSoonItem = {
  id: string;
  student: string;
  dorsal: string;
  category: string;
  guardian: string;
  phone: string;
  concept: string;
  dueDate: string;
  daysLabel: string;
  amount: number;
  whatsappUrl: string | null;
};

type DueSoonTableProps = {
  items: DueSoonItem[];
  categories: string[];
};

const tableText =
  "font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider";

export default function DueSoonTable({ items, categories }: DueSoonTableProps) {
  const [activeCategory, setActiveCategory] = useState("Todas");
  const visibleItems =
    activeCategory === "Todas"
      ? items
      : items.filter((item) => item.category === activeCategory);

  return (
    <section
      aria-labelledby="due-soon-title"
      className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden"
    >
      <header className="p-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-sm">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span
            className="material-symbols-outlined text-title-lg text-light-warning dark:text-dark-warning shrink-0"
            aria-hidden="true"
          >
            schedule
          </span>
          <h2
            id="due-soon-title"
            className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
          >
            Mensualidades por Vencer (Próximos 7 días)
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border-light-warning dark:border-dark-warning font-label text-label-sm tabular-nums">
            {items.length} cuotas
          </span>
        </div>
        <div
          role="group"
          aria-label="Filtrar vencimientos por categoría"
          className="flex flex-wrap items-center gap-gutter-xs"
        >
          {["Todas", ...categories].map((category) => {
            const active = category === activeCategory;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveCategory(category)}
                className={
                  active
                    ? "inline-flex items-center px-2.5 py-1 rounded-full border bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary font-label text-label-sm transition-colors duration-state-change"
                    : "inline-flex items-center px-2.5 py-1 rounded-full border bg-light-surface-container dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest transition-colors duration-state-change"
                }
              >
                {category}
              </button>
            );
          })}
        </div>
      </header>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high">
              {["Alumno", "Categoría", "Apoderado", "Concepto", "Vencimiento", "Monto", "Acciones"].map(
                (heading) => (
                  <th
                    key={heading}
                    scope="col"
                    className={`py-2.5 px-3 ${heading === "Acciones" ? "text-right" : ""} ${
                      ["Apoderado", "Concepto", "Vencimiento", "Monto", "Acciones"].includes(heading)
                        ? "whitespace-nowrap"
                        : ""
                    }`}
                  >
                    <span className={tableText}>{heading}</span>
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            {visibleItems.length > 0 ? visibleItems.map((item) => (
              <tr
                key={item.id}
                className="hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
              >
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-gutter-sm">
                    <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-headline text-label-md shrink-0 border border-light-outline-variant dark:border-dark-outline-variant">
                      {item.student
                        .split(" ")
                        .slice(0, 2)
                        .map((part) => part[0])
                        .join("")}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                        {item.student}
                      </span>
                      <span className="font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Dorsal {item.dorsal}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border bg-light-surface-container dark:bg-dark-surface-container-high border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-sm">
                    {item.category}
                  </span>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                      {item.guardian}
                    </span>
                    <span className="font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.phone}
                    </span>
                  </div>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                    {item.concept}
                  </span>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="flex items-center gap-gutter-xs">
                    <span className="font-mono text-label-sm tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {item.dueDate}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full border bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border-light-warning dark:border-dark-warning font-label text-label-sm">
                      {item.daysLabel}
                    </span>
                  </div>
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
                    S/ {item.amount.toFixed(2)}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-gutter-xs">
                    <Link
                      href="/pagos"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-sm"
                    >
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                        payments
                      </span>
                      <span>Cobrar</span>
                    </Link>
                    {item.whatsappUrl && (
                      <a
                        href={item.whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Recordar por WhatsApp a ${item.guardian}`}
                        title="Recordar por WhatsApp"
                        className="inline-flex items-center justify-center w-8 h-8 rounded border border-light-success/50 dark:border-dark-success/50 bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container hover:opacity-90"
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          chat
                        </span>
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            )) : (
              <tr>
                <td
                  colSpan={7}
                  className="px-3 py-8 text-center font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                >
                  No hay mensualidades pendientes por vencer en los próximos 7 días.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="md:hidden p-gutter-md flex flex-col gap-gutter-sm">
        {visibleItems.length > 0 ? visibleItems.map((item) => (
          <article
            key={item.id}
            className="rounded-md bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-3 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-headline text-label-md shrink-0 border border-light-outline-variant dark:border-dark-outline-variant">
                  {item.student
                    .split(" ")
                    .slice(0, 2)
                    .map((part) => part[0])
                    .join("")}
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {item.student}
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {item.category} · Dorsal {item.dorsal}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full border bg-light-warning-container dark:bg-dark-warning-container text-light-on-warning-container dark:text-dark-on-warning-container border-light-warning dark:border-dark-warning font-label text-label-sm shrink-0">
                {item.daysLabel}
              </span>
            </div>
            <div className="flex items-center justify-between text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>
                {item.guardian} · {item.phone}
              </span>
              <span className="font-mono text-title-md tabular-nums text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                S/ {item.amount.toFixed(2)}
              </span>
            </div>
            <div className="flex flex-col gap-1 text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                {item.concept}
              </span>
              <span>
                Vence: {item.dueDate}
              </span>
            </div>
            <div className="flex items-center justify-end gap-gutter-xs pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
              {item.whatsappUrl && (
                <a
                  href={item.whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-success/50 dark:border-dark-success/50 bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-sm"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chat
                  </span>
                  <span>Recordar</span>
                </a>
              )}
              <Link
                href="/pagos"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  payments
                </span>
                <span>Cobrar</span>
              </Link>
            </div>
          </article>
        )) : (
          <p className="py-6 text-center font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No hay mensualidades pendientes por vencer en los próximos 7 días.
          </p>
        )}
      </div>
    </section>
  );
}
