"use client";

import { useEffect } from "react";

type ReceiptPayment = {
  id: string;
  amount: number;
  date: string;
  method: string;
  referenceCode: string | null;
};

type PaymentReceiptModalProps = {
  invoice: {
    id: string;
    student: string;
    dni: string;
    category: string;
    concept: string;
    period: string;
    dueDate: string;
  };
  payment: ReceiptPayment;
  emissionDate: string;
  onClose: () => void;
};

const methodLabels: Record<string, string> = {
  efectivo: "Efectivo",
  yape_plin: "Yape / Plin",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
};

function amountLabel(amount: number) {
  return `S/ ${amount.toFixed(2)}`;
}

export default function PaymentReceiptModal({
  invoice,
  payment,
  emissionDate,
  onClose,
}: PaymentReceiptModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const operationReference =
    payment.referenceCode?.replace(/^#/, "") || payment.id;

  return (
    <div
      className="receipt-modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/70 dark:bg-black/70 p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-modal-title"
        className="receipt-modal-panel flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col gap-gutter-md overflow-y-auto rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md shadow-xl"
      >
        <header className="receipt-modal-actions flex items-center justify-between gap-gutter-sm">
          <h2
            id="receipt-modal-title"
            className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface"
          >
            Comprobante de pago
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar comprobante"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        <article
          className="receipt-print mx-auto w-full max-w-[300px] bg-white px-5 py-6 text-[#14171A] shadow-md"
          aria-label="Vista previa del comprobante"
        >
          <div className="text-center">
            <p className="font-mono text-[15px] font-bold uppercase tracking-wide">
              CANTERAS - URUBAMBA
            </p>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest">
              Comprobante de Pago
            </p>
          </div>

          <div className="my-4 border-t border-dashed border-[#14171A]" />

          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 font-mono text-[11px] leading-4">
            <dt>Emisión:</dt>
            <dd className="text-right">{emissionDate}</dd>
            <dt>Operación:</dt>
            <dd className="text-right break-all">#{operationReference}</dd>
          </dl>

          <div className="my-4 border-t border-dashed border-[#14171A]" />

          <section className="font-mono text-[11px] leading-4">
            <p className="font-bold uppercase">Datos del alumno</p>
            <p className="mt-1">{invoice.student}</p>
            <p>DNI: {invoice.dni}</p>
            <p>Categoría: {invoice.category}</p>
          </section>

          <div className="my-4 border-t border-dashed border-[#14171A]" />

          <section className="font-mono text-[11px] leading-4">
            <p className="font-bold uppercase">Detalle del cobro</p>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1">
              <dt>Concepto:</dt>
              <dd className="text-right">{invoice.concept}</dd>
              <dt>Periodo:</dt>
              <dd className="text-right">{invoice.period}</dd>
              <dt>Vencimiento:</dt>
              <dd className="text-right">{invoice.dueDate}</dd>
              <dt>Método:</dt>
              <dd className="text-right">
                {methodLabels[payment.method] ?? payment.method}
              </dd>
              <dt>Pago:</dt>
              <dd className="text-right">{payment.date}</dd>
            </dl>
            <div className="my-3 border-t border-dashed border-[#14171A]" />
            <div className="flex items-center justify-between text-sm font-bold">
              <span>MONTO ABONADO</span>
              <span>{amountLabel(payment.amount)}</span>
            </div>
          </section>

          <div className="my-4 border-t border-dashed border-[#14171A]" />

          <footer className="text-center font-mono text-[11px] leading-4">
            <p>Gracias por su puntualidad</p>
            <p className="mt-3">Recibido por: ____________________</p>
            <p className="mt-3">Firma / sello: ____________________</p>
          </footer>
        </article>

        <div className="receipt-modal-actions flex flex-col-reverse gap-gutter-sm sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-gutter-md py-2.5 font-label text-label-lg text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary dark:bg-dark-primary px-gutter-md py-2.5 font-label text-label-lg text-light-on-primary dark:text-dark-on-primary hover:bg-[#A81622] dark:hover:opacity-90"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              print
            </span>
            Imprimir ticket
          </button>
        </div>
      </section>
    </div>
  );
}
