"use client";

/**
 * Repositórios de acesso a dados (Drizzle ORM + driver sql-js).
 * Todas as escritas chamam `touch()` para agendar a persistência no IndexedDB.
 */

import { and, desc, eq, gte, lt, lte } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { getDb, touch } from "./client";
import * as t from "./schema";
import type { AssetClass, BucketCode, Modality } from "@/lib/tax/types";

export type OperationKind = "DETAILED" | "CONSOLIDATED";

export interface OperationRow {
  id: number;
  kind: OperationKind;
  tradeDate: string;
  entryDate: string | null;
  exitDate: string | null;
  brokerId: number | null;
  assetId: number | null;
  assetClass: AssetClass;
  modality: Modality;
  bucketCode: BucketCode;
  side: "LONG" | "SHORT" | null;
  quantity: number | null;
  entryPrice: number | null;
  exitPrice: number | null;
  multiplier: number;
  grossResultCents: number;
  feesCents: number;
  salesCents: number;
  irrfWithheldCents: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type NewOperation = Omit<OperationRow, "id" | "createdAt" | "updatedAt">;

async function db() {
  const database = await getDb();
  return drizzle(database);
}

function nowIso(): string {
  return new Date().toISOString();
}

/* ------------------------------------------------------------------ operações */

export async function listOperations(filter?: {
  year?: number;
  month?: number;
  bucketCode?: BucketCode;
  modality?: Modality;
}): Promise<OperationRow[]> {
  const d = await db();
  const conditions = [];
  if (filter?.year !== undefined) {
    const y = filter.year;
    if (filter.month !== undefined) {
      const start = `${y}-${String(filter.month).padStart(2, "0")}-01`;
      const endDay = new Date(Date.UTC(y, filter.month, 0)).getUTCDate();
      const end = `${y}-${String(filter.month).padStart(2, "0")}-${String(endDay).padStart(2, "0")}`;
      conditions.push(gte(t.operations.tradeDate, start), lte(t.operations.tradeDate, end));
    } else {
      conditions.push(gte(t.operations.tradeDate, `${y}-01-01`), lte(t.operations.tradeDate, `${y}-12-31`));
    }
  }
  if (filter?.bucketCode) conditions.push(eq(t.operations.bucketCode, filter.bucketCode));
  if (filter?.modality) conditions.push(eq(t.operations.modality, filter.modality));

  const rows = await d
    .select()
    .from(t.operations)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(t.operations.tradeDate), desc(t.operations.id));
  return rows as OperationRow[];
}

/**
 * Operações anteriores a 1º de janeiro do ano informado, em ordem cronológica.
 * Usadas para derivar o estado acumulado inicial do exercício (ver `history.ts`).
 */
export async function listOperationsBeforeYear(year: number): Promise<OperationRow[]> {
  const d = await db();
  const rows = await d
    .select()
    .from(t.operations)
    .where(lt(t.operations.tradeDate, `${year}-01-01`))
    .orderBy(t.operations.tradeDate, t.operations.id);
  return rows as OperationRow[];
}

export async function getOperation(id: number): Promise<OperationRow | null> {
  const d = await db();
  const rows = await d.select().from(t.operations).where(eq(t.operations.id, id)).limit(1);
  return (rows[0] as OperationRow) ?? null;
}

export async function createOperation(input: NewOperation): Promise<number> {
  const d = await db();
  const stamp = nowIso();
  const rows = await d
    .insert(t.operations)
    .values({ ...input, createdAt: stamp, updatedAt: stamp })
    .returning({ id: t.operations.id });
  touch();
  return rows[0].id;
}

export async function updateOperation(id: number, input: Partial<NewOperation>): Promise<void> {
  const d = await db();
  await d.update(t.operations).set({ ...input, updatedAt: nowIso() }).where(eq(t.operations.id, id));
  touch();
}

export async function deleteOperation(id: number): Promise<void> {
  const d = await db();
  await d.delete(t.operations).where(eq(t.operations.id, id));
  touch();
}

/** Detecta conflito detalhado × consolidado na mesma data/bucket (PLANO §5.2). */
export async function hasKindConflict(
  tradeDate: string,
  bucketCode: BucketCode,
  kind: OperationKind,
  ignoreId?: number,
): Promise<boolean> {
  const d = await db();
  const rows = await d
    .select({ id: t.operations.id })
    .from(t.operations)
    .where(
      and(
        eq(t.operations.tradeDate, tradeDate),
        eq(t.operations.bucketCode, bucketCode),
        kind === "DETAILED" ? eq(t.operations.kind, "CONSOLIDATED") : eq(t.operations.kind, "DETAILED"),
      ),
    );
  return rows.some((r) => r.id !== ignoreId);
}

