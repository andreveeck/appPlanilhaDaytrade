import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Schema Drizzle (SQLite).
 * Valores monetários em centavos (INTEGER); datas civis em TEXT "YYYY-MM-DD".
 *
 * As tabelas também existem em `DDL` (abaixo): o schema é aplicado no primeiro
 * carregamento com `CREATE TABLE IF NOT EXISTS` e versionado em `app_meta.schema_version`.
 * Isso dispensa empacotar arquivos de migração do drizzle-kit no export estático.
 */

export const brokers = sqliteTable("brokers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
});

export const assets = sqliteTable("assets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ticker: text("ticker").notNull(),
  assetClass: text("asset_class").notNull(), // ACAO | FII | ETF | OPCAO | FUTURO | OUTRO
  multiplier: real("multiplier").notNull().default(1),
  brokerId: integer("broker_id").references(() => brokers.id),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
});

export const operations = sqliteTable(
  "operations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind").notNull(), // DETAILED | CONSOLIDATED
    tradeDate: text("trade_date").notNull(),
    entryDate: text("entry_date"),
    exitDate: text("exit_date"),
    brokerId: integer("broker_id").references(() => brokers.id),
    assetId: integer("asset_id").references(() => assets.id),
    assetClass: text("asset_class").notNull(),
    modality: text("modality").notNull(), // DAY_TRADE | SWING
    bucketCode: text("bucket_code").notNull(),
    side: text("side"), // LONG | SHORT
    quantity: real("quantity"),
    entryPrice: real("entry_price"),
    exitPrice: real("exit_price"),
    multiplier: real("multiplier").notNull().default(1),
    grossResultCents: integer("gross_result_cents").notNull(),
    feesCents: integer("fees_cents").notNull().default(0),
    salesCents: integer("sales_cents").notNull().default(0),
    irrfWithheldCents: integer("irrf_withheld_cents"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("operations_trade_date_idx").on(t.tradeDate),
    index("operations_bucket_idx").on(t.bucketCode),
    index("operations_date_modality_idx").on(t.tradeDate, t.modality),
  ],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const darfPayments = sqliteTable(
  "darf_payments",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    monthKey: text("month_key").notNull(), // YYYY-MM
    amountCents: integer("amount_cents").notNull(),
    paidAt: text("paid_at"), // YYYY-MM-DD
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.monthKey] })],
);

export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** Versão do schema — aumentar ao alterar o DDL. */
export const SCHEMA_VERSION = 1;

/** DDL aplicado no boot (idempotente). */
export const DDL = `
CREATE TABLE IF NOT EXISTS brokers (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  notes      TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS assets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ticker     TEXT NOT NULL,
  asset_class TEXT NOT NULL,
  multiplier REAL NOT NULL DEFAULT 1,
  broker_id  INTEGER REFERENCES brokers(id),
  notes      TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS operations (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  kind               TEXT NOT NULL CHECK (kind IN ('DETAILED','CONSOLIDATED')),
  trade_date         TEXT NOT NULL,
  entry_date         TEXT,
  exit_date          TEXT,
  broker_id          INTEGER REFERENCES brokers(id),
  asset_id           INTEGER REFERENCES assets(id),
  asset_class        TEXT NOT NULL,
  modality           TEXT NOT NULL CHECK (modality IN ('DAY_TRADE','SWING')),
  bucket_code        TEXT NOT NULL,
  side               TEXT CHECK (side IN ('LONG','SHORT')),
  quantity           REAL,
  entry_price        REAL,
  exit_price         REAL,
  multiplier         REAL NOT NULL DEFAULT 1,
  gross_result_cents INTEGER NOT NULL,
  fees_cents         INTEGER NOT NULL DEFAULT 0,
  sales_cents        INTEGER NOT NULL DEFAULT 0,
  irrf_withheld_cents INTEGER,
  notes              TEXT,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS operations_trade_date_idx ON operations(trade_date);
CREATE INDEX IF NOT EXISTS operations_bucket_idx ON operations(bucket_code);
CREATE INDEX IF NOT EXISTS operations_date_modality_idx ON operations(trade_date, modality);
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS darf_payments (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  month_key    TEXT NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL,
  paid_at      TEXT,
  notes        TEXT,
  created_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;
