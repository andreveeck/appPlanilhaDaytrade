import { describe, expect, it } from "vitest";
import { lastBusinessDay } from "./calendar";
import { apurar, totalAccumulatedLoss } from "./engine";
import { defaultRules } from "./rules";
import type { AssessmentInput, CarryState, TaxOperation } from "./types";

const rules = defaultRules();

function op(partial: Partial<TaxOperation> & { tradeDate: string }): TaxOperation {
  return {
    id: partial.id ?? partial.tradeDate,
    tradeDate: partial.tradeDate,
    bucketCode: partial.bucketCode ?? "DAY_TRADE",
    modality: partial.modality ?? "DAY_TRADE",
    assetClass: partial.assetClass ?? "ACAO",
    grossResultCents: partial.grossResultCents ?? 0,
    feesCents: partial.feesCents ?? 0,
    salesCents: partial.salesCents ?? 0,
    irrfWithheldCents: partial.irrfWithheldCents ?? null,
  };
}

function run(operations: TaxOperation[], startCarry?: CarryState, extra?: Partial<AssessmentInput>): AssessmentInput {
  return { operations, rules, startCarry, ...extra };
}

describe("Motor tributário — cenários obrigatórios (PLANO-PROJETO §6.3)", () => {
  it("1. Day trade +R$ 1.000, sem prejuízo → DARF R$ 200,00", () => {
    const res = apurar(run([op({ tradeDate: "2026-03-02", grossResultCents: 100_000 })]));
    expect(res.months[0].darfCents).toBe(20_000);
  });

  it("2. Day trade +R$ 1.000 com prejuízo anterior R$ 400 → DARF R$ 120,00", () => {
    const res = apurar(
      run([op({ tradeDate: "2026-03-02", grossResultCents: 100_000 })], {
        DAY_TRADE: { lossCents: 40_000, irrfCreditCents: 0 },
      }),
    );
    expect(res.months[0].buckets[0].baseCents).toBe(60_000);
    expect(res.months[0].darfCents).toBe(12_000);
  });

  it("3. Day trade −R$ 500 → sem DARF; prejuízo de R$ 500 acumulado", () => {
    const res = apurar(run([op({ tradeDate: "2026-03-02", grossResultCents: -50_000 })]));
    expect(res.months[0].darfCents).toBe(0);
    expect(res.carryOut.DAY_TRADE?.lossCents).toBe(50_000);
  });

  it("4. Day trade +R$ 300 com IRRF retido R$ 10 → DARF R$ 50,00", () => {
    const res = apurar(
      run([
        op({
          tradeDate: "2026-03-02",
          grossResultCents: 30_000,
          irrfWithheldCents: 1_000,
        }),
      ]),
    );
    expect(res.months[0].darfCents).toBe(5_000);
  });

  it("5. Swing ações, vendas R$ 15.000 e lucro R$ 1.000 → isento", () => {
    const res = apurar(
      run([
        op({
          tradeDate: "2026-03-10",
          bucketCode: "SWING_ACOES",
          modality: "SWING",
          assetClass: "ACAO",
          grossResultCents: 100_000,
          salesCents: 1_500_000,
        }),
      ]),
    );
    const b = res.months[0].buckets[0];
    expect(b.exemptionApplied).toBe(true);
    expect(b.baseCents).toBe(0);
    expect(res.months[0].darfCents).toBe(0);
  });

  it("6. Swing ações, vendas R$ 25.000 e lucro R$ 1.000 → DARF R$ 150,00", () => {
    const res = apurar(
      run([
        op({
          tradeDate: "2026-03-10",
          bucketCode: "SWING_ACOES",
          modality: "SWING",
          assetClass: "ACAO",
          grossResultCents: 100_000,
          salesCents: 2_500_000,
        }),
      ]),
    );
    const b = res.months[0].buckets[0];
    expect(b.exemptionApplied).toBe(false);
    expect(res.months[0].darfCents).toBe(15_000);
  });

  it("7. FII, lucro R$ 1.000 → DARF R$ 200,00", () => {
    const res = apurar(
      run([
        op({
          tradeDate: "2026-03-10",
          bucketCode: "SWING_FII",
          modality: "SWING",
          assetClass: "FII",
          grossResultCents: 100_000,
          salesCents: 100_000,
        }),
      ]),
    );
    expect(res.months[0].darfCents).toBe(20_000);
  });

  it("8. Day trade com imposto R$ 5,00 → sem DARF; acumula R$ 5,00", () => {
    const res = apurar(run([op({ tradeDate: "2026-03-02", grossResultCents: 2_500 })]));
    expect(res.months[0].darfCents).toBe(0);
    // O acumulado do piso é do mês, não do grupo.
    expect(res.taxCarryOutCents).toBe(500);

    // Mês seguinte com lucro: o acumulado entra no DARF.
    const next = apurar(
      run(
        [op({ id: 2, tradeDate: "2026-04-02", grossResultCents: 100_000 })],
        res.carryOut,
        { startTaxCarryCents: res.taxCarryOutCents },
      ),
    );
    expect(next.months[0].taxCarryInCents).toBe(500);
    expect(next.months[0].darfCents).toBe(20_500);
  });

  it("9. Operação em jan/2026 → vencimento no último dia útil de fev/2026", () => {
    const res = apurar(run([op({ tradeDate: "2026-01-15", grossResultCents: 100_000 })]));
    // 28/02/2026 é sábado → 27/02/2026 (sexta-feira).
    expect(res.months[0].dueDate).toBe("2026-02-27");
  });

  it("10. Prejuízo de day trade não compensa lucro de swing", () => {
    const res = apurar(
      run(
        [
          op({ tradeDate: "2026-03-02", grossResultCents: -100_000 }),
          op({
            id: 2,
            tradeDate: "2026-03-10",
            bucketCode: "SWING_ACOES",
            modality: "SWING",
            assetClass: "ACAO",
            grossResultCents: 100_000,
            salesCents: 3_000_000, // R$ 30.000, acima da isenção → tributável
          }),
        ],
      ),
    );
    const swing = res.months[0].buckets.find((b) => b.bucket.code === "SWING_ACOES");
    expect(swing?.lossCarryInCents).toBe(0);
    expect(swing?.baseCents).toBe(100_000);
    expect(res.months[0].darfCents).toBe(15_000);
    expect(res.carryOut.DAY_TRADE?.lossCents).toBe(100_000);
  });
});

