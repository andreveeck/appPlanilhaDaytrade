"use client";

/**
 * Continuidade entre exercícios.
 *
 * Prejuízos, créditos de IRRF e imposto abaixo do DARF mínimo não prescrevem:
 * o estado inicial de um ano é o estado final dos anos anteriores. Em vez de
 * gravar snapshots (que ficariam inconsistentes ao editar um lançamento antigo),
 * recalculamos os exercícios anteriores a partir das próprias operações.
 */

import { listOperationsBeforeYear, type OperationRow } from "@/lib/db/repositories";
import { apurar } from "./engine";
import { getTaxRulesForYear } from "./tax-settings";
import type { CarryState, TaxOperation } from "./types";

/** Converte a linha do banco no formato do motor tributário. */
export function toTaxOperation(row: OperationRow): TaxOperation {
  return {
    id: row.id,
    tradeDate: row.tradeDate,
    bucketCode: row.bucketCode,
    modality: row.modality,
    assetClass: row.assetClass,
    grossResultCents: row.grossResultCents,
    feesCents: row.feesCents,
    salesCents: row.salesCents,
    irrfWithheldCents: row.irrfWithheldCents,
  };
}

export interface OpeningState {
  /** Prejuízos e créditos de IRRF por grupo, herdados dos anos anteriores. */
  carry: CarryState;
  /** Imposto abaixo do mínimo acumulado até dezembro do ano anterior. */
  taxCarryCents: number;
}

/**
 * Estado acumulado imediatamente antes de `year`.
 * Cada exercício é apurado com as suas próprias regras (alíquotas por ano).
 */
export async function openingStateForYear(year: number): Promise<OpeningState> {
  const rows = await listOperationsBeforeYear(year);
  if (rows.length === 0) return { carry: {}, taxCarryCents: 0 };

  const byYear = new Map<number, OperationRow[]>();
  for (const row of rows) {
    const y = Number.parseInt(row.tradeDate.slice(0, 4), 10);
    const list = byYear.get(y);
    if (list) list.push(row);
    else byYear.set(y, [row]);
  }

  let carry: CarryState = {};
  let taxCarryCents = 0;

  for (const y of [...byYear.keys()].sort((a, b) => a - b)) {
    const rules = await getTaxRulesForYear(y);
    const result = apurar({
      operations: (byYear.get(y) ?? []).map(toTaxOperation),
      rules,
      startCarry: carry,
      startTaxCarryCents: taxCarryCents,
    });
    carry = result.carryOut;
    taxCarryCents = result.taxCarryOutCents;
  }

  return { carry, taxCarryCents };
}
