import { Suspense } from "react";
import type { ReactNode } from "react";
import { requireAdminUser } from "@/lib/session";

type AdminOnlyProps = {
  children: ReactNode;
  fallback?: ReactNode;
};

export default function AdminOnly({
  children,
  fallback = <AdminAccessFallback />,
}: AdminOnlyProps) {
  return (
    <Suspense fallback={fallback}>
      <AdminAccess>{children}</AdminAccess>
    </Suspense>
  );
}

async function AdminAccess({ children }: { children: ReactNode }) {
  await requireAdminUser();
  return children;
}

function AdminAccessFallback() {
  return (
    <main
      className="min-h-screen bg-light-surface dark:bg-dark-surface"
      aria-busy="true"
    >
      <p className="sr-only">Verificando permisos…</p>
    </main>
  );
}