describe("Diferença em relação à planilha (PLANO-PROJETO §2.3)", () => {
  it("Recria jan/2026 −R$ 57,92 e fev/2026 +R$ 143,00 com DARF de R$ 17,02", () => {
    const res = apurar(
      run([
        op({ tradeDate: "2026-01-15", grossResultCents: -5_792 }),
        op({ id: 2, tradeDate: "2026-02-15", grossResultCents: 14_300 }),
      ]),
    );

    expect(res.months).toHaveLength(2);
    expect(res.months[0].key).toBe("2026-01");
    expect(res.months[0].darfCents).toBe(0);
    // O prejuízo de janeiro fica acumulado ao final de janeiro...
    expect(res.months[0].buckets[0].lossCarryOutCents).toBe(5_792);
    // ...e é consumido pelo lucro de fevereiro.
    expect(res.carryOut.DAY_TRADE?.lossCents).toBe(0);

    const fev = res.months[1];
    expect(fev.buckets[0].baseCents).toBe(14_300 - 5_792); // 8.508 centavos
    expect(fev.darfCents).toBe(1_702); // 20% de R$ 85,08 = R$ 17,02
    expect(fev.dueDate).toBe("2026-03-31");
  });
});

describe("Regras de custos, IRRF e vencimento", () => {
  it("Custos reduzem o resultado tributável", () => {
    const res = apurar(
      run([
        op({ tradeDate: "2026-03-02", grossResultCents: 100_000, feesCents: 10_000 }),
      ]),
    );
    expect(res.months[0].buckets[0].netCents).toBe(90_000);
    expect(res.months[0].darfCents).toBe(18_000);
  });

  it("IRRF de swing é calculado sobre as vendas quando autoIrrf está ativo", () => {
    const res = apurar(
      run(
        [
          op({
            tradeDate: "2026-03-10",
            bucketCode: "SWING_ACOES",
            modality: "SWING",
            assetClass: "ACAO",
            grossResultCents: 100_000,
            salesCents: 2_500_000,
          }),
        ],
        undefined,
        { autoIrrf: true },
      ),
    );
    // 0,005% de R$ 25.000 = R$ 1,25 → deduzido de R$ 150,00
    expect(res.months[0].buckets[0].irrfCents).toBe(125);
    expect(res.months[0].darfCents).toBe(14_875);
  });

  it("IRRF maior que o imposto vira crédito para o mês seguinte", () => {
    const res = apurar(
      run([
        op({
          tradeDate: "2026-03-02",
          grossResultCents: 10_000,
          irrfWithheldCents: 3_000,
        }),
      ]),
    );
    const b = res.months[0].buckets[0];
    expect(b.grossTaxCents).toBe(2_000);
    expect(b.irrfDeductedCents).toBe(2_000);
    expect(b.irrfCreditOutCents).toBe(1_000);
    expect(res.carryOut.DAY_TRADE?.irrfCreditCents).toBe(1_000);
  });

  it("Vencimento pula fim de semana e feriado nacional", () => {
    // Apuração de jan/2026 → fev/2026: 28/02 é sábado.
    const jan = apurar(run([op({ tradeDate: "2026-01-05", grossResultCents: 100_000 })]));
    expect(jan.months[0].dueDate).toBe("2026-02-27");

    // Dezembro/2026 → janeiro/2027: 30/01 é sábado e 31/01 é domingo → 29/01 (sexta).
    const dez = apurar(run([op({ tradeDate: "2026-12-10", grossResultCents: 100_000 })]));
    expect(dez.months[0].dueDate).toBe("2027-01-29");
  });

  it("Feriado extra informado ajusta o vencimento", () => {
    // Feriado em 31/12/2026 (quinta) → volta para 30/12 (quarta).
    expect(lastBusinessDay(2026, 12)).toBe("2026-12-31");
    expect(lastBusinessDay(2026, 12, ["2026-12-31"])).toBe("2026-12-30");
  });

  it("Mês sem operações não gera apuração", () => {
    const res = apurar(
      run([
        op({ tradeDate: "2026-01-05", grossResultCents: 100_000 }),
        op({ id: 2, tradeDate: "2026-03-05", grossResultCents: -10_000 }),
      ]),
    );
    expect(res.months.map((m) => m.key)).toEqual(["2026-01", "2026-03"]);
  });

  it("Memória de cálculo contém os valores auditáveis", () => {
    const res = apurar(
      run([
        op({ tradeDate: "2026-02-15", grossResultCents: 14_300 }),
      ], {
        DAY_TRADE: { lossCents: 5_792, irrfCreditCents: 0 },
      }),
    );
    const mem = res.months[0].buckets[0].memory.join("\n");
    expect(mem).toContain("Prejuízo anterior:    R$ 57,92");
    expect(mem).toContain("Base tributável:      R$ 85,08");
    expect(mem).toContain("Alíquota:             20%");
    expect(mem).toContain("Imposto devido:       R$ 17,02");

    // O DARF é do mês: soma dos grupos e piso de R$ 10,00 no total.
    const monthMem = res.months[0].memory.join("\n");
    expect(monthMem).toContain("Imposto dos grupos:   R$ 17,02");
    expect(monthMem).toContain("Total do mês:         R$ 17,02");
    expect(monthMem).toContain("DARF a pagar:         R$ 17,02");
  });
});

