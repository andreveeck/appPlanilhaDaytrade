"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Receipt } from "lucide-react";
import { Money } from "@/components/app/money";
import { useAppData } from "@/components/providers/app-data";
import { useApuracao } from "@/hooks/use-data";
import {
  deleteDarfPayment,
  listDarfPayments,
  upsertDarfPayment,
  type DarfPaymentRow,
} from "@/lib/db/repositories";
import { formatBRL } from "@/lib/format/money";
import { DARF_CODE } from "@/lib/tax/rules";
import type { MonthAssessment } from "@/lib/tax/types";

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function BucketCard({ bucket }: { bucket: MonthAssessment["buckets"][number] }) {
  const [open, setOpen] = useState(false);
  const b = bucket;

  if (b.operationsCount === 0 && b.taxDueCents === 0 && b.lossCarryOutCents === 0) return null;

  return (
    <div className="card p-4">
      <button
        className="flex w-full items-center justify-between text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <div>
          <div className="text-sm font-bold">{b.bucket.label}</div>
          <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {b.operationsCount} operação{b.operationsCount === 1 ? "" : "s"} · alíquota{" "}
            {(b.bucket.rate * 100).toLocaleString("pt-BR")}% · isenção{" "}
            {b.bucket.exemptionCents !== null ? formatBRL(b.bucket.exemptionCents) : "não"}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-sm font-bold">
              <Money cents={b.taxDueCents} />
            </div>
            <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              imposto do mês
            </div>
          </div>
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </div>
      </button>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Ganhos" value={b.gainsCents} colored />
        <Stat label="Perdas" value={-b.lossesCents} colored />
        <Stat label="Resultado" value={b.netCents} colored />
        <Stat label="Prejuízo acumulado" value={-b.lossCarryOutCents} colored />
        <Stat label="Base tributável" value={b.baseCents} />
        <Stat label="Imposto bruto" value={b.grossTaxCents} />
        <Stat label="IRRF deduzido" value={-b.irrfDeductedCents} />
        <Stat label="Imposto devido" value={b.taxDueCents} />
      </div>

      {b.exemptionApplied && (
        <div
          className="mt-3 rounded-lg px-3 py-2 text-xs"
          style={{ background: "color-mix(in srgb, var(--profit) 15%, transparent)", color: "var(--profit)" }}
        >
          Isenção aplicada: vendas do mês de {formatBRL(b.salesCents)} ≤ {formatBRL(b.bucket.exemptionCents ?? 0)}.
        </div>
      )}

      {open && (
        <pre
          className="mt-3 overflow-x-auto rounded-lg p-3 text-[11px] leading-relaxed"
          style={{ background: "var(--surface-3)", color: "var(--ink-muted)", fontFamily: "var(--font-mono)" }}
        >
          {b.memory.join("\n")}
        </pre>
      )}
    </div>
  );
}

function Stat({ label, value, colored }: { label: string; value: number; colored?: boolean }) {
  return (
    <div className="rounded-lg px-2 py-1.5" style={{ background: "var(--surface-3)" }}>
      <div className="text-[10px] uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
        {label}
      </div>
      <Money cents={value} colored={colored} />
    </div>
  );
}

