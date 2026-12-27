import { Suspense } from "react";
import { redirect } from "next/navigation";
import Image from "next/image";
import LoginForm from "./LoginForm";
import { getSessionUser } from "@/lib/session";

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginSessionFallback />}>
      <LoginPageContent />
    </Suspense>
  );
}

async function LoginPageContent() {
  const user = await getSessionUser();
  if (user) {
    redirect(user.role === "DOCENTE" ? "/asistencia" : "/");
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0b0d10] px-page-margin py-gutter-lg sm:py-gutter-xl">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(200,30,43,.22),transparent_34%),radial-gradient(circle_at_85%_80%,rgba(217,155,0,.13),transparent_30%)]"
      />
      <div
        aria-hidden="true"
        className="absolute -left-24 bottom-[-8rem] h-72 w-72 rounded-full border border-[#d99b00]/20"
      />
      <div
        aria-hidden="true"
        className="absolute -right-16 top-[-6rem] h-56 w-56 rounded-full border border-[#c81e2b]/25"
      />

      <div className="relative mx-auto flex min-h-[calc(100vh-64px)] w-full max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[28px] border border-white/10 bg-white shadow-[0_24px_80px_rgba(0,0,0,.45)] dark:bg-[#171a1f] lg:grid-cols-[0.92fr_1.08fr]">
          <section className="relative isolate flex flex-col overflow-hidden bg-[#111417] px-6 py-8 text-white sm:px-10 sm:py-10 lg:px-12 lg:py-14">
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[radial-gradient(circle_at_50%_12%,rgba(200,30,43,.36),transparent_38%),linear-gradient(145deg,transparent_55%,rgba(217,155,0,.08))]"
            />
            <div
              aria-hidden="true"
              className="absolute -right-16 top-24 h-44 w-44 rounded-full border border-[#d99b00]/25"
            />

            <div className="relative z-10 flex h-full flex-col items-center justify-center text-center lg:items-start lg:text-left">
              <div className="mb-gutter-lg rounded-[28px] border border-[#d99b00]/60 bg-[#090b0d] p-2 shadow-[0_18px_48px_rgba(0,0,0,.45)]">
                <Image
                  src="/canteras-login-logo.png"
                  alt="Escudo oficial de CANTERAS URUBAMBA"
                  width={768}
                  height={768}
                  priority
                  sizes="(max-width: 1024px) 176px, 224px"
                  className="h-44 w-44 rounded-[22px] object-contain sm:h-52 sm:w-52 lg:h-56 lg:w-56"
                />
              </div>

              <div className="flex items-center gap-gutter-sm">
                <span className="h-px w-8 bg-[#d99b00]" />
                <p className="font-label text-label-md uppercase tracking-[0.22em] text-[#d99b00]">
                  Academia deportiva
                </p>
              </div>
              <h2 className="mt-gutter-md font-headline text-display-lg-mobile text-white sm:text-display-lg">
                CANTERAS · URUBAMBA
              </h2>
              <p className="mt-gutter-sm max-w-sm font-body text-body-lg text-white/70">
                Sistema de gestión deportiva para acompañar el desarrollo de
                nuestros atletas.
              </p>

              <div className="mt-gutter-lg hidden items-center gap-gutter-sm border-t border-white/10 pt-gutter-md lg:flex">
                <span className="material-symbols-outlined text-[#d99b00]" aria-hidden="true">
                  shield
                </span>
                <span className="font-label text-label-md uppercase tracking-widest text-white/60">
                  Identidad · Disciplina · Rendimiento
                </span>
              </div>
            </div>
          </section>

          <section className="relative flex flex-col justify-center bg-white px-6 py-10 sm:px-10 sm:py-12 lg:px-14 dark:bg-[#171a1f]">
            <div
              aria-hidden="true"
              className="absolute right-0 top-0 h-24 w-24 border-b border-l border-[#c81e2b]/10"
            />
            <div className="relative mx-auto w-full max-w-md">
              <div className="mb-gutter-lg">
                <div className="mb-gutter-sm flex items-center gap-gutter-sm">
                  <span className="h-2 w-2 rounded-full bg-[#c81e2b]" />
                  <p className="font-label text-label-md uppercase tracking-[0.18em] text-[#c81e2b]">
                    Acceso al sistema
                  </p>
                </div>
                <h1 className="font-headline text-headline-lg text-[#14171a] dark:text-[#f6f7f9]">
                  Iniciar sesión
                </h1>
                <p className="mt-gutter-sm font-body text-body-md text-[#5a626e] dark:text-[#c1c7d0]">
                  Ingresa tus credenciales para acceder a tu panel de gestión.
                </p>
              </div>
              <LoginForm />
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function LoginSessionFallback() {
  return (
    <main
      className="min-h-screen bg-light-surface dark:bg-dark-surface"
      aria-busy="true"
    >
      <p className="sr-only">Comprobando sesión…</p>
    </main>
  );
}
