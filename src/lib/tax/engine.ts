import { darfDueDate } from "./calendar";
import { formatBRL, formatPercent } from "@/lib/format/money";
import { applyRate, monthKey, parseTradeDate } from "./money";
import { DARF_CODE, MIN_DARF_CENTS } from "./rules";
import type {
  AssessmentInput,
  AssessmentResult,
  BucketAssessment,
  BucketCarry,
  BucketCode,
  CarryState,
  MonthAssessment,
  TaxOperation,
  TaxRule,
} from "./types";

/**
 * Motor tributário puro (sem React, sem banco, sem IO).
 *
 * Fluxo, por mês e por bucket (PLANO-PROJETO §6.2):
 *  1. somar operações  2. separar ganhos/perdas  3. resultado líquido (− custos)
 *  4. isenção  5. prejuízo acumulado do mesmo grupo  6. base tributável
 *  7. imposto = base × alíquota  8. deduzir IRRF e créditos
 *  9. DARF mínimo R$ 10,00 sobre o TOTAL do mês
 * 10. um DARF por mês  11. vencimento  12. memória de cálculo.
 *
 * Regras conservadoras documentadas:
 *  - ganho isento não consome prejuízo acumulado;
 *  - compensação apenas dentro do mesmo bucket (nunca entre modalidades/classes);
 *  - IRRF excedente vira crédito para meses seguintes;
 *  - o piso de R$ 10,00 é avaliado no total do mês (há um único DARF 6015 por mês),
 *    não em cada grupo tributário.
 */

function emptyCarry(): BucketCarry {
  return { lossCents: 0, irrfCreditCents: 0 };
}

function cloneCarry(state: CarryState): CarryState {
  const out: CarryState = {};
  for (const [code, carry] of Object.entries(state)) {
    if (carry) out[code as BucketCode] = { ...carry };
  }
  return out;
}

function getCarry(state: CarryState, code: BucketCode): BucketCarry {
  return state[code] ?? emptyCarry();
}

/** IRRF retido: usa o informado; se ausente e `autoIrrf`, calcula pela regra do bucket. */
function operationIrrf(op: TaxOperation, rule: TaxRule, autoIrrf: boolean): number {
  if (op.irrfWithheldCents !== null) return op.irrfWithheldCents;
  if (!autoIrrf) return 0;
  if (rule.irrfMode === "GAIN") {
    return op.grossResultCents > 0 ? applyRate(op.grossResultCents, rule.irrfRate) : 0;
  }
  if (rule.irrfMode === "SALES") {
    return applyRate(op.salesCents, rule.irrfRate);
  }
  return 0;
}

function accumulate(ops: TaxOperation[], rule: TaxRule, autoIrrf: boolean) {
  let gains = 0;
  let losses = 0;
  let costs = 0;
  let sales = 0;
  let irrf = 0;

  for (const op of ops) {
    if (op.grossResultCents > 0) gains += op.grossResultCents;
    else losses += Math.abs(op.grossResultCents);
    costs += op.feesCents;
    sales += op.salesCents;
    irrf += operationIrrf(op, rule, autoIrrf);
  }

  return { gains, losses, costs, sales, irrf, net: gains - losses - costs };
}

function assessBucket(
  ops: TaxOperation[],
  rule: TaxRule,
  carryIn: BucketCarry,
  autoIrrf: boolean,
): BucketAssessment {
  const { gains, losses, costs, sales, irrf, net } = accumulate(ops, rule, autoIrrf);

  const exemptionApplied = rule.exemptionCents !== null && sales > 0 && sales <= rule.exemptionCents;

  const lossIn = carryIn.lossCents;
  let baseCents = 0;
  let lossOut: number;

  if (net > 0) {
    if (exemptionApplied || rule.compensation === "NONE") {
      // Ganho isento não consome prejuízo (postura conservadora) e isenção zera a base.
      baseCents = exemptionApplied ? 0 : net;
      lossOut = lossIn;
    } else {
      baseCents = Math.max(0, net - lossIn);
      lossOut = Math.max(0, lossIn - net);
    }
  } else {
    baseCents = 0;
    lossOut = lossIn + Math.abs(net);
  }

  const grossTax = applyRate(baseCents, rule.rate);

  const irrfAvailable = irrf + carryIn.irrfCreditCents;
  const irrfDeducted = Math.min(grossTax, irrfAvailable);
  const irrfCreditOut = irrfAvailable - irrfDeducted;
  // Imposto do grupo no mês; o piso de R$ 10,00 é aplicado depois, no total do mês.
  const taxDueCents = grossTax - irrfDeducted;

  const memory = buildBucketMemory({
    rule,
    gains,
    losses,
    costs,
    sales,
    irrf,
    net,
    exemptionApplied,
    lossIn,
    baseCents,
    grossTax,
    irrfDeducted,
    irrfCreditOut,
    taxDueCents,
  });

  return {
    bucket: rule,
    gainsCents: gains,
    lossesCents: losses,
    costsCents: costs,
    salesCents: sales,
    irrfCents: irrf,
    netCents: net,
    exemptionApplied,
    lossCarryInCents: lossIn,
    lossCarryOutCents: lossOut,
    baseCents,
    grossTaxCents: grossTax,
    irrfDeductedCents: irrfDeducted,
    irrfCreditInCents: carryIn.irrfCreditCents,
    irrfCreditOutCents: irrfCreditOut,
    taxDueCents,
    operationsCount: ops.length,
    memory,
  };
}