export default function ApuracaoPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [payments, setPayments] = useState<DarfPaymentRow[]>([]);
  const [busy, setBusy] = useState(false);
  const { refresh } = useAppData();

  const { result, hasData } = useApuracao(year);
  const monthAssessment = result?.months.find((m) => m.month === month) ?? null;
  const payment = payments.find((p) => p.monthKey === `${year}-${String(month).padStart(2, "0")}`) ?? null;

  useEffect(() => {
    listDarfPayments()
      .then(setPayments)
      .catch(() => setPayments([]));
  }, [year, month]);

  const status = useMemo(() => {
    if (!payment) return { label: "pendente", color: "var(--warn)" };
    const due = monthAssessment?.dueDate ?? "";
    if (due && payment.paidAt && payment.paidAt > due) {
      return { label: "pago em atraso", color: "var(--loss)" };
    }
    return { label: "pago", color: "var(--profit)" };
  }, [payment, monthAssessment]);

  async function markAsPaid() {
    if (!monthAssessment) return;
    setBusy(true);
    try {
      await upsertDarfPayment({
        monthKey: monthAssessment.key,
        amountCents: monthAssessment.darfCents,
        paidAt: todayIso(),
      });
      const rows = await listDarfPayments();
      setPayments(rows);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function unmark() {
    if (!monthAssessment) return;
    setBusy(true);
    try {
      await deleteDarfPayment(monthAssessment.key);
      const rows = await listDarfPayments();
      setPayments(rows);
      refresh();
    } finally {
      setBusy(false);
    }
  }

  const dueDate = monthAssessment
    ? `${monthAssessment.dueDate.slice(8)}/${monthAssessment.dueDate.slice(5, 7)}/${monthAssessment.dueDate.slice(0, 4)}`
    : "—";

  const overdue =
    !payment && monthAssessment && monthAssessment.darfCents > 0 && monthAssessment.dueDate < todayIso();

  const amountMismatch =
    payment && monthAssessment && payment.amountCents !== monthAssessment.darfCents;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Apuração</h1>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Recalculada sempre que os lançamentos mudam — o histórico é auditável pela memória de
            cálculo.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            aria-label="Ano"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border px-2 py-1.5 text-sm"
            style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            {Array.from({ length: 5 }, (_, i) => now.getFullYear() - 3 + i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            aria-label="Mês"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-lg border px-2 py-1.5 text-sm"
            style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Receipt size={22} style={{ color: "var(--brand)" }} />
            <div>
              <div className="text-sm font-bold">
                DARF {DARF_CODE} — {MONTH_NAMES[month - 1]}/{year}
              </div>
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                vencimento {dueDate} (último dia útil do mês seguinte)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-2xl font-bold">
                <Money cents={monthAssessment?.darfCents ?? 0} />
              </div>
              <div className="flex items-center justify-end gap-1.5 text-[11px]" style={{ color: status.color }}>
                {status.label === "pago" ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                {status.label}
                {payment?.paidAt ? ` em ${payment.paidAt.split("-").reverse().join("/")}` : ""}
              </div>
            </div>
            {payment ? (
              <button className="btn" onClick={() => void unmark()} disabled={busy}>
                Desmarcar
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={() => void markAsPaid()}
                disabled={busy || !monthAssessment || monthAssessment.darfCents === 0}
              >
                Marcar como pago
              </button>
            )}
          </div>
        </div>

        {overdue && (
          <div
            className="mt-3 rounded-lg px-3 py-2 text-xs"
            style={{ background: "color-mix(in srgb, var(--loss) 15%, transparent)", color: "var(--loss)" }}
          >
            DARF vencido e ainda marcado como pendente. Multa e juros não são calculados aqui —
            confira no e-Financeira.
          </div>
        )}
        {amountMismatch && (
          <div
            className="mt-3 rounded-lg px-3 py-2 text-xs"
            style={{ background: "color-mix(in srgb, var(--warn) 15%, transparent)", color: "var(--warn)" }}
          >
            O valor pago ({formatBRL(payment!.amountCents)}) difere do apurado agora (
            {formatBRL(monthAssessment!.darfCents)}). Revise: o mês pode ter sido editado depois do
            pagamento.
          </div>
        )}

        {monthAssessment && (
          <details className="mt-3">
            <summary className="cursor-pointer text-[11px]" style={{ color: "var(--ink-muted)" }}>
              memória de cálculo do DARF
            </summary>
            <pre
              className="mt-2 overflow-x-auto rounded-lg p-3 text-[11px] leading-relaxed"
              style={{ background: "var(--surface-3)", color: "var(--ink-muted)", fontFamily: "var(--font-mono)" }}
            >
              {monthAssessment.memory.join("\n")}
            </pre>
          </details>
        )}
      </div>

      {!hasData ? (
        <div className="card p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
          Sem lançamentos em {year}. Registre o resultado do dia para ver a apuração.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {(monthAssessment?.buckets ?? []).map((b) => (
            <BucketCard key={b.bucket.code} bucket={b} />
          ))}
          {!monthAssessment && (
            <div className="card p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
              {MONTH_NAMES[month - 1]} sem operações — nada a apurar neste mês.
            </div>
          )}
        </div>
      )}

      <div className="card p-4 text-xs" style={{ color: "var(--ink-muted)" }}>
        <strong>Como funciona:</strong> ganhos − perdas − custos, compensação de prejuízos dentro do
        mesmo grupo (inclusive os de anos anteriores, que não prescrevem), IRRF deduzido do imposto e
        DARF mínimo de R$ 10,00 avaliado no <strong>total do mês</strong> — abaixo disso, o valor
        acumula para o mês seguinte. Um DARF por mês (código {DARF_CODE}).
      </div>
    </div>
  );
}
