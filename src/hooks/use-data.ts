"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppData } from "@/components/providers/app-data";
import { listOperations, type OperationRow } from "@/lib/db/repositories";
import { apurar } from "@/lib/tax/engine";
import { openingStateForYear, toTaxOperation } from "@/lib/tax/history";
import { loadRulesForYear } from "@/lib/tax/rules";
import { getTaxRulesForYear } from "@/lib/tax/tax-settings";
import type { AssessmentResult } from "@/lib/tax/types";

export function useYears(preferLast = 2): { year: number; setYear: (y: number) => void } {
  const [year, setYear] = useState(() => new Date().getFullYear() - (preferLast - 1));
  return { year, setYear };
}

export function useOperations(year: number, month?: number): {
  operations: OperationRow[] | null;
} {
  const { status, revision } = useAppData();
  const [operations, setOperations] = useState<OperationRow[] | null>(null);

  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;
    listOperations({ year, month })
      .then((rows) => {
        if (!cancelled) setOperations(rows);
      })
      .catch((err: unknown) => console.error("[useOperations]", err));
    return () => {
      cancelled = true;
    };
  }, [status, revision, year, month]);

  return { operations };
}

export function useApuracao(year: number): {
  result: AssessmentResult | null;
  hasData: boolean;
} {
  const { status, revision } = useAppData();
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [hasData, setHasData] = useState(false);

  useEffect(() => {
    if (status !== "ready") return;
    let cancelled = false;
    (async () => {
      try {
        const [operations, rules, opening] = await Promise.all([
          listOperations({ year }),
          getTaxRulesForYear(year),
          // Prejuízos, IRRF e imposto abaixo do mínimo não prescrevem: vêm do ano anterior.
          openingStateForYear(year),
        ]);
        if (cancelled) return;
        const assessment = apurar({
          operations: operations.map(toTaxOperation),
          rules: rules ?? loadRulesForYear(year),
          startCarry: opening.carry,
          startTaxCarryCents: opening.taxCarryCents,
        });
        setResult(assessment);
        setHasData(operations.length > 0);
      } catch (err) {
        if (!cancelled) console.error("[useApuracao]", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status, revision, year]);

  return { result, hasData };
}

/** Resultado mensal consolidado (para o dashboard e a grade). */
export function useMonthlySummary(year: number): {
  months: Array<{ key: string; month: number; resultCents: number; darfCents: number }>;
  totalResultCents: number;
} {
  const { result } = useApuracao(year);
  const { operations } = useOperations(year);

  return useMemo(() => {
    const resultMap = new Map<number, number>();
    for (const op of operations ?? []) {
      const m = Number.parseInt(op.tradeDate.slice(5, 7), 10);
      const net = op.grossResultCents - op.feesCents;
      resultMap.set(m, (resultMap.get(m) ?? 0) + net);
    }
    const months = (result?.months ?? []).map((m) => ({
      key: m.key,
      month: m.month,
      resultCents: resultMap.get(m.month) ?? 0,
      darfCents: m.darfCents,
    }));
    // Inclui meses com operação mas sem apuração tributável (ex.: isento).
    for (const [m, value] of resultMap) {
      if (!months.some((x) => x.month === m)) {
        months.push({ key: `${year}-${String(m).padStart(2, "0")}`, month: m, resultCents: value, darfCents: 0 });
      }
    }
    months.sort((a, b) => a.month - b.month);
    const total = months.reduce((sum, m) => sum + m.resultCents, 0);
    return { months, totalResultCents: total };
  }, [result, operations, year]);
}
