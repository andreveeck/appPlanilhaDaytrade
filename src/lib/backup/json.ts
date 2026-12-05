"use client";

/**
 * Backup/restauração em JSON (STACK-BASE §7).
 * O `.db` é o formato canônico; o JSON serve para inspeção e portabilidade.
 */

import { all, run, getDb } from "@/lib/db/client";
import type { AssetClass, BucketCode, Modality } from "@/lib/tax/types";

export const APP_NAME = "daytrade-darf";
const JSON_VERSION = 1;

export interface JsonBackup {
  app: string;
  version: number;
  exportedAt: string;
  settings: Record<string, string>;
  brokers: Array<{ id: number; name: string; notes: string | null; created_at: string }>;
  assets: Array<{
    id: number;
    ticker: string;
    asset_class: string;
    multiplier: number;
    broker_id: number | null;
    notes: string | null;
    created_at: string;
  }>;
  operations: Array<Record<string, unknown>>;
}

export async function buildJsonBackup(): Promise<JsonBackup> {
  await getDb();
  const [settingsRows, brokers, assets, operations] = await Promise.all([
    all<{ key: string; value: string }>("SELECT key, value FROM settings"),
    all<{ id: number; name: string; notes: string | null; created_at: string }>(
      "SELECT id, name, notes, created_at FROM brokers",
    ),
    all<{
      id: number;
      ticker: string;
      asset_class: string;
      multiplier: number;
      broker_id: number | null;
      notes: string | null;
      created_at: string;
    }>(
      "SELECT id, ticker, asset_class, multiplier, broker_id, notes, created_at FROM assets",
    ),
    all<Record<string, unknown>>("SELECT * FROM operations"),
  ]);

  return {
    app: APP_NAME,
    version: JSON_VERSION,
    exportedAt: new Date().toISOString(),
    settings: Object.fromEntries(settingsRows.map((r) => [r.key, r.value])),
    brokers,
    assets,
    operations,
  };
}

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function assertOp(op: Record<string, unknown>, index: number): void {
  if (!isIsoDate(op.trade_date)) {
    throw new Error(`Operação #${index + 1}: data inválida (${String(op.trade_date)}).`);
  }
  if (typeof op.gross_result_cents !== "number") {
    throw new Error(`Operação #${index + 1}: resultado em centavos ausente.`);
  }
  const bucket = op.bucket_code;
  const allowed: BucketCode[] = [
    "DAY_TRADE",
    "DAY_TRADE_FII",
    "SWING_ACOES",
    "SWING_FII",
    "SWING_ETF",
    "SWING_DERIV",
  ];
  if (!allowed.includes(bucket as BucketCode)) {
    throw new Error(`Operação #${index + 1}: grupo tributário desconhecido (${String(bucket)}).`);
  }
  if (!["DAY_TRADE", "SWING"].includes(String(op.modality))) {
    throw new Error(`Operação #${index + 1}: modalidade inválida.`);
  }
}

/** Restaura o JSON no banco atual (substitui todas as tabelas). */
export async function restoreJsonBackup(payload: unknown): Promise<{ restored: number }> {
  if (!payload || typeof payload !== "object") {
    throw new Error("Arquivo inválido: não é um JSON de backup.");
  }
  const data = payload as Partial<JsonBackup>;
  if (data.app !== APP_NAME) {
    throw new Error("Backup não pertence a este app (campo 'app' divergente).");
  }
  if (!Array.isArray(data.operations) || !Array.isArray(data.brokers) || !Array.isArray(data.assets)) {
    throw new Error("Backup incompleto: listas obrigatórias ausentes.");
  }
  data.operations.forEach((op, i) => assertOp(op as Record<string, unknown>, i));

  const statements: Array<{ sql: string; params: unknown[] }> = [
    { sql: "DELETE FROM operations", params: [] },
    { sql: "DELETE FROM darf_payments", params: [] },
    { sql: "DELETE FROM assets", params: [] },
    { sql: "DELETE FROM brokers", params: [] },
    { sql: "DELETE FROM settings", params: [] },
  ];

  for (const b of data.brokers) {
    statements.push({
      sql: "INSERT INTO brokers (id, name, notes, created_at) VALUES (?, ?, ?, ?)",
      params: [b.id, b.name, b.notes ?? null, b.created_at ?? new Date().toISOString()],
    });
  }
  for (const a of data.assets) {
    statements.push({
      sql: `INSERT INTO assets (id, ticker, asset_class, multiplier, broker_id, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [
        a.id,
        a.ticker,
        a.asset_class,
        a.multiplier ?? 1,
        a.broker_id ?? null,
        a.notes ?? null,
        a.created_at ?? new Date().toISOString(),
      ],
    });
  }
  for (const op of data.operations) {
    statements.push({
      sql: `INSERT INTO operations (
              id, kind, trade_date, entry_date, exit_date, broker_id, asset_id,
              asset_class, modality, bucket_code, side, quantity, entry_price, exit_price,
              multiplier, gross_result_cents, fees_cents, sales_cents, irrf_withheld_cents,
              notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        op.id,
        op.kind === "DETAILED" ? "DETAILED" : "CONSOLIDATED",
        op.trade_date,
        op.entry_date ?? null,
        op.exit_date ?? null,
        op.broker_id ?? null,
        op.asset_id ?? null,
        op.asset_class,
        op.modality,
        op.bucket_code,
        op.side ?? null,
        op.quantity ?? null,
        op.entry_price ?? null,
        op.exit_price ?? null,
        op.multiplier ?? 1,
        op.gross_result_cents,
        op.fees_cents ?? 0,
        op.sales_cents ?? 0,
        op.irrf_withheld_cents ?? null,
        op.notes ?? null,
        op.created_at ?? new Date().toISOString(),
        op.updated_at ?? new Date().toISOString(),
      ],
    });
  }
  for (const [key, value] of Object.entries(data.settings ?? {})) {
    statements.push({
      sql: "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
      params: [key, value],
    });
  }

  const database = await getDb();
  database.run("BEGIN");
  try {
    for (const s of statements) database.run(s.sql, s.params as never);
    database.run("COMMIT");
  } catch (err) {
    database.run("ROLLBACK");
    throw err;
  }

  return { restored: data.operations.length };
}

/** Exporta o JSON como texto pronto para download. */
export async function exportJsonText(): Promise<string> {
  const payload = await buildJsonBackup();
  return JSON.stringify(payload, null, 2);
}

export type { AssetClass, Modality };
