"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useOperations } from "@/hooks/use-data";
import { formatCents } from "@/lib/format/money";

const MONTH_ABBR = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function cellStyle(cents: number | undefined): React.CSSProperties {
  if (cents === undefined) return { background: "transparent", color: "transparent" };
  if (cents === 0) return { background: "var(--surface-3)", color: "var(--ink-muted)" };
  const strong = Math.abs(cents) >= 10_000;
  return cents > 0
    ? {
        background: `color-mix(in srgb, var(--profit) ${strong ? 45 : 22}%, transparent)`,
        color: "var(--ink)",
      }
    : {
        background: `color-mix(in srgb, var(--loss) ${strong ? 45 : 22}%, transparent)`,
        color: "var(--ink)",
      };
}

export default function CalendarioPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const { operations } = useOperations(year);

  const byDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const op of operations ?? []) {
      map.set(op.tradeDate, (map.get(op.tradeDate) ?? 0) + op.grossResultCents - op.feesCents);
    }
    return map;
  }, [operations]);

  const monthTotals = useMemo(() => {
    const totals = new Map<number, number>();
    for (const [date, cents] of byDate) {
      const m = Number.parseInt(date.slice(5, 7), 10);
      totals.set(m, (totals.get(m) ?? 0) + cents);
    }
    return totals;
  }, [byDate]);

  const yearTotal = [...monthTotals.values()].reduce((s, v) => s + v, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Calendário</h1>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Grade 12 meses × dias 1–31, como na planilha. Clique no dia para lançar.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Ano"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border px-2 py-1.5 text-sm"
            style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            {Array.from({ length: 5 }, (_, i) => currentYear - 3 + i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Ano: <strong className="num !text-left">{formatCents(yearTotal)}</strong>
          </span>
        </div>
      </div>

      <div className="card overflow-x-auto p-3">
        <table className="border-separate" style={{ borderSpacing: 2, fontSize: 10 }}>
          <thead>
            <tr>
              <th
                className="sticky left-0 z-10 px-2 py-1 text-left text-[10px] uppercase"
                style={{ background: "var(--surface-2)", color: "var(--ink-muted)" }}
              >
                Mês
              </th>
              {Array.from({ length: 31 }, (_, i) => (
                <th
                  key={i}
                  className="px-0.5 py-1 text-center text-[10px]"
                  style={{ color: "var(--ink-muted)", minWidth: 26 }}
                >
                  {i + 1}
                </th>
              ))}
              <th className="px-2 py-1 text-right text-[10px] uppercase" style={{ color: "var(--ink-muted)" }}>
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {MONTH_ABBR.map((abbr, idx) => {
              const month = idx + 1;
              const total = monthTotals.get(month);
              return (
                <tr key={abbr}>
                  <td
                    className="sticky left-0 z-10 px-2 py-1 text-left font-bold"
                    style={{
                      background: "var(--surface-2)",
                      color: total !== undefined ? "var(--ink)" : "var(--ink-muted)",
                      fontSize: 11,
                    }}
                  >
                    {abbr}
                  </td>
                  {Array.from({ length: 31 }, (_, i) => {
                    const day = i + 1;
                    if (day > daysInMonth(year, month)) {
                      return <td key={day} style={{ width: 26, height: 22 }} />;
                    }
                    const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                    const cents = byDate.get(iso);
                    return (
                      <td
                        key={day}
                        title={
                          cents !== undefined
                            ? `${day}/${String(month).padStart(2, "0")}: R$ ${formatCents(cents)}`
                            : `${day}/${String(month).padStart(2, "0")} — clique para lançar`
                        }
                        style={{
                          width: 26,
                          height: 22,
                          borderRadius: 3,
                          cursor: "pointer",
                          textAlign: "right",
                          paddingRight: 3,
                          ...cellStyle(cents),
                        }}
                        onClick={() => {
                          window.location.href = `/operacoes?date=${iso}`;
                        }}
                      >
                        {cents !== undefined ? formatCents(cents) : ""}
                      </td>
                    );
                  })}
                  <td
                    className="px-2 text-right"
                    style={{ fontSize: 11, color: total === undefined ? "var(--ink-muted)" : "var(--ink)" }}
                  >
                    {total !== undefined ? formatCents(total) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[11px]" style={{ color: "var(--ink-muted)" }}>
        <span className="flex items-center gap-1.5">
          <span style={{ width: 12, height: 12, borderRadius: 3, background: "color-mix(in srgb, var(--profit) 45%, transparent)" }} />
          ganho
        </span>
        <span className="flex items-center gap-1.5">
          <span style={{ width: 12, height: 12, borderRadius: 3, background: "color-mix(in srgb, var(--loss) 45%, transparent)" }} />
          prejuízo
        </span>
        <span className="flex items-center gap-1.5">
          <span style={{ width: 12, height: 12, borderRadius: 3, background: "var(--surface-3)" }} />
          sem resultado
        </span>
        <span>· células vazias = dia sem lançamento</span>
      </div>

      <div className="flex gap-2">
        <Link className="btn btn-primary" href="/operacoes?novo=1">
          Novo lançamento
        </Link>
        <Link className="btn" href="/apuracao">
          Ver apuração e DARF
        </Link>
      </div>
    </div>
  );
}
