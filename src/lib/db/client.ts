"use client";

/**
 * Cliente SQLite WASM (sql.js) com persistência no IndexedDB.
 *
 * - O banco inteiro fica em memória (uso pessoal: tamanho irrelevante).
 * - Cada escrita agenda um save com debounce (~500 ms) e flush em
 *   visibilitychange / beforeunload (PLANO-PROJETO §4.3.1).
 * - Nenhum dado sai do navegador.
 */

import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { del, get, set } from "idb-keyval";
import { DDL, SCHEMA_VERSION } from "./schema";

const DB_KEY = "daytrade-darf/sqlite-db";
const SCHEMA_KEY = "daytrade-darf/schema-version";
const SAVE_DEBOUNCE_MS = 500;

let SQL: SqlJsStatic | null = null;
let db: Database | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let persistError: Error | null = null;
let initialized: Promise<Database> | null = null;
let wasmLocator: ((file: string) => string) | null = null;

/**
 * Permite apontar de onde carregar o sql-wasm.wasm (usado nos testes,
 * onde não existe o servidor estático de `public/`).
 */
export function setWasmLocator(fn: (file: string) => string): void {
  wasmLocator = fn;
}

function locateFile(file: string): string {
  if (wasmLocator) return wasmLocator(file);
  // Copiado para public/ no build (ver scripts/copy-wasm).
  return `/${file}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

async function loadBytes(): Promise<Uint8Array | undefined> {
  try {
    return await get<Uint8Array>(DB_KEY);
  } catch {
    return undefined;
  }
}

async function migrate(database: Database): Promise<void> {
  database.run(DDL);

  let version = 0;
  try {
    const result = database.exec("SELECT value FROM app_meta WHERE key = 'schema_version'");
    version = result[0]?.values[0]?.[0] ? Number(result[0].values[0][0]) : 0;
  } catch {
    version = 0;
  }

  if (version < SCHEMA_VERSION) {
    const stmt = database.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('schema_version', ?)",
    );
    stmt.run([String(SCHEMA_VERSION)]);
    stmt.free();
  }

  // Registro de metadados básicos.
  const hasCreated = database.exec("SELECT value FROM app_meta WHERE key = 'created_at'");
  if (hasCreated.length === 0) {
    const stmt = database.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('created_at', ?)",
    );
    stmt.run([nowIso()]);
    stmt.free();
  }
}

async function persist(): Promise<void> {
  if (!db) return;
  try {
    const data = db.export();
    await set(DB_KEY, data.buffer instanceof ArrayBuffer ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : data);
    await set(SCHEMA_KEY, String(SCHEMA_VERSION));
    persistError = null;
  } catch (err) {
    persistError = err instanceof Error ? err : new Error(String(err));
    console.error("[db] falha ao persistir no IndexedDB", err);
  }
}

function schedulePersist(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persist();
  }, SAVE_DEBOUNCE_MS);
}

function attachLifecycleHooks(): void {
  if (typeof window === "undefined") return;
  const flush = () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
      void persist();
    }
  };
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("beforeunload", flush);
  window.addEventListener("pagehide", flush);
}

async function bootstrap(): Promise<Database> {
  if (!SQL) {
    SQL = await initSqlJs({ locateFile });
  }

  const bytes = await loadBytes();
  const database = bytes && bytes.byteLength > 0 ? new SQL.Database(bytes) : new SQL.Database();
  await migrate(database);
  attachLifecycleHooks();
  return database;
}

/** Inicializa (uma única vez) e retorna o banco pronto. */
export function getDb(): Promise<Database> {
  if (!initialized) {
    initialized = bootstrap().then((database) => {
      db = database;
      return database;
    });
  }
  return initialized;
}

/** Banco já inicializado (ou null antes do primeiro getDb). */
export function getDbSync(): Database | null {
  return db;
}

/** Executa SQL crudo e agenda a persistência. */
export async function run(sql: string, params: unknown[] = []): Promise<void> {
  const database = await getDb();
  database.run(sql, params as never);
  schedulePersist();
}

/** Consulta em lote. */
export async function all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const database = await getDb();
  const stmt = database.prepare(sql);
  stmt.bind(params as never);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

/** Primeira linha ou null. */
export async function first<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await all<T>(sql, params);
  return rows[0] ?? null;
}

/** Executa várias escritas em lote, com um único agendamento de persistência. */
export async function writeBatch(statements: Array<{ sql: string; params?: unknown[] }>): Promise<void> {
  const database = await getDb();
  database.run("BEGIN");
  try {
    for (const s of statements) database.run(s.sql, (s.params ?? []) as never);
    database.run("COMMIT");
  } catch (err) {
    database.run("ROLLBACK");
    throw err;
  }
  schedulePersist();
}

/** Força a gravação imediata no IndexedDB. */
export async function flush(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  await persist();
}

/** Marca o banco como sujo (após escritas feitas via Drizzle) e agenda o save. */
export function touch(): void {
  schedulePersist();
}

/** Exporta o arquivo .db completo. */
export async function exportDbBytes(): Promise<Uint8Array> {
  const database = await getDb();
  return database.export();
}

/**
 * Importa um arquivo .db válido, substituindo os dados atuais.
 * Valida a assinatura SQLite antes de sobrescrever (STACK-BASE §7.1).
 */
export async function importDbBytes(bytes: Uint8Array): Promise<void> {
  const signature = new TextDecoder().decode(bytes.slice(0, 16));
  if (!signature.startsWith("SQLite format 3")) {
    throw new Error("Arquivo inválido: não é um banco SQLite (.db) reconhecível.");
  }

  if (db) {
    db.close();
    db = null;
    initialized = null;
  }
  await set(DB_KEY, bytes);
  await set(SCHEMA_KEY, String(SCHEMA_VERSION));
  await getDb();
}

/** Apaga todos os dados (zona de perigo). */
export async function wipeAll(): Promise<void> {
  if (db) {
    db.close();
    db = null;
  }
  initialized = null;
  await del(DB_KEY);
  await del(SCHEMA_KEY);
  await getDb();
}

/** Última persistência bem-sucedida (exibida em Configurações). */
export function getPersistError(): Error | null {
  return persistError;
}
