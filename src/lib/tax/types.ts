/**
 * Tipos do motor tributário.
 * Motor é puro: sem dependência de React, banco ou IO.
 * Valores monetários sempre em CENTAVOS (integer) para evitar erro de ponto flutuante.
 */

export type Modality = "DAY_TRADE" | "SWING";

export type AssetClass = "ACAO" | "FII" | "ETF" | "OPCAO" | "FUTURO" | "OUTRO";

export type BucketCode =
  | "DAY_TRADE"
  | "DAY_TRADE_FII"
  | "SWING_ACOES"
  | "SWING_FII"
  | "SWING_ETF"
  | "SWING_DERIV";

export interface TaxRule {
  code: BucketCode;
  label: string;
  /** Alíquota do IR, fração (0.20 = 20%). */
  rate: number;
  /** IRRF retido na fonte, fração (0.01 = 1%; 0.00005 = 0,005%). */
  irrfRate: number;
  /** Base do cálculo automático do IRRF quando o usuário não informa o valor. */
  irrfMode: "GAIN" | "SALES" | "NONE";
  /** Limite de isenção em centavos sobre o total vendido no mês (null = não isento). */
  exemptionCents: number | null;
  /** Prejuízo só compensa dentro do mesmo bucket. */
  compensation: "SAME_BUCKET" | "NONE";
}

/**
 * Estado acumulado de um bucket entre meses: prejuízos e créditos de IRRF.
 * O imposto abaixo do DARF mínimo NÃO fica aqui: o piso de R$ 10,00 é do mês,
 * então esse acumulado vive no nível da apuração (`startTaxCarryCents`).
 */
export interface BucketCarry {
  lossCents: number;
  irrfCreditCents: number;
}

export type CarryState = Partial<Record<BucketCode, BucketCarry>>;

/** Operação em formato do motor (já normalizada a partir do banco). */
export interface TaxOperation {
  id: string | number;
  /** Data civil local YYYY-MM-DD (trade date). */
  tradeDate: string;
  bucketCode: BucketCode;
  modality: Modality;
  assetClass: AssetClass;
  /** Resultado bruto informado/conhecido; negativo = prejuízo. */
  grossResultCents: number;
  /** Custos (corretagem, emolumentos, ISS, liquidação). */
  feesCents: number;
  /** Valor total vendido no mês, quando relevante para a isenção de ações à vista. */
  salesCents: number;
  /** IRRF retido; se null o motor calcula pela regra do bucket. */
  irrfWithheldCents: number | null;
}

export interface BucketAssessment {
  bucket: TaxRule;
  gainsCents: number;
  lossesCents: number;
  costsCents: number;
  salesCents: number;
  irrfCents: number;
  /** ganhos − perdas − custos */
  netCents: number;
  exemptionApplied: boolean;
  lossCarryInCents: number;
  lossCarryOutCents: number;
  baseCents: number;
  grossTaxCents: number;
  irrfDeductedCents: number;
  irrfCreditInCents: number;
  irrfCreditOutCents: number;
  /**
   * Imposto devido pelo grupo no mês, antes do piso mensal de R$ 10,00.
   * O valor efetivamente pago é `MonthAssessment.darfCents`, que soma os grupos.
   */
  taxDueCents: number;
  operationsCount: number;
  /** Memória de cálculo em linhas prontas para exibição. */
  memory: string[];
}

export interface MonthAssessment {
  /** "YYYY-MM" */
  key: string;
  year: number;
  /** 1..12 */
  month: number;
  buckets: BucketAssessment[];
  /** Soma do imposto devido dos grupos, antes do piso de R$ 10,00. */
  taxDueCents: number;
  /** Imposto abaixo do mínimo acumulado nos meses anteriores. */
  taxCarryInCents: number;
  /** Parte do total do mês que fica acumulada para o mês seguinte. */
  taxCarryOutCents: number;
  /** DARF efetivamente a pagar no mês (total do mês ≥ R$ 10,00). */
  darfCents: number;
  /** YYYY-MM-DD — último dia útil do mês seguinte. */
  dueDate: string;
  operationsCount: number;
  /** Memória de cálculo do DARF do mês (soma dos grupos + piso de R$ 10,00). */
  memory: string[];
}

export interface AssessmentInput {
  operations: TaxOperation[];
  rules: Record<BucketCode, TaxRule>;
  /** Estado acumulado antes do primeiro mês processado (ex.: prejuízo e IRRF de dez/2025). */
  startCarry?: CarryState;
  /**
   * Imposto abaixo do DARF mínimo acumulado antes do primeiro mês processado
   * (ex.: R$ 5,00 de dezembro/2025 entrando em janeiro/2026).
   */
  startTaxCarryCents?: number;
  /** Feriados extras (YYYY-MM-DD) além dos fixos brasileiros. */
  holidays?: string[];
  /** DARF mínimo em centavos (padrão R$ 10,00 = 1000). */
  minDarfCents?: number;
  /**
   * Quando true, calcula automaticamente o IRRF das operações que não informarem
   * o valor (1% sobre o resultado positivo no day trade; 0,005% sobre as vendas no swing).
   * Padrão false: o IRRF é informado no lançamento, como no fluxo rápido da planilha.
   */
  autoIrrf?: boolean;
}

export interface AssessmentResult {
  months: MonthAssessment[];
  carryOut: CarryState;
  /** Imposto abaixo do mínimo acumulado ao final do período (segue para o mês seguinte). */
  taxCarryOutCents: number;
}
