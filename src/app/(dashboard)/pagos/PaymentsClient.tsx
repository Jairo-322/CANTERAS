"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  previewNextMonthlyInvoices,
  registerPayment,
  renewNextMonthlyInvoices,
} from "@/actions/payment.actions";
import { toast } from "sonner";
import PaymentReceiptModal from "./PaymentReceiptModal";

type PaymentStatus = "Pagado" | "Parcial" | "Pendiente" | "Vencido";
type FeeId = string;
type PaymentMethod = "efectivo" | "yape_plin" | "transferencia" | "tarjeta";
// type PaymentMethod = "efectivo" | "yape_plin" ;

export type PaymentInvoice = {
  id: string;
  playerId: string;
  student: string;
  dni: string;
  category: string;
  group: string;
  guardian: string;
  phone: string;
  concept: string;
  period: string;
  dueDate: string;
  dueDateKey: string;
  amount: number;
  balance: number;
  status: PaymentStatus;
  playerActive: boolean;
  payments: {
    id: string;
    amount: number;
    date: string;
    dateKey: string;
    method: string;
    referenceCode: string | null;
    notes: string | null;
  }[];
};

export type PaymentStats = {
  monthlyCollected: number;
  pendingAmount: number;
  pendingInvoices: number;
  dueSoonInvoices: number;
  overdueAmount: number;
  overdueInvoices: number;
};

const paymentMethods: { name: PaymentMethod; label: string; icon: string }[] = [
  { name: "efectivo", label: "Efectivo", icon: "payments" },
  { name: "yape_plin", label: "Yape / Plin", icon: "phone_iphone" },
  { name: "transferencia", label: "Transferencia", icon: "account_balance" },
  { name: "tarjeta", label: "Tarjeta", icon: "credit_card" },
];

const inputClasses =
  "w-full rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none";

const PAGE_SIZE = 10;

function paginationItems(currentPage: number, pageCount: number) {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "end", pageCount] as const;
  }
  if (currentPage >= pageCount - 3) {
    return [
      1,
      "start",
      pageCount - 4,
      pageCount - 3,
      pageCount - 2,
      pageCount - 1,
      pageCount,
    ] as const;
  }
  return [
    1,
    "start",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "end",
    pageCount,
  ] as const;
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

function statusClasses(status: PaymentStatus) {
  if (status === "Pagado") {
    return "bg-light-success-container/30 dark:bg-dark-success-container/30 text-light-success dark:text-dark-success border-light-success/40 dark:border-dark-success/40";
  }
  if (status === "Vencido") {
    return "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border-light-error dark:border-dark-error";
  }
  if (status === "Parcial") {
    return "bg-light-primary-container/20 dark:bg-dark-primary-container/25 text-light-primary dark:text-dark-primary border-light-primary/40 dark:border-dark-primary/40";
  }
  return "bg-light-warning-container/50 dark:bg-dark-warning-container/30 text-light-warning dark:text-dark-warning border-light-warning/50 dark:border-dark-warning/40";
}

function StatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border font-label text-label-sm ${statusClasses(status)}`}>
      {status}
    </span>
  );
}

function amountLabel(amount: number) {
  return `S/ ${amount.toFixed(2)}`;
}

function paymentMethodLabel(method: string, referenceCode: string | null) {
  const label =
    paymentMethods.find((option) => option.name === method)?.label ?? method;
  return referenceCode ? `${label} - #${referenceCode.replace(/^#/, "")}` : label;
}