function buildBucketMemory(data: {
  rule: TaxRule;
  gains: number;
  losses: number;
  costs: number;
  sales: number;
  irrf: number;
  net: number;
  exemptionApplied: boolean;
  lossIn: number;
  baseCents: number;
  grossTax: number;
  irrfDeducted: number;
  irrfCreditOut: number;
  taxDueCents: number;
}): string[] {
  const d = data;
  const lines: string[] = [
    `${d.rule.label}`,
    `Ganhos:               ${formatBRL(d.gains)}`,
    `Perdas:               ${formatBRL(d.losses)}`,
    `Custos:               ${formatBRL(d.costs)}`,
    `Resultado líquido:     ${formatBRL(d.net)}`,
  ];

  if (d.rule.exemptionCents !== null) {
    lines.push(`Vendas no mês:        ${formatBRL(d.sales)}`);
    lines.push(
      d.exemptionApplied
        ? `Isenção:              aplicada (vendas ≤ ${formatBRL(d.rule.exemptionCents)})`
        : `Isenção:              não aplicada (vendas > ${formatBRL(d.rule.exemptionCents)})`,
    );
  }

  lines.push(`Prejuízo anterior:    ${formatBRL(d.lossIn)}`);
  lines.push(`Base tributável:      ${formatBRL(d.baseCents)}`);
  lines.push(`Alíquota:             ${formatPercent(d.rule.rate)}`);
  lines.push(`Imposto bruto:        ${formatBRL(d.grossTax)}`);
  lines.push(`IRRF:                 ${formatBRL(d.irrfDeducted)}`);

  if (d.irrfCreditOut > 0) {
    lines.push(`Crédito IRRF p/ próximo mês: ${formatBRL(d.irrfCreditOut)}`);
  }

  lines.push(`Imposto devido:       ${formatBRL(d.taxDueCents)}`);

  return lines;
}

/** Memória do DARF do mês: soma dos grupos e aplicação do piso de R$ 10,00. */
function buildMonthMemory(data: {
  key: string;
  bucketsCount: number;
  taxDueCents: number;
  taxCarryInCents: number;
  minDarfCents: number;
  taxCarryOutCents: number;
  darfCents: number;
}): string[] {
  const total = data.taxDueCents + data.taxCarryInCents;
  const lines: string[] = [
    `DARF ${DARF_CODE} — ${data.key}`,
    `Grupos apurados:      ${data.bucketsCount}`,
    `Imposto dos grupos:   ${formatBRL(data.taxDueCents)}`,
  ];

  if (data.taxCarryInCents > 0) {
    lines.push(`Acumulado anterior:   ${formatBRL(data.taxCarryInCents)}`);
  }

  lines.push(`Total do mês:         ${formatBRL(total)}`);
  lines.push(`DARF mínimo:          ${formatBRL(data.minDarfCents)} (sobre o total do mês)`);

  if (data.darfCents > 0) {
    lines.push(`DARF a pagar:         ${formatBRL(data.darfCents)}`);
  } else if (data.taxCarryOutCents > 0) {
    lines.push(
      `Abaixo do mínimo:     ${formatBRL(data.taxCarryOutCents)} acumula para o próximo mês`,
    );
  } else {
    lines.push(`DARF a pagar:         ${formatBRL(0)}`);
  }

  return lines;
}