/* --------------------------------------------------------------- corretoras */

export interface BrokerRow {
  id: number;
  name: string;
  notes: string | null;
  createdAt: string;
}

export async function listBrokers(): Promise<BrokerRow[]> {
  const d = await db();
  return (await d.select().from(t.brokers).orderBy(t.brokers.name)) as BrokerRow[];
}

export async function createBroker(name: string, notes?: string): Promise<number> {
  const d = await db();
  const rows = await d
    .insert(t.brokers)
    .values({ name, notes: notes ?? null, createdAt: nowIso() })
    .returning({ id: t.brokers.id });
  touch();
  return rows[0].id;
}

export async function deleteBroker(id: number): Promise<void> {
  const d = await db();
  await d.delete(t.brokers).where(eq(t.brokers.id, id));
  touch();
}

/* ------------------------------------------------------------------- ativos */

export interface AssetRow {
  id: number;
  ticker: string;
  assetClass: AssetClass;
  multiplier: number;
  brokerId: number | null;
  notes: string | null;
  createdAt: string;
}

export async function listAssets(): Promise<AssetRow[]> {
  const d = await db();
  return (await d.select().from(t.assets).orderBy(t.assets.ticker)) as AssetRow[];
}

export async function createAsset(input: {
  ticker: string;
  assetClass: AssetClass;
  multiplier?: number;
  brokerId?: number | null;
  notes?: string;
}): Promise<number> {
  const d = await db();
  const rows = await d
    .insert(t.assets)
    .values({
      ticker: input.ticker.toUpperCase(),
      assetClass: input.assetClass,
      multiplier: input.multiplier ?? 1,
      brokerId: input.brokerId ?? null,
      notes: input.notes ?? null,
      createdAt: nowIso(),
    })
    .returning({ id: t.assets.id });
  touch();
  return rows[0].id;
}

export async function deleteAsset(id: number): Promise<void> {
  const d = await db();
  await d.delete(t.assets).where(eq(t.assets.id, id));
  touch();
}

/* --------------------------------------------------------------- configurações */

export async function getSetting(key: string): Promise<string | null> {
  const d = await db();
  const rows = await d.select().from(t.settings).where(eq(t.settings.key, key)).limit(1);
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const d = await db();
  await d.insert(t.settings).values({ key, value }).onConflictDoUpdate({ target: t.settings.key, set: { value } });
  touch();
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const d = await db();
  const rows = await d.select().from(t.settings);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/* --------------------------------------------------------------------- DARF */

export interface DarfPaymentRow {
  id: number;
  monthKey: string;
  amountCents: number;
  paidAt: string | null;
  notes: string | null;
  createdAt: string;
}

export async function listDarfPayments(): Promise<DarfPaymentRow[]> {
  const d = await db();
  return (await d.select().from(t.darfPayments).orderBy(desc(t.darfPayments.monthKey))) as DarfPaymentRow[];
}

export async function upsertDarfPayment(input: {
  monthKey: string;
  amountCents: number;
  paidAt?: string | null;
  notes?: string | null;
}): Promise<void> {
  const d = await db();
  await d
    .insert(t.darfPayments)
    .values({
      monthKey: input.monthKey,
      amountCents: input.amountCents,
      paidAt: input.paidAt ?? null,
      notes: input.notes ?? null,
      createdAt: nowIso(),
    })
    .onConflictDoUpdate({
      target: t.darfPayments.monthKey,
      set: {
        amountCents: input.amountCents,
        paidAt: input.paidAt ?? null,
        notes: input.notes ?? null,
      },
    });
  touch();
}

export async function deleteDarfPayment(monthKey: string): Promise<void> {
  const d = await db();
  await d.delete(t.darfPayments).where(eq(t.darfPayments.monthKey, monthKey));
  touch();
}

/* ---------------------------------------------------------------- conjunto */

/** Carrega tudo o que a apuração precisa (operações + pagamentos). */
export async function loadTaxData(year: number): Promise<{
  operations: OperationRow[];
  payments: DarfPaymentRow[];
}> {
  const [operations, payments] = await Promise.all([listOperations({ year }), listDarfPayments()]);
  return { operations, payments };
}