describe("DARF mínimo no total do mês e continuidade entre exercícios", () => {
  it("soma os grupos e aplica o piso de R$ 10,00 no total (não por grupo)", () => {
    const res = apurar(
      run([
        // Day trade: 20% de R$ 25,00 = R$ 5,00
        op({ id: 1, tradeDate: "2026-03-02", grossResultCents: 2_500 }),
        // FII: 20% de R$ 25,00 = R$ 5,00
        op({
          id: 2,
          tradeDate: "2026-03-03",
          bucketCode: "SWING_FII",
          modality: "SWING",
          assetClass: "FII",
          grossResultCents: 2_500,
        }),
      ]),
    );

    const month = res.months[0];
    expect(month.buckets.map((b) => b.taxDueCents)).toEqual([500, 500]);
    // R$ 10,00 no total do mês atinge o mínimo → um único DARF, nada acumula.
    expect(month.darfCents).toBe(1_000);
    expect(month.taxCarryOutCents).toBe(0);
    expect(res.taxCarryOutCents).toBe(0);
  });

  it("total do mês abaixo do mínimo acumula inteiro para o mês seguinte", () => {
    const res = apurar(
      run([
        // R$ 4,00 + R$ 4,00 = R$ 8,00 < R$ 10,00
        op({ id: 1, tradeDate: "2026-03-02", grossResultCents: 2_000 }),
        op({
          id: 2,
          tradeDate: "2026-03-03",
          bucketCode: "SWING_FII",
          modality: "SWING",
          assetClass: "FII",
          grossResultCents: 2_000,
        }),
      ]),
    );

    expect(res.months[0].darfCents).toBe(0);
    expect(res.taxCarryOutCents).toBe(800);

    const next = apurar(
      run([op({ id: 3, tradeDate: "2026-04-02", grossResultCents: 5_000 })], res.carryOut, {
        startTaxCarryCents: res.taxCarryOutCents,
      }),
    );
    // R$ 10,00 de abril + R$ 8,00 acumulados
    expect(next.months[0].darfCents).toBe(1_800);
    expect(next.taxCarryOutCents).toBe(0);
  });

  it("prejuízo de um exercício entra como estado inicial do seguinte", () => {
    const y2025 = apurar(run([op({ tradeDate: "2025-12-15", grossResultCents: -100_000 })]));
    expect(y2025.carryOut.DAY_TRADE?.lossCents).toBe(100_000);

    const y2026 = apurar(
      run([op({ id: 2, tradeDate: "2026-01-05", grossResultCents: 100_000 })], y2025.carryOut, {
        startTaxCarryCents: y2025.taxCarryOutCents,
      }),
    );

    expect(y2026.months[0].buckets[0].lossCarryInCents).toBe(100_000);
    expect(y2026.months[0].buckets[0].baseCents).toBe(0);
    expect(y2026.months[0].darfCents).toBe(0);
    expect(y2026.carryOut.DAY_TRADE?.lossCents).toBe(0);
  });
});
