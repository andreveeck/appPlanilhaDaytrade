/**
 * Round-trip de backup JSON: exportar → apagar → restaurar sem perda.
 * (critério de aceite da V1: "Fazer backup e restaurar sem perda de dados")
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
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
  gross_result_cents, fees_cents, sales_cents, irrf_withheld_cents, multiplier, created_at, updated_at)
  VALUES (?, 'CONSOLIDATED', ?, ?, ?, ?, ?, ?, ?, ?, 1, 'x', 'x')`;

beforeAll(async () => {
  const client = await import("@/lib/db/client");
  client.setWasmLocator((file) => path.resolve(process.cwd(), "node_modules/sql.js/dist", file));
  await client.getDb();

  await client.run("INSERT INTO brokers (id, name, created_at) VALUES (1, 'Clear', 'x')");
  await client.run(
    "INSERT INTO assets (id, ticker, asset_class, multiplier, created_at) VALUES (1, 'PETR4', 'ACAO', 1, 'x')",
  );
  await client.run(OP_SQL, [1, "2026-01-15", "ACAO", "DAY_TRADE", "DAY_TRADE", -5792, 0, 0, null]);
  await client.run(OP_SQL, [2, "2026-02-15", "ACAO", "DAY_TRADE", "DAY_TRADE", 14300, 120, 0, 143]);
  await client.run("INSERT OR REPLACE INTO settings (key, value) VALUES ('theme', 'dark')");
});

describe("Backup JSON", () => {
  it("exporta, apaga tudo e restaura sem perda", async () => {
    const { exportJsonText, restoreJsonBackup } = await import("./json");
    const client = await import("@/lib/db/client");

    const text = await exportJsonText();
    const payload = JSON.parse(text) as { app: string; operations: unknown[] };
    expect(payload.app).toBe("daytrade-darf");
    expect(payload.operations).toHaveLength(2);

    // Simula "apagar todos os dados".
    await client.run("DELETE FROM operations");
    await client.run("DELETE FROM brokers");
    await client.run("DELETE FROM assets");
    await client.run("DELETE FROM settings");
    expect((await client.all<{ n: number }>("SELECT COUNT(*) AS n FROM operations"))[0].n).toBe(0);

    const { restored } = await restoreJsonBackup(payload);
    expect(restored).toBe(2);

    const ops = await client.all<{ trade_date: string; gross_result_cents: number }>(
      "SELECT trade_date, gross_result_cents FROM operations ORDER BY trade_date",
    );
    expect(ops).toHaveLength(2);
    expect(ops[0].gross_result_cents).toBe(-5792);
    expect(ops[1].gross_result_cents).toBe(14300);

    const brokers = await client.all<{ name: string }>("SELECT name FROM brokers");
    expect(brokers[0].name).toBe("Clear");

    const settings = await client.all<{ value: string }>("SELECT value FROM settings WHERE key = 'theme'");
    expect(settings[0].value).toBe("dark");
  });

  it("recusa JSON de outro app", async () => {
    const { restoreJsonBackup } = await import("./json");
    await expect(
      restoreJsonBackup({ app: "outro-app", brokers: [], assets: [], operations: [] }),
    ).rejects.toThrow(/não pertence a este app/);
  });

  it("recusa payload com operação inválida", async () => {
    const { restoreJsonBackup } = await import("./json");
    await expect(
      restoreJsonBackup({
        app: "daytrade-darf",
        brokers: [],
        assets: [],
        operations: [{ trade_date: "15/01/2026", gross_result_cents: 100 }],
      }),
    ).rejects.toThrow(/data inválida/);
  });
});
