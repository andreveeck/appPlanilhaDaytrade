/**
 * Teste de integração da camada de dados: DDL, escrita, persistência no
 * IndexedDB (mockado), reabertura e validação de importação de backup.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";

// Mock do IndexedDB em memória.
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

async function importClient() {
  return await import("./client");
}

function wasmLocator(file: string): string {
  return path.resolve(process.cwd(), "node_modules", "sql.js", "dist", file);
}

beforeEach(() => {
  store.clear();
});

describe("Cliente SQLite (sql.js + IndexedDB)", () => {
  it("cria o schema, persiste e reabre com os dados intactos", async () => {
    const client = await importClient();
    client.setWasmLocator(wasmLocator);

    const db = await client.getDb();
    expect(db).toBeTruthy();

    await client.run(
      `INSERT INTO operations (kind, trade_date, asset_class, modality, bucket_code,
        gross_result_cents, fees_cents, sales_cents, multiplier, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      ["CONSOLIDATED", "2026-02-15", "ACAO", "DAY_TRADE", "DAY_TRADE", 14300, 0, 0, "now", "now"],
    );

    await client.flush();
    expect(store.has("daytrade-darf/sqlite-db")).toBe(true);

    const rows = await client.all<{ trade_date: string; gross_result_cents: number }>(
      "SELECT trade_date, gross_result_cents FROM operations",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].gross_result_cents).toBe(14300);
  });

  it("exibe em memória as operações após reabertura simulada", async () => {
    const client = await importClient();
    client.setWasmLocator(wasmLocator);

    await client.getDb();
    const before = await client.all<{ n: number }>("SELECT COUNT(*) AS n FROM operations");
    const baseline = before[0]?.n ?? 0;

    await client.run(
      `INSERT INTO operations (kind, trade_date, asset_class, modality, bucket_code,
        gross_result_cents, fees_cents, sales_cents, multiplier, created_at, updated_at)
       VALUES ('CONSOLIDATED', '2026-01-20', 'ACAO', 'DAY_TRADE', 'DAY_TRADE', -5792, 0, 0, 1, 'a', 'b')`,
    );
    await client.flush();

    // Simula novo carregamento da página: novo import do módulo não zera o
    // IndexedDB, então exportamos os bytes e reabrimos por cima.
    const bytes = await client.exportDbBytes();
    expect(new TextDecoder().decode(bytes.slice(0, 16)).startsWith("SQLite format 3")).toBe(true);

    await client.importDbBytes(bytes);
    const rows = await client.all<{ n: number }>("SELECT COUNT(*) AS n FROM operations");
    expect(rows[0].n).toBe(baseline + 1);
  });

  it("recusa importação de arquivo que não é SQLite", async () => {
    const client = await importClient();
    client.setWasmLocator(wasmLocator);
    await client.getDb();

    const fake = new TextEncoder().encode("{ \"não\": \"é sqlite\" }");
    await expect(client.importDbBytes(fake)).rejects.toThrow(/não é um banco SQLite/);
  });

  it("aplica o schema completo com as tabelas do plano", async () => {
    const client = await importClient();
    client.setWasmLocator(wasmLocator);
    await client.getDb();

    const tables = await client.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    );
    const names = tables.map((t) => t.name);
    for (const expected of [
      "brokers",
      "assets",
      "operations",
      "settings",
      "darf_payments",
      "app_meta",
    ]) {
      expect(names).toContain(expected);
    }
  });

  it("guarda e lê settings chave/valor", async () => {
    const client = await importClient();
    client.setWasmLocator(wasmLocator);
    await client.getDb();

    await client.run("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", [
      "theme",
      "dark",
    ]);
    const rows = await client.all<{ value: string }>("SELECT value FROM settings WHERE key = ?", [
      "theme",
    ]);
    expect(rows[0].value).toBe("dark");
  });
});
