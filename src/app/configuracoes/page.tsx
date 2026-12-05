"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, HardDriveDownload, Trash2, Upload } from "lucide-react";
import { useAppData } from "@/components/providers/app-data";
import {
  createAsset,
  createBroker,
  deleteAsset,
  deleteBroker,
  getAllSettings,
  listAssets,
  listBrokers,
  setSetting,
  type AssetRow,
  type BrokerRow,
} from "@/lib/db/repositories";
import { exportDbBytes, importDbBytes, wipeAll } from "@/lib/db/client";
import { exportJsonText, restoreJsonBackup, APP_NAME } from "@/lib/backup/json";
import { defaultRules } from "@/lib/tax/rules";
import { getTaxRulesForYear, saveTaxRulesForYear } from "@/lib/tax/tax-settings";
import type { BucketCode, TaxRule } from "@/lib/tax/types";

function todayFileDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function download(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-4">
      <h2 className="mb-3 text-sm font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function ConfiguracoesPage() {
  const { refresh } = useAppData();
  const currentYear = new Date().getFullYear();

  const [brokers, setBrokers] = useState<BrokerRow[]>([]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [newBroker, setNewBroker] = useState("");
  const [newAsset, setNewAsset] = useState<{ ticker: string; assetClass: string }>({
    ticker: "",
    assetClass: "ACAO",
  });
  const [rules, setRules] = useState<Record<BucketCode, TaxRule>>(defaultRules());
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [b, a, r, settings] = await Promise.all([
      listBrokers(),
      listAssets(),
      getTaxRulesForYear(currentYear),
      getAllSettings(),
    ]);
    setBrokers(b);
    setAssets(a);
    setRules(r);
    setLastBackup(settings["last_backup_at"] ?? null);
  }, [currentYear]);

  useEffect(() => {
    reload().catch(() => setError("Falha ao carregar configurações."));
  }, [reload]);

  async function exportDb() {
    setBusy(true);
    setError(null);
    try {
      const bytes = await exportDbBytes();
      download(`backup-${APP_NAME}-${todayFileDate()}.db`, new Blob([bytes as BlobPart]));
      await setSetting("last_backup_at", new Date().toISOString());
      setLastBackup(new Date().toISOString());
      setMessage("Backup .db exportado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao exportar.");
    } finally {
      setBusy(false);
    }
  }

  async function exportJson() {
    setBusy(true);
    setError(null);
    try {
      const text = await exportJsonText();
      download(
        `backup-${APP_NAME}-${todayFileDate()}.json`,
        new Blob([text], { type: "application/json" }),
      );
      await setSetting("last_backup_at", new Date().toISOString());
      setLastBackup(new Date().toISOString());
      setMessage("Backup .json exportado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao exportar JSON.");
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File) {
    if (
      !window.confirm("Isso irá substituir todos os dados atuais pelo conteúdo do backup. Deseja continuar?")
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(await file.text()) as unknown;
        const { restored } = await restoreJsonBackup(parsed);
        refresh();
        await reload();
        setMessage(`Backup .json restaurado (${restored} operações).`);
        return;
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      await importDbBytes(bytes);
      refresh();
      await reload();
      setMessage("Backup .db restaurado com sucesso. Dados atuais substituídos.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao importar o backup.");
    } finally {
      setBusy(false);
    }
  }

  async function wipe() {
    const first = window.confirm(
      "Isso irá APAGAR TODOS OS DADOS deste navegador (lançamentos, corretoras, ativos e configurações). Deseja continuar?",
    );
    if (!first) return;
    const second = window.prompt('Digite "APAGAR" para confirmar:');
    if (second !== "APAGAR") return;
    await wipeAll();
    refresh();
    await reload();
    setMessage("Todos os dados foram apagados.");
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-lg font-bold">Configurações</h1>
        <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
          Dados 100% locais. Backup é a única proteção contra limpeza do navegador.
        </p>
      </div>

      {message && (
        <div
          className="rounded-lg px-3 py-2 text-xs"
          style={{ background: "color-mix(in srgb, var(--profit) 15%, transparent)", color: "var(--profit)" }}
        >
          {message}
        </div>
      )}
      {error && (
        <div
          className="rounded-lg px-3 py-2 text-xs"
          style={{ background: "color-mix(in srgb, var(--loss) 15%, transparent)", color: "var(--loss)" }}
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Corretoras">
          <div className="mb-3 flex gap-2">
            <input
              className="flex-1 rounded-lg border px-2 py-1.5 text-sm"
              style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
              placeholder="nome da corretora"
              value={newBroker}
              onChange={(e) => setNewBroker(e.target.value)}
            />
            <button
              className="btn"
              disabled={!newBroker.trim()}
              onClick={async () => {
                await createBroker(newBroker.trim());
                setNewBroker("");
                await reload();
                refresh();
              }}
            >
              Adicionar
            </button>
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {brokers.length === 0 && (
              <li style={{ color: "var(--ink-muted)" }}>Nenhuma corretora cadastrada.</li>
            )}
            {brokers.map((b) => (
              <li key={b.id} className="flex items-center justify-between border-b pb-1" style={{ borderColor: "var(--line)" }}>
                {b.name}
                <button
                  className="btn btn-ghost"
                  onClick={async () => {
                    await deleteBroker(b.id);
                    await reload();
                    refresh();
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Ativos">
          <div className="mb-3 flex gap-2">
            <input
              className="w-24 rounded-lg border px-2 py-1.5 text-sm uppercase"
              style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
              placeholder="PETR4"
              value={newAsset.ticker}
              onChange={(e) => setNewAsset((s) => ({ ...s, ticker: e.target.value }))}
            />
            <select
              className="rounded-lg border px-2 py-1.5 text-sm"
              style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
              value={newAsset.assetClass}
              onChange={(e) => setNewAsset((s) => ({ ...s, assetClass: e.target.value }))}
            >
              <option value="ACAO">Ações</option>
              <option value="FII">FII</option>
              <option value="ETF">ETF</option>
              <option value="OPCAO">Opções</option>
              <option value="FUTURO">Futuros</option>
            </select>
            <button
              className="btn"
              disabled={!newAsset.ticker.trim()}
              onClick={async () => {
                await createAsset({
                  ticker: newAsset.ticker.trim(),
                  assetClass: newAsset.assetClass as never,
                });
                setNewAsset({ ticker: "", assetClass: "ACAO" });
                await reload();
                refresh();
              }}
            >
              Adicionar
            </button>
          </div>
          <ul className="flex flex-col gap-1 text-sm">
            {assets.length === 0 && <li style={{ color: "var(--ink-muted)" }}>Nenhum ativo cadastrado.</li>}
            {assets.map((a) => (
              <li key={a.id} className="flex items-center justify-between border-b pb-1" style={{ borderColor: "var(--line)" }}>
                <span>
                  <strong>{a.ticker}</strong>{" "}
                  <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
                    {a.assetClass}
                  </span>
                </span>
                <button
                  className="btn btn-ghost"
                  onClick={async () => {
                    await deleteAsset(a.id);
                    await reload();
                    refresh();
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card title={`Alíquotas e parâmetros (${currentYear})`}>
          <div className="flex flex-col gap-3">
            {(Object.keys(rules) as BucketCode[]).map((code) => {
              const rule = rules[code];
              return (
                <div key={code} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 text-sm">
                  <div>
                    <div className="font-medium">{rule.label}</div>
                    <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      {code}
                      {rule.exemptionCents !== null ? " · isenção mensal de R$ 20.000,00" : ""}
                    </div>
                  </div>
                  <label className="flex items-center gap-1 text-xs" style={{ color: "var(--ink-muted)" }}>
                    alíquota %
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      className="w-20 rounded border px-1.5 py-1"
                      style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
                      value={String(rule.rate * 100)}
                      onChange={(e) => {
                        const rate = Number(e.target.value) / 100;
                        setRules((s) => ({ ...s, [code]: { ...rule, rate } }));
                      }}
                    />
                  </label>
                </div>
              );
            })}
            <button
              className="btn btn-primary"
              onClick={async () => {
                await saveTaxRulesForYear(currentYear, rules);
                refresh();
                setMessage(`Alíquotas de ${currentYear} salvas.`);
              }}
            >
              Salvar alíquotas
            </button>
            <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              Guardadas por ano no banco: atualizar a lei não exige recompilar o app.
            </p>
          </div>
        </Card>

        <Card title="Backup e restauração">
          <div className="flex flex-col gap-2">
            <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
              Último backup:{" "}
              {lastBackup ? new Date(lastBackup).toLocaleString("pt-BR") : "nunca"}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => void exportDb()} disabled={busy}>
                <Download size={14} /> Exportar .db
              </button>
              <button className="btn" onClick={() => void exportJson()} disabled={busy}>
                <Download size={14} /> Exportar .json
              </button>
              <label className="btn cursor-pointer">
                <HardDriveDownload size={14} /> Importar backup
                <input
                  type="file"
                  accept=".db,.sqlite,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void importFile(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
              O arquivo <strong>.db</strong> restaura o banco SQLite completo; o{" "}
              <strong>.json</strong> traz as tabelas em texto legível. Ambos validam o conteúdo
              antes de substituir os dados, e a importação pede confirmação. Nome padrão:{" "}
              <code>backup-{APP_NAME}-{todayFileDate()}.db</code>.
            </p>
          </div>
        </Card>
      </div>

      <section className="card p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: "var(--loss)" }}>
          <AlertTriangle size={15} /> Zona de perigo
        </h2>
        <p className="mb-3 text-xs" style={{ color: "var(--ink-muted)" }}>
          Apaga definitivamente lançamentos, cadastros e configurações deste navegador. Exporte um
          backup antes.
        </p>
        <button className="btn btn-danger" onClick={() => void wipe()} disabled={busy}>
          <Trash2 size={14} /> Apagar todos os dados
        </button>
      </section>
    </div>
  );
}
