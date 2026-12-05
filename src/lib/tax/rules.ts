import type { AssetClass, BucketCode, Modality, TaxRule } from "./types";

/** Isenção de swing trade de ações à vista: R$ 20.000,00 por mês de vendas. */
export const EXEMPTION_SWING_ACOES_CENTS = 2_000_000;

/** DARF mínimo de R$ 10,00 — valores menores acumulam para o mês seguinte. */
export const MIN_DARF_CENTS = 1_000;

/** Código do DARF de day trade / ganhos de capital de renda variável. */
export const DARF_CODE = "6015";

/**
 * Regras padrão por bucket.
 * Ficam no banco por ano (ver `loadRulesForYear`) para permitir atualização
 * sem recompilar o app.
 */
export function defaultRules(): Record<BucketCode, TaxRule> {
  return {
    DAY_TRADE: {
      code: "DAY_TRADE",
      label: "Day trade (ações, opções, futuros)",
      rate: 0.2,
      irrfRate: 0.01,
      irrfMode: "GAIN",
      exemptionCents: null,
      compensation: "SAME_BUCKET",
    },
    DAY_TRADE_FII: {
      code: "DAY_TRADE_FII",
      label: "Day trade de FII",
      rate: 0.2,
      irrfRate: 0.01,
      irrfMode: "GAIN",
      exemptionCents: null,
      compensation: "SAME_BUCKET",
    },
    SWING_ACOES: {
      code: "SWING_ACOES",
      label: "Swing trade de ações à vista",
      rate: 0.15,
      irrfRate: 0.00005,
      irrfMode: "SALES",
      exemptionCents: EXEMPTION_SWING_ACOES_CENTS,
      compensation: "SAME_BUCKET",
    },
    SWING_FII: {
      code: "SWING_FII",
      label: "Swing trade de FII",
      rate: 0.2,
      irrfRate: 0.00005,
      irrfMode: "SALES",
      exemptionCents: null,
      compensation: "SAME_BUCKET",
    },
    SWING_ETF: {
      code: "SWING_ETF",
      label: "Swing trade de ETF",
      rate: 0.15,
      irrfRate: 0.00005,
      irrfMode: "SALES",
      exemptionCents: null,
      compensation: "SAME_BUCKET",
    },
    SWING_DERIV: {
      code: "SWING_DERIV",
      label: "Swing trade de opções e futuros",
      rate: 0.15,
      irrfRate: 0.00005,
      irrfMode: "SALES",
      exemptionCents: null,
      compensation: "SAME_BUCKET",
    },
  };
}

/** Deriva o bucket tributário a partir da modalidade e da classe do ativo. */
export function resolveBucket(modality: Modality, assetClass: AssetClass): BucketCode {
  if (modality === "DAY_TRADE") {
    // Day trade de FII usa bucket próprio para respeitar a compensação por espécie.
    return assetClass === "FII" ? "DAY_TRADE_FII" : "DAY_TRADE";
  }
  switch (assetClass) {
    case "ACAO":
      return "SWING_ACOES";
    case "FII":
      return "SWING_FII";
    case "ETF":
      return "SWING_ETF";
    case "OPCAO":
    case "FUTURO":
      return "SWING_DERIV";
    default:
      return "SWING_ACOES";
  }
}

/**
 * Carrega as regras de um ano.
 * Por enquanto as regras são fixas (as mesmas vigentes); o parâmetro de ano existe
 * para permitir alíquotas diferentes por exercício sem mudar a API.
 */
export function loadRulesForYear(_year: number): Record<BucketCode, TaxRule> {
  return defaultRules();
}
