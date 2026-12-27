"use client";

import Image from "next/image";
import { useState } from "react";
import { logoutAction } from "@/actions/auth.actions";

type TopbarProps = {
  onMenuClick: () => void;
  user: {
    name: string;
    email: string;
    role: "ADMIN" | "DOCENTE";
  };
};

export default function Topbar({ onMenuClick, user }: TopbarProps) {
  const [isDark, setIsDark] = useState(true);

  function toggleTheme() {
    const enabled = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", enabled);
    setIsDark(enabled);
  }

  return (
    <header className="sticky top-0 z-30 bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-gutter-md lg:px-gutter-lg py-2.5 flex items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-gutter-sm min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Abrir menú de navegación"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface shrink-0"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            menu
          </span>
        </button>
        <div className="flex lg:hidden items-center gap-gutter-sm min-w-0">
          <Image
            src="/canteras-login-logo.png"
            alt="Logo CANTERAS"
            width={359}
            height={338}
            className="w-8 h-8 object-contain shrink-0"
          />
          <span className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
            CANTERAS
          </span>
        </div>
      </div>

      <div className="flex items-center gap-gutter-sm sm:gap-gutter-md shrink-0">
        <button
          id="theme-toggle-btn"
          type="button"
          onClick={toggleTheme}
          aria-label="Cambiar entre modo oscuro y claro"
          className="inline-flex items-center justify-center gap-gutter-xs px-2.5 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            {isDark ? "light_mode" : "dark_mode"}
          </span>
          <span className="hidden md:inline font-label text-label-md">
            {isDark ? "Modo claro" : "Modo oscuro"}
          </span>
        </button>

        <div className="flex items-center gap-gutter-sm pl-gutter-sm border-l border-light-outline-variant dark:border-dark-outline-variant">
          <div className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center font-headline text-label-md shrink-0">
            {user.name
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0]?.toLocaleUpperCase("es"))
              .join("")}
          </div>
          <div className="hidden sm:flex flex-col">
            <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface leading-tight">
              {user.name}
            </span>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {user.role === "ADMIN" ? "Administrador" : "Docente"} · {user.email}
            </span>
          </div>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Cerrar sesión"
            className="inline-flex h-9 items-center justify-center gap-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container px-2.5 text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              logout
            </span>
            <span className="hidden md:inline font-label text-label-md">
              Cerrar sesión
            </span>
          </button>
        </form>
      </div>
    </header>
  );
}
