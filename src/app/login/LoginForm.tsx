"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { loginAction, type LoginState } from "@/actions/auth.actions";

const initialState: LoginState = { error: "" };

export default function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (state.error) {
      toast.error(state.error);
    }
  }, [state.error]);

  return (
    <form
      action={formAction}
      autoComplete="off"
      className="flex flex-col gap-gutter-lg"
    >
      <div className="flex flex-col gap-gutter-xs">
        <label
          htmlFor="email"
          className="font-label text-label-lg text-[#14171a] dark:text-[#d8e3fb]"
        >
          Correo electrónico
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          maxLength={254}
          placeholder="nombre@canteras.local"
          aria-invalid={Boolean(state.error)}
          aria-describedby="login-error"
          className="h-12 rounded-md border border-[#d8dde3] bg-[#f8f9fb] px-4 font-body text-body-md text-[#14171a] outline-none transition-colors placeholder:text-[#8b919a] focus:border-[#c81e2b] focus:ring-2 focus:ring-[#c81e2b]/15 dark:border-[#41474f] dark:bg-[#111c2d] dark:text-[#d8e3fb] dark:placeholder:text-[#8b919a]"
        />
      </div>
      <div className="flex flex-col gap-gutter-xs">
        <label
          htmlFor="password"
          className="font-label text-label-lg text-[#14171a] dark:text-[#d8e3fb]"
        >
          Contraseña
        </label>
        <div className="flex h-12 overflow-hidden rounded-md border border-[#d8dde3] bg-[#f8f9fb] transition-colors focus-within:border-[#c81e2b] focus-within:ring-2 focus-within:ring-[#c81e2b]/15 dark:border-[#41474f] dark:bg-[#111c2d]">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            required
            maxLength={1024}
            aria-invalid={Boolean(state.error)}
            aria-describedby="login-error"
            className="min-w-0 flex-1 bg-transparent px-4 font-body text-body-md text-[#14171a] outline-none dark:text-[#d8e3fb]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
            className="px-4 text-[#5a626e] hover:text-[#c81e2b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#c81e2b] dark:text-[#c1c7d0] dark:hover:text-[#ffb3ad]"
          >
            <span className="material-symbols-outlined" aria-hidden="true">
              {showPassword ? "visibility_off" : "visibility"}
            </span>
          </button>
        </div>
      </div>
      <button
        type="submit"
        disabled={isPending}
        className="mt-gutter-sm inline-flex h-12 items-center justify-center gap-gutter-sm rounded-md bg-[#c81e2b] px-4 font-label text-label-lg text-white shadow-[0_8px_24px_rgba(200,30,43,.24)] transition-all duration-state-change hover:bg-[#a81622] hover:shadow-[0_10px_28px_rgba(200,30,43,.32)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending && (
          <span className="material-symbols-outlined animate-spin" aria-hidden="true">
            progress_activity
          </span>
        )}
        {isPending ? "Ingresando…" : "Iniciar sesión"}
      </button>
      <p id="login-error" aria-live="polite" className="sr-only">
        {state.error}
      </p>
    </form>
  );
}