/** Gera as chaves "YYYY-MM" entre dois meses, inclusive. */
function monthKeysBetween(fromKey: string, toKey: string): string[] {
  const [fy, fm] = fromKey.split("-").map(Number);
  const [ty, tm] = toKey.split("-").map(Number);
  const keys: string[] = [];
  let y = fy;
  let m = fm;
  while (y < ty || (y === ty && m <= tm)) {
    keys.push(monthKey(y, m));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return keys;
}

/**
 * Apura uma lista de operações, em ordem, retornando a apuração mês a mês
 * e o estado acumulado final (prejuízos, créditos de IRRF e imposto abaixo do mínimo).
 *
 * Para atravessar exercícios, passe `startCarry` e `startTaxCarryCents` com o
 * resultado do período anterior (ver `openingStateForYear` em `history.ts`).
 */
export function apurar(input: AssessmentInput): AssessmentResult {
  const minDarfCents = input.minDarfCents ?? MIN_DARF_CENTS;
  const holidays = input.holidays ?? [];
  const autoIrrf = input.autoIrrf ?? false;
  const carry: CarryState = cloneCarry(input.startCarry ?? {});
  let taxCarryCents = input.startTaxCarryCents ?? 0;

  const byMonth = new Map<string, TaxOperation[]>();
  for (const op of input.operations) {
    const { year, month } = parseTradeDate(op.tradeDate);
    const key = monthKey(year, month);
    const list = byMonth.get(key);
    if (list) list.push(op);
    else byMonth.set(key, [op]);
  }

  const keysWithOps = [...byMonth.keys()].sort();
  if (keysWithOps.length === 0) {
    return { months: [], carryOut: carry, taxCarryOutCents: taxCarryCents };
  }

  const allKeys = monthKeysBetween(keysWithOps[0], keysWithOps[keysWithOps.length - 1]);
  const months: MonthAssessment[] = [];

  for (const key of allKeys) {
    const [year, month] = key.split("-").map(Number);
    const ops = byMonth.get(key) ?? [];

    const bucketCodes = new Set<BucketCode>();
    for (const op of ops) bucketCodes.add(op.bucketCode);

    const buckets: BucketAssessment[] = [];
    for (const code of [...bucketCodes].sort()) {
      const rule = input.rules[code];
      if (!rule) continue;
      const bucketOps = ops.filter((op) => op.bucketCode === code);
      const carryIn = getCarry(carry, code);
      const assessment = assessBucket(bucketOps, rule, carryIn, autoIrrf);
      buckets.push(assessment);
      carry[code] = {
        lossCents: assessment.lossCarryOutCents,
        irrfCreditCents: assessment.irrfCreditOutCents,
      };
    }

    // Um DARF por mês: o piso de R$ 10,00 é avaliado sobre a soma dos grupos.
    const taxDueCents = buckets.reduce((sum, b) => sum + b.taxDueCents, 0);
    const taxCarryInCents = taxCarryCents;
    const withCarry = taxDueCents + taxCarryInCents;
    const darfCents = withCarry >= minDarfCents ? withCarry : 0;
    const taxCarryOutCents = withCarry - darfCents;
    taxCarryCents = taxCarryOutCents;

    const hasOps = ops.length > 0;

    // Só publica o mês se há operações ou se há DARF a pagar.
    if (!hasOps && darfCents === 0) continue;

    months.push({
      key,
      year,
      month,
      buckets,
      taxDueCents,
      taxCarryInCents,
      taxCarryOutCents,
      darfCents,
      dueDate: darfDueDate(year, month, holidays),
      operationsCount: ops.length,
      memory: buildMonthMemory({
        key,
        bucketsCount: buckets.length,
        taxDueCents,
        taxCarryInCents,
        minDarfCents,
        taxCarryOutCents,
        darfCents,
      }),
    });
  }

  return { months, carryOut: carry, taxCarryOutCents: taxCarryCents };
}

/** Prejuízo acumulado de um bucket no estado (para exibição no dashboard). */
export function accumulatedLoss(carry: CarryState, code: BucketCode): number {
  return getCarry(carry, code).lossCents;
}

/** Soma dos prejuízos a compensar de todos os buckets. */
export function totalAccumulatedLoss(carry: CarryState): number {
  return Object.values(carry).reduce((sum, c) => sum + (c?.lossCents ?? 0), 0);
}
