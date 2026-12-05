"use client";

import { defaultRules } from "./rules";
import { getSetting, setSetting } from "@/lib/db/repositories";
import type { BucketCode, TaxRule } from "./types";

const keyFor = (year: number) => `tax_rules_${year}`;

/**
 * Regras tributárias por ano, persistidas em `settings`.
 * Defaults do código sobrescritos pelos valores salvos pelo usuário,
 * permitindo atualizar alíquotas sem recompilar (PLANO §5.3).
 */
export async function getTaxRulesForYear(year: number): Promise<Record<BucketCode, TaxRule>> {
  const base = defaultRules();
  try {
    const raw = await getSetting(keyFor(year));
    if (!raw) return base;
    const overrides = JSON.parse(raw) as Partial<Record<BucketCode, Partial<TaxRule>>>;
    const merged = { ...base };
    for (const [code, patch] of Object.entries(overrides)) {
      const current = merged[code as BucketCode];
      if (current && patch) merged[code as BucketCode] = { ...current, ...patch };
    }
    return merged;
  } catch (err) {
    console.error("[tax-settings] regras inválidas, usando padrão", err);
    return base;
  }
}

export async function saveTaxRulesForYear(
  year: number,
  rules: Record<BucketCode, TaxRule>,
): Promise<void> {
  await setSetting(keyFor(year), JSON.stringify(rules));
}
