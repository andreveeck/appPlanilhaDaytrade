"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { OperationForm } from "@/components/app/operation-form";
import { Money } from "@/components/app/money";
import { useAppData } from "@/components/providers/app-data";
import { useOperations } from "@/hooks/use-data";
import {
  createOperation,
  deleteOperation,
  type OperationRow,
} from "@/lib/db/repositories";

function innerYear(): number {
  return new Date().getFullYear();
}

function OperacoesInner() {
  const search = useSearchParams();
  const { refresh } = useAppData();
  const wantsNew = search.get("novo") === "1";
  const initialDate = search.get("date") ?? undefined;

  const [year, setYear] = useState(innerYear);
  const [month, setMonth] = useState<number | undefined>(undefined);
  const [modality, setModality] = useState<"ALL" | "DAY_TRADE" | "SWING">("ALL");
  const [editing, setEditing] = useState<OperationRow | null>(null);
  const [formOpen, setFormOpen] = useState(wantsNew);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

  const { operations } = useOperations(year, month);

  useEffect(() => {
    if (wantsNew) setFormOpen(true);
  }, [wantsNew]);

  useEffect(() => {
    if (initialDate) {
      setFormOpen(true);
      const y = Number.parseInt(initialDate.slice(0, 4), 10);
      if (!Number.isNaN(y)) setYear(y);
    }
  }, [initialDate]);

  const filtered = useMemo(() => {
    const rows = operations ?? [];
    return modality === "ALL" ? rows : rows.filter((r) => r.modality === modality);
  }, [operations, modality]);

  const totals = useMemo(() => {
    const result = filtered.reduce((s, r) => s + r.grossResultCents - r.feesCents, 0);
    const irrf = filtered.reduce((s, r) => s + (r.irrfWithheldCents ?? 0), 0);
    return { result, irrf, count: filtered.length };
  }, [filtered]);

  async function remove(id: number) {
    await deleteOperation(id);
    setConfirmDelete(null);
    refresh();
  }

  async function duplicate(row: OperationRow) {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = row;
    await createOperation(rest);
    refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Lançamentos</h1>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Resultado consolidado por dia — grade e apuração se atualizam sozinhas.
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setFormOpen((v) => !v)}>
          {formOpen ? "Fechar formulário" : "Novo lançamento"}
        </button>
      </div>

      {formOpen && (
        <OperationForm
          initialDate={initialDate}
          editing={editing}
          onSaved={() => {
            setEditing(null);
          }}
          onCancel={() => {
            setFormOpen(false);
            setEditing(null);
          }}
        />
      )}

      <div className="card p-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="field">
            <label htmlFor="year">Ano</label>
            <select id="year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {Array.from({ length: 5 }, (_, i) => innerYear() - 3 + i).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="month">Mês</label>
            <select
              id="month"
              value={month ?? ""}
              onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : undefined)}
            >
              <option value="">Todos</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {String(m).padStart(2, "0")}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="modality">Modalidade</label>
            <select
              id="modality"
              value={modality}
              onChange={(e) => setModality(e.target.value as typeof modality)}
            >
              <option value="ALL">Todas</option>
              <option value="DAY_TRADE">Day trade</option>
              <option value="SWING">Swing</option>
            </select>
          </div>
          <div className="ml-auto flex gap-4 text-xs" style={{ color: "var(--ink-muted)" }}>
            <span>
              {totals.count} lançamento{totals.count === 1 ? "" : "s"}
            </span>
            <span>IRRF total</span>
            <Money cents={totals.irrf} />
            <span>Resultado</span>
            <Money cents={totals.result} colored />
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Modalidade</th>
              <th>Grupo</th>
              <th className="!text-right">Resultado</th>
              <th className="!text-right">Custos</th>
              <th className="!text-right">IRRF</th>
              <th>Obs.</th>
              <th className="!text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center" style={{ color: "var(--ink-muted)" }}>
                  Nenhum lançamento em {year}
                  {month ? `/${String(month).padStart(2, "0")}` : ""}. Use{" "}
                  <strong>Novo lançamento</strong> ou a tecla <kbd className="rounded border px-1">N</kbd>.
                </td>
              </tr>
            )}
            {filtered.map((row) => (
              <tr key={row.id}>
                <td className="num !text-left">{row.tradeDate.split("-").reverse().join("/")}</td>
                <td>{row.modality === "DAY_TRADE" ? "Day trade" : "Swing"}</td>
                <td>
                  <span
                    className="rounded px-1.5 py-0.5 text-[11px]"
                    style={{ background: "var(--surface-3)", color: "var(--ink-muted)" }}
                  >
                    {row.bucketCode}
                  </span>
                </td>
                <td>
                  <Money cents={row.grossResultCents} colored />
                </td>
                <td>
                  <Money cents={row.feesCents} dashZero />
                </td>
                <td>
                  <Money cents={row.irrfWithheldCents ?? 0} dashZero />
                </td>
                <td className="max-w-[220px] truncate" style={{ color: "var(--ink-muted)" }}>
                  {row.notes ?? ""}
                </td>
                <td>
                  <div className="flex justify-end gap-1">
                    <button
                      className="btn btn-ghost"
                      title="Editar"
                      onClick={() => {
                        setEditing(row);
                        setFormOpen(true);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="btn btn-ghost"
                      title="Duplicar"
                      onClick={() => void duplicate(row)}
                    >
                      <Copy size={14} />
                    </button>
                    {confirmDelete === row.id ? (
                      <button className="btn btn-danger" onClick={() => void remove(row.id)}>
                        Confirmar
                      </button>
                    ) : (
                      <button
                        className="btn btn-ghost"
                        title="Excluir"
                        onClick={() => setConfirmDelete(row.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function OperacoesPage() {
  return (
    <Suspense fallback={<div className="text-sm">Carregando…</div>}>
      <OperacoesInner />
    </Suspense>
  );
}