export default function PaymentsClient({
  invoices,
  stats,
  todayKey,
  monthName,
}: {
  invoices: PaymentInvoice[];
  stats: PaymentStats;
  todayKey: string;
  monthName: string;
}) {
  const router = useRouter();
  const payments = invoices;
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("Todas");
  const [conceptFilter, setConceptFilter] = useState("Todos");
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [currentPage, setCurrentPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPaymentId, setDrawerPaymentId] = useState<string | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<PaymentInvoice | null>(null);
  const [selectedFees, setSelectedFees] = useState<FeeId[]>([]);
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayKey);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>("efectivo");
  const [reference, setReference] = useState("");
  const [partialPayment, setPartialPayment] = useState(false);
  const [drawerError, setDrawerError] = useState("");
  const [receiptData, setReceiptData] = useState<{
    invoice: PaymentInvoice;
    payment: PaymentInvoice["payments"][number];
    emissionDate: string;
  } | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [isSubmitting, startTransition] = useTransition();
  const [renewalDialogOpen, setRenewalDialogOpen] = useState(false);
  const [renewalPreview, setRenewalPreview] = useState<{
    eligibleCount: number;
    estimatedTotal: number;
  } | null>(null);
  const [isRenewalPreviewing, startRenewalPreview] = useTransition();
  const [isRenewing, startRenewal] = useTransition();

  const filteredPayments = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("es");
    return payments.filter((payment) => {
      const matchesQuery =
        !search ||
        payment.student.toLocaleLowerCase("es").includes(search) ||
        payment.dni.includes(search) ||
        payment.guardian.toLocaleLowerCase("es").includes(search);
      const matchesCategory =
        categoryFilter === "Todas" || payment.category === categoryFilter;
      const matchesConcept =
        conceptFilter === "Todos" || payment.concept === conceptFilter;
      const matchesStatus =
        statusFilter === "Todos" || payment.status === statusFilter;
      return matchesQuery && matchesCategory && matchesConcept && matchesStatus;
    });
  }, [categoryFilter, conceptFilter, payments, query, statusFilter]);

  const pageCount = Math.max(
    1,
    Math.ceil(filteredPayments.length / PAGE_SIZE),
  );
  const [previousPageCount, setPreviousPageCount] = useState(pageCount);
  if (previousPageCount !== pageCount) {
    setPreviousPageCount(pageCount);
    setCurrentPage((page) => Math.min(page, pageCount));
  }
  const safeCurrentPage = Math.min(currentPage, pageCount);
  const paginatedPayments = filteredPayments.slice(
    (safeCurrentPage - 1) * PAGE_SIZE,
    safeCurrentPage * PAGE_SIZE,
  );
  const visibleStart =
    filteredPayments.length === 0
      ? 0
      : (safeCurrentPage - 1) * PAGE_SIZE + 1;
  const visibleEnd = Math.min(
    safeCurrentPage * PAGE_SIZE,
    filteredPayments.length,
  );

  function openPaymentDrawer(payment?: PaymentInvoice) {
    setDrawerPaymentId(payment?.id ?? null);
    setSelectedStudent(payment ?? null);
    const nextFees =
      payment && payment.balance > 0 && payment.status !== "Pagado"
        ? [payment.id]
        : [];
    setSelectedFees(nextFees);
    setAmount(
      payment && nextFees.length ? payment.balance.toFixed(2) : "0.00",
    );
    setPaymentDate(todayKey);
    setSelectedMethod("efectivo");
    setReference("");
    setPartialPayment(false);
    setDrawerError("");
    setDrawerOpen(true);
  }

  function closePaymentDrawer() {
    setDrawerOpen(false);
    setDrawerError("");
  }

  function openReceipt(
    invoice: PaymentInvoice,
    payment: PaymentInvoice["payments"][number],
  ) {
    setReceiptData({
      invoice,
      payment,
      emissionDate: new Intl.DateTimeFormat("es-PE", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Lima",
      }).format(new Date()),
    });
    setIsReceiptOpen(true);
  }

  function closeReceipt() {
    setIsReceiptOpen(false);
  }

  function selectStudent(playerId: string) {
    const student = payments.find((payment) => payment.playerId === playerId);
    setSelectedStudent(student ?? null);
    setSelectedFees([]);
    setAmount("0.00");
    setPartialPayment(false);
  }

  function toggleFee(feeId: FeeId) {
    const nextFees = selectedFees.includes(feeId)
      ? []
      : [feeId];
    setSelectedFees(nextFees);
    const nextTotal = payments
      .filter((invoice) => nextFees.includes(invoice.id))
      .reduce((total, invoice) => total + invoice.balance, 0);
    setAmount(nextTotal.toFixed(2));
    setPartialPayment(false);
  }

  function togglePartialMode() {
    if (partialPayment) {
      setAmount(selectedFeeTotal.toFixed(2));
      setPartialPayment(false);
      return;
    }
    setAmount((current) =>
      Number(current) > 0
        ? Math.min(Number(current), selectedFeeTotal / 2).toFixed(2)
        : Math.min(50, selectedFeeTotal).toFixed(2),
    );
    setPartialPayment(true);
  }

  function confirmPayment() {
    if (!selectedStudent) {
      setDrawerError("Selecciona al alumno al que corresponde el pago.");
      return;
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setDrawerError("Ingresa un monto mayor a cero.");
      return;
    }
    if (selectedFees.length !== 1) {
      setDrawerError("Selecciona una cuota pendiente.");
      return;
    }
    if (numericAmount > selectedFeeTotal) {
      setDrawerError("El monto no puede superar el saldo de la cuota seleccionada.");
      return;
    }

    setDrawerError("");
    startTransition(async () => {
      try {
        await registerPayment({
          invoiceId: selectedFees[0],
          amount: numericAmount,
          paidAt: paymentDate,
          method: selectedMethod,
          reference,
        });
        closePaymentDrawer();
        router.refresh();
        toast.success("Pago registrado correctamente");
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "No se pudo registrar el pago. Inténtalo nuevamente.";
        setDrawerError(message);
        toast.error(message);
      }
    });
  }

  function openRenewalPreview() {
    setRenewalPreview(null);
    setRenewalDialogOpen(true);
    startRenewalPreview(async () => {
      try {
        setRenewalPreview(await previewNextMonthlyInvoices());
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "No se pudo calcular la renovación.";
        setRenewalDialogOpen(false);
        toast.error(message);
      }
    });
  }

  function confirmRenewal() {
    if (!renewalPreview || renewalPreview.eligibleCount === 0) return;

    startRenewal(async () => {
      try {
        const result = await renewNextMonthlyInvoices();
        setRenewalDialogOpen(false);
        router.refresh();
        toast.success(
          result.createdCount === 1
            ? "Se generó 1 siguiente mensualidad."
            : `Se generaron ${result.createdCount} siguientes mensualidades.`,
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "No se pudo generar la renovación.";
        toast.error(message);
      }
    });
  }

  function renderAction(payment: PaymentInvoice) {
    if (payment.status === "Pagado") {
      const latestPayment = payment.payments[0];
      return (
        <button
          type="button"
          onClick={() => {
            if (!latestPayment) return;
            openReceipt(payment, latestPayment);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-highest font-label text-label-sm"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">receipt_long</span>
          Ver comprobante
        </button>
      );
    }
    if (!payment.playerActive) {
      return (
        <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Jugador inactivo
        </span>
      );
    }
    return (
      <button type="button" onClick={() => openPaymentDrawer(payment)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 font-label text-label-sm">
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">payments</span>
        Registrar pago
      </button>
    );
  }

  const students = [
    ...new Map(
      payments
        .filter(
          (payment) =>
            payment.playerActive &&
            payment.balance > 0 &&
            payment.status !== "Pagado",
        )
        .map((payment) => [payment.playerId, payment]),
    ).values(),
  ];
  const selectedFeeTotal = payments
    .filter((payment) => selectedFees.includes(payment.id))
    .reduce((total, payment) => total + payment.balance, 0);
  const studentFees = selectedStudent
    ? payments.filter(
        (payment) =>
          payment.playerId === selectedStudent.playerId &&
          payment.balance > 0 &&
          payment.status !== "Pagado" &&
          (drawerPaymentId === null || payment.id === drawerPaymentId),
      )
    : [];
  const categoryOptions = [...new Set(payments.map((payment) => payment.category))];
  const conceptOptions = [...new Set(payments.map((payment) => payment.concept))];

  return (
    <>
      <main className="flex-1 p-gutter-md lg:px-gutter-lg lg:py-gutter-md pb-20 lg:pb-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
        <section aria-labelledby="page-title" className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 id="page-title" className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
              Control de Pagos y Mensualidades
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Seguimiento de cuotas, matrículas, uniformes y comprobantes de pago.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <select aria-label="Mes" className="rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-label text-label-lg text-light-on-surface dark:text-dark-on-surface outline-none">
              <option>{monthName}</option>
            </select>
            <button
              type="button"
              onClick={openRenewalPreview}
              disabled={isRenewalPreviewing}
              className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">autorenew</span>
              <span className="font-label text-label-lg whitespace-nowrap">
                {isRenewalPreviewing ? "Calculando..." : "Renovar siguientes mensualidades"}
              </span>
            </button>
            <button type="button" onClick={() => openPaymentDrawer()} className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary shrink-0">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">add</span>
              <span className="font-label text-label-lg whitespace-nowrap">Registrar Pago</span>
            </button>
          </div>
        </section>

        <section aria-label="Indicadores de pagos" className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
          {[
            { title: "Recaudado del mes", value: amountLabel(stats.monthlyCollected), detail: "Pagos recibidos este mes", icon: "account_balance_wallet", valueClass: "text-light-success dark:text-dark-success" },
            { title: "Pendiente por cobrar", value: amountLabel(stats.pendingAmount), detail: `${stats.pendingInvoices} cuotas con saldo`, icon: "schedule", valueClass: "text-light-warning dark:text-dark-warning" },
            { title: "Por vencer (7 días)", value: String(stats.dueSoonInvoices), detail: "Cuotas próximas a vencer", icon: "event", valueClass: "text-light-primary dark:text-dark-primary" },
            { title: "Cuotas vencidas", value: amountLabel(stats.overdueAmount), detail: `${stats.overdueInvoices} cuotas vencidas`, icon: "warning", valueClass: "text-light-error dark:text-dark-error" },
          ].map((kpi) => (
            <article key={kpi.title} className="h-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-xs">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h2 className={`font-label text-label-md truncate ${kpi.title === "Cuotas vencidas" ? "text-light-error dark:text-dark-error" : "text-light-on-surface-variant dark:text-dark-on-surface-variant"}`}>{kpi.title}</h2>
                <span className={`material-symbols-outlined text-title-md shrink-0 ${kpi.valueClass}`} aria-hidden="true">{kpi.icon}</span>
              </header>
              <div className="flex flex-col gap-0.5 min-w-0">
                <p className={`font-headline text-headline-lg tabular-nums ${kpi.valueClass}`}>{kpi.value}</p>
                <span className="font-label text-label-sm tabular-nums truncate text-light-on-surface-variant dark:text-dark-on-surface-variant">{kpi.detail}</span>
              </div>
            </article>
          ))}
        </section>

        <section aria-label="Filtros de pagos" className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-gutter-sm items-end">
          <label className="lg:col-span-5 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Buscar alumno, DNI o apoderado</span>
            <div className="relative flex items-center">
              <span className="material-symbols-outlined text-title-md text-light-outline dark:text-dark-outline absolute left-3 pointer-events-none" aria-hidden="true">search</span>
              <input type="search" value={query} onChange={(event) => {
                setQuery(event.target.value);
                setCurrentPage(1);
              }} placeholder="Ej. Mateo Quispe, 78451230 o Rosa..." className="w-full pl-9 pr-3 py-2 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary outline-none" />
            </div>
          </label>
          <label className="lg:col-span-2 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Categoría</span>
            <select value={categoryFilter} onChange={(event) => {
              setCategoryFilter(event.target.value);
              setCurrentPage(1);
            }} className={inputClasses}>
              <option>Todas</option>{categoryOptions.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label className="lg:col-span-3 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Concepto</span>
            <select value={conceptFilter} onChange={(event) => {
              setConceptFilter(event.target.value);
              setCurrentPage(1);
            }} className={inputClasses}>
              <option>Todos</option>{conceptOptions.map((concept) => <option key={concept}>{concept}</option>)}
            </select>
          </label>
          <label className="lg:col-span-2 flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Estado</span>
            <select value={statusFilter} onChange={(event) => {
              setStatusFilter(event.target.value);
              setCurrentPage(1);
            }} className={inputClasses}>
              <option>Todos</option><option>Pagado</option><option>Parcial</option><option>Pendiente</option><option>Vencido</option>
            </select>
          </label>
        </section>

        <section aria-label="Tabla de pagos" className="hidden md:block">
          <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high">
                  {["Alumno y Categoría", "Concepto y Periodo", "Vencimiento", "Monto / Saldo", "Estado", "Método / Op.", "Acciones"].map((heading) => <th key={heading} scope="col" className="py-2.5 px-3"><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider">{heading}</span></th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
                {paginatedPayments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high transition-colors duration-state-change">
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-gutter-sm">
                        <span className="w-9 h-9 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-primary-container/30 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary flex items-center justify-center font-label text-label-md shrink-0">{initials(payment.student)}</span>
                        <div className="flex flex-col"><span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{payment.student}</span><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{payment.category} · {payment.group} · DNI {payment.dni}</span></div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><div className="flex flex-col"><span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{payment.concept}</span><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{payment.period}</span></div></td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><span className="font-body text-body-md tabular-nums text-light-on-surface dark:text-dark-on-surface">{payment.dueDate}</span></td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><div className="flex flex-col"><span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">{amountLabel(payment.amount)}</span>{payment.balance > 0 && <span className="font-label text-label-sm tabular-nums text-light-warning dark:text-dark-warning">Saldo: {amountLabel(payment.balance)}</span>}</div></td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><StatusBadge status={payment.status} /></td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{payment.payments[0] ? paymentMethodLabel(payment.payments[0].method, payment.payments[0].referenceCode) : "—"}</span></td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">{renderAction(payment)}</td>
                  </tr>
                ))}
                {filteredPayments.length === 0 && <tr><td colSpan={7} className="py-8 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">No se encontraron registros con los filtros aplicados.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-label="Lista móvil de pagos" className="md:hidden flex flex-col gap-gutter-md">
          {filteredPayments.length === 0 ? (
            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-6 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">No se encontraron registros con los filtros aplicados.</div>
          ) : (
            paginatedPayments.map((payment) => (
              <article key={payment.id} className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <header className="flex items-start justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <span className="w-9 h-9 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-primary-container/30 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary flex items-center justify-center font-label text-label-md shrink-0">{initials(payment.student)}</span>
                    <div className="flex flex-col min-w-0"><span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">{payment.student}</span><span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{payment.category} · {payment.group} · DNI {payment.dni}</span></div>
                  </div>
                  <StatusBadge status={payment.status} />
                </header>
                <div className="grid grid-cols-2 gap-gutter-sm border-y border-light-outline-variant dark:border-dark-outline-variant py-gutter-sm">
                  <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Concepto / Periodo</span><span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{payment.concept}</span><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{payment.period}</span></div>
                  <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Vencimiento / Monto</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{payment.dueDate}</span><span className="block font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface">{amountLabel(payment.amount)}</span>{payment.balance > 0 && <span className="block font-label text-label-sm tabular-nums text-light-warning dark:text-dark-warning">Saldo: {amountLabel(payment.balance)}</span>}</div>
                  <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Apoderado</span><span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{payment.guardian}</span></div>
                  <div><span className="block font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Método / Operación</span><span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{payment.payments[0] ? paymentMethodLabel(payment.payments[0].method, payment.payments[0].referenceCode) : "—"}</span></div>
                </div>
                <div className="flex justify-end">{renderAction(payment)}</div>
              </article>
            ))
          )}
        </section>

        <section
          aria-label="Paginación de pagos"
          className="flex flex-col gap-gutter-sm sm:flex-row sm:items-center sm:justify-between rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm"
        >
          <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Mostrando {visibleStart}–{visibleEnd} de {filteredPayments.length} registros
          </p>
          <div className="flex flex-wrap items-center gap-gutter-xs">
            <button
              type="button"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={safeCurrentPage === 1}
              className="inline-flex items-center justify-center px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Anterior
            </button>
            <nav
              aria-label="Páginas"
              className="flex max-w-full items-center gap-gutter-xs overflow-x-auto"
            >
              {paginationItems(safeCurrentPage, pageCount).map((item) =>
                typeof item === "string" ? (
                  <span
                    key={item}
                    aria-hidden="true"
                    className="px-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    aria-current={item === safeCurrentPage ? "page" : undefined}
                    className={`w-9 h-9 rounded font-label text-label-sm transition-colors ${
                      item === safeCurrentPage
                        ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                        : "border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
                    }`}
                  >
                    {item}
                  </button>
                ),
              )}
            </nav>
            <button
              type="button"
              onClick={() =>
                setCurrentPage((page) => Math.min(pageCount, page + 1))
              }
              disabled={safeCurrentPage === pageCount}
              className="inline-flex items-center justify-center px-3 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Siguiente
            </button>
          </div>
        </section>
      </main>

      {drawerOpen && (
        <>
          <button type="button" aria-label="Cerrar panel de pago" onClick={closePaymentDrawer} className="fixed inset-0 z-40 bg-light-on-surface/40 dark:bg-dark-surface-container-lowest/70" />
          <aside role="dialog" aria-modal="true" aria-labelledby="payment-drawer-title" className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col justify-between overflow-y-auto border-l border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low shadow-2xl">
            <div className="p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary" aria-hidden="true">payments</span>
                  <h2 id="payment-drawer-title" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Registrar Pago</h2>
                </div>
                <button type="button" onClick={closePaymentDrawer} aria-label="Cerrar panel de registro de pago" className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high">
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
                </button>
              </header>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Alumno</span>
                <select value={selectedStudent?.playerId ?? ""} onChange={(event) => selectStudent(event.target.value)} disabled={drawerPaymentId !== null} className={inputClasses}>
                  <option value="">Selecciona un alumno</option>
                  {students.map((student) => <option key={student.playerId} value={student.playerId}>{student.student} · {student.category}</option>)}
                </select>
              </label>

              {selectedStudent && (
                <div className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-3 flex items-center gap-gutter-sm">
                  <span className="w-10 h-10 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-primary-container/30 dark:bg-dark-primary-container/30 text-light-primary dark:text-dark-primary flex items-center justify-center font-label text-label-md shrink-0">{initials(selectedStudent.student)}</span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">{selectedStudent.student}</span>
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{selectedStudent.category} · Apoderado: {selectedStudent.guardian}</span>
                  </div>
                </div>
              )}

              <fieldset className="flex flex-col gap-gutter-xs">
                <legend className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">Cuota pendiente por pagar</legend>
                {studentFees.map((fee) => {
                  const checked = selectedFees.includes(fee.id);
                  const overdue = fee.dueDateKey < todayKey;
                  return (
                    <label key={fee.id} className="flex items-center justify-between gap-gutter-sm p-2.5 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant cursor-pointer">
                      <span className="flex items-center gap-gutter-sm min-w-0">
                        <input type="checkbox" checked={checked} onChange={() => toggleFee(fee.id)} className="w-4 h-4 rounded border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary" />
                        <span className="flex flex-col min-w-0">
                          <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">{fee.concept} · {fee.period}</span>
                          <span className={`font-label text-label-sm ${overdue ? "text-light-error dark:text-dark-error" : "text-light-warning dark:text-dark-warning"}`}>{overdue ? "Venció el" : "Vence el"} {fee.dueDate}</span>
                        </span>
                      </span>
                      <span className="font-mono text-mono-md tabular-nums text-light-on-surface dark:text-dark-on-surface shrink-0">{amountLabel(fee.balance)}</span>
                    </label>
                  );
                })}
                {selectedStudent && studentFees.length === 0 && <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Este alumno no tiene cuotas pendientes.</p>}
              </fieldset>

              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <label htmlFor="drawer-amount" className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">Monto a pagar (S/)</label>
                  <button type="button" onClick={togglePartialMode} className="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline whitespace-nowrap">{partialPayment ? "Monto completo" : "Abono parcial"}</button>
                </div>
                <input id="drawer-amount" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className={`${inputClasses} font-mono tabular-nums`} />
                {selectedFees.length > 0 && <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Saldo de la cuota: {amountLabel(selectedFeeTotal)}</span>}
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Fecha de pago</span>
                <input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} className={inputClasses} />
              </label>

              <fieldset className="flex flex-col gap-gutter-xs">
                <legend className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-gutter-xs">Método de pago</legend>
                <div className="grid grid-cols-2 gap-gutter-xs">
                  {paymentMethods.map((method) => {
                    const selected = selectedMethod === method.name;
                    return (
                      <button key={method.name} type="button" aria-pressed={selected} onClick={() => setSelectedMethod(method.name)} className={`inline-flex items-center justify-center gap-gutter-xs px-2.5 py-2 rounded border font-label text-label-md transition-colors ${selected ? "bg-light-primary-container/20 dark:bg-dark-primary-container/25 text-light-primary dark:text-dark-primary border-light-primary dark:border-dark-primary" : "bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"}`}>
                      <span className="material-symbols-outlined text-title-md" aria-hidden="true">{method.icon}</span>{method.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Código de operación / Referencia</span>
                <input type="text" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="Ej. #849201" className={inputClasses} />
              </label>
              {drawerError && <p role="alert" className="font-label text-label-md text-light-error dark:text-dark-error">{drawerError}</p>}
              <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">El pago se guardará en el historial de la cuota seleccionada.</p>
            </div>

            <footer className="p-gutter-md lg:px-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container-high flex flex-col sm:flex-row gap-gutter-sm">
              <button type="button" onClick={closePaymentDrawer} disabled={isSubmitting} className="sm:w-1/3 inline-flex items-center justify-center px-gutter-md py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-highest transition-colors disabled:opacity-50">
                <span className="font-label text-label-lg">Cancelar</span>
              </button>
              <button type="button" onClick={confirmPayment} disabled={isSubmitting} className="sm:w-2/3 inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 active:scale-[0.99] transition-colors disabled:opacity-50">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">receipt_long</span>
                <span className="font-label text-label-lg">{isSubmitting ? "Guardando pago..." : "Confirmar Pago y Generar Recibo"}</span>
              </button>
            </footer>
          </aside>
        </>
      )}

      {isReceiptOpen && receiptData && (
        <PaymentReceiptModal
          invoice={receiptData.invoice}
          payment={receiptData.payment}
          emissionDate={receiptData.emissionDate}
          onClose={closeReceipt}
        />
      )}

      {renewalDialogOpen && (
        <>
          <button
            type="button"
            aria-label="Cerrar vista previa de renovación"
            onClick={() => {
              if (!isRenewing) setRenewalDialogOpen(false);
            }}
            className="fixed inset-0 z-40 bg-light-on-surface/40 dark:bg-dark-surface-container-lowest/70"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="renewal-dialog-title"
            className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md lg:p-gutter-lg shadow-2xl flex flex-col gap-gutter-md"
          >
            <header className="flex items-start justify-between gap-gutter-sm">
              <div className="flex flex-col gap-gutter-xs">
                <h2 id="renewal-dialog-title" className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                  Vista previa de renovación
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Se generará el siguiente ciclo de cada alumno elegible.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar vista previa"
                onClick={() => {
                  if (!isRenewing) setRenewalDialogOpen(false);
                }}
                disabled={isRenewing}
                className="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">close</span>
              </button>
            </header>

            {!renewalPreview ? (
              <div className="rounded bg-light-surface-container dark:bg-dark-surface-container-high p-gutter-md flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-title-lg animate-spin text-light-primary dark:text-dark-primary" aria-hidden="true">progress_activity</span>
                <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Calculando alumnos elegibles...</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-gutter-sm">
                <article className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Alumnos elegibles</span>
                  <p className="font-headline text-headline-lg text-light-primary dark:text-dark-primary tabular-nums">{renewalPreview.eligibleCount}</p>
                </article>
                <article className="rounded bg-light-surface-container dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Total estimado</span>
                  <p className="font-headline text-headline-lg text-light-success dark:text-dark-success tabular-nums">{amountLabel(renewalPreview.estimatedTotal)}</p>
                </article>
              </div>
            )}

            {renewalPreview?.eligibleCount === 0 && (
              <p className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No hay alumnos con una mensualidad pagada cuyo siguiente ciclo aún no exista.
              </p>
            )}

            <footer className="flex flex-col sm:flex-row justify-end gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
              <button
                type="button"
                onClick={() => setRenewalDialogOpen(false)}
                disabled={isRenewing}
                className="inline-flex items-center justify-center px-gutter-md py-2.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high disabled:opacity-50"
              >
                <span className="font-label text-label-lg">Cancelar</span>
              </button>
              <button
                type="button"
                onClick={confirmRenewal}
                disabled={isRenewing || !renewalPreview || renewalPreview.eligibleCount === 0}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-2.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">autorenew</span>
                <span className="font-label text-label-lg">{isRenewing ? "Generando..." : "Confirmar generación"}</span>
              </button>
            </footer>
          </section>
        </>
      )}
    </>
  );
}
