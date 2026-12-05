/**
 * Continuidade entre exercícios: prejuízos, créditos de IRRF e imposto abaixo
 * do DARF mínimo não prescrevem — devem entrar como estado inicial do ano seguinte.
 */
import { describe, expect, it, vi } from "vitest";
import path from "node:path";

const store = new Map<string, unknown>();
vi.mock("idb-keyval", () => ({
  get: async (key: string) => store.get(key),
  set: async (key: string, value: unknown) => {
    store.set(key, value);
  },
  del: async (key: string) => {
    store.delete(key);
  },
}));

const OP_SQL = `INSERT INTO operations (id, kind, trade_date, asset_class, modality, bucket_code,
  gross_result_cents, fees_cents, sales_cents, multiplier, created_at, updated_at)
  VALUES (?, 'CONSOLIDATED', ?, ?, ?, ?, ?, 0, 0, 1, 'x', 'x')`;

/** Banco novo a cada teste (wipeAll também limpa o IndexedDB mockado). */
async function freshClient() {
  const client = await import("@/lib/db/client");
  client.setWasmLocator((file) => path.resolve(process.cwd(), "node_modules/sql.js/dist", file));
  await client.wipeAll();
  return client;
}

describe("estado inicial do exercício (continuidade entre anos)", () => {
  it("traz o prejuízo de 2025 para 2026", async () => {
    const client = await freshClient();
    await client.run(OP_SQL, [1, "2025-12-10", "ACAO", "DAY_TRADE", "DAY_TRADE", -100_000]);

    const { openingStateForYear } = await import("./history");
    const opening = await openingStateForYear(2026);

    expect(opening.carry.DAY_TRADE?.lossCents).toBe(100_000);
    expect(opening.carry.DAY_TRADE?.irrfCreditCents).toBe(0);
    expect(opening.taxCarryCents).toBe(0);
  });

  it("acumula o imposto abaixo do mínimo de dez/2025 para jan/2026", async () => {
    const client = await freshClient();
    // R$ 25,00 de lucro em FII → R$ 5,00 de imposto, abaixo do mínimo de R$ 10,00.
    await client.run(OP_SQL, [2, "2025-12-11", "FII", "SWING", "SWING_FII", 2_500]);

    const { openingStateForYear } = await import("./history");
    const opening = await openingStateForYear(2026);

    expect(opening.taxCarryCents).toBe(500);
  });

  it("ignora operações do próprio ano e dos seguintes", async () => {
    const client = await freshClient();
    await client.run(OP_SQL, [3, "2026-05-10", "ACAO", "DAY_TRADE", "DAY_TRADE", 100_000]);

    const { openingStateForYear } = await import("./history");
    const opening = await openingStateForYear(2026);

    expect(opening.carry).toEqual({});
    expect(opening.taxCarryCents).toBe(0);
  });
});
