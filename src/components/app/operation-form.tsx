"use client";

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { Save, X } from "lucide-react";
import { useAppData } from "@/components/providers/app-data";
import {
  createBroker,
  createOperation,
  listBrokers,
  updateOperation,
  type OperationRow,
} from "@/lib/db/repositories";
import { formatBRL, hasNoDigits, parseBRLToCents } from "@/lib/format/money";
import { resolveBucket } from "@/lib/tax/rules";
import type { AssetClass, Modality } from "@/lib/tax/types";
import { Money } from "./money";

const schema = z.object({
  tradeDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data obrigatória (AAAA-MM-DD)"),
  modality: z.enum(["DAY_TRADE", "SWING"]),
  assetClass: z.enum(["ACAO", "FII", "ETF", "OPCAO", "FUTURO", "OUTRO"]),
  gross: z.string().min(1, "Informe o resultado do dia (use − para prejuízo)"),
  fees: z.string().optional(),
  sales: z.string().optional(),
  irrf: z.string().optional(),
  notes: z.string().max(500, "Máximo de 500 caracteres").optional(),
  brokerId: z.number().int().nullable().optional(),
});

type FormState = z.input<typeof schema>;

const CLASSES: Array<{ value: AssetClass; label: string }> = [
  { value: "ACAO", label: "Ações" },
  { value: "FII", label: "FII" },
  { value: "ETF", label: "ETF" },
  { value: "OPCAO", label: "Opções" },
  { value: "FUTURO", label: "Futuros" },
  { value: "OUTRO", label: "Outro" },
];

const AMOUNT_HINT = "use 1.234,56, ponto ou vírgula decimal e − para negativo";

/** Campos que podem receber a marca de erro inline. */
type FieldKey = "tradeDate" | "gross" | "fees" | "sales" | "irrf" | "notes";

interface FormError {
  /** Campo que originou o erro; null = mensagem só na faixa do topo. */
  field: FieldKey | null;
  /** Rótulo usado na faixa do topo (o inline mostra só `message`). */
  label: string | null;
  message: string;
}

interface Amounts {
  grossCents: number;
  feesCents: number;
  salesCents: number;
  irrfCents: number | null;
}

/**
 * Lê os valores monetários sem conversão silenciosa: texto inválido ("abc", um
 * sinal solto, três casas decimais) vira erro no próprio campo em vez de
 * R$ 0,00. Quando há erro, `amounts` é null e nada deve ser salvo.
 */
function readAmounts(
  form: FormState,
  salesRelevant: boolean,
): { errors: FormError[]; amounts: Amounts | null } {
  const errors: FormError[] = [];

  function cents(
    field: FieldKey,
    label: string,
    raw: string | undefined,
    required: boolean,
  ): number {
    const text = (raw ?? "").trim();
    if (!text) {
      if (required) errors.push({ field, label, message: "Campo obrigatório." });
      return 0;
    }
    const value = parseBRLToCents(text);
    if (value === null) {
      // Sinal solto ("−") não é erro de sintaxe: só falta o número. Repetir o
      // caractere na dica ("… e − para negativo") ficava confuso.
      errors.push({
        field,
        label,
        message: hasNoDigits(text)
          ? "Falta o número — informe o valor depois do sinal (ex.: −57,92)."
          : `“${text}” não é um valor válido — ${AMOUNT_HINT}.`,
      });
      return 0;
    }
    return value;
  }

  const grossCents = cents("gross", "Resultado", form.gross, true);
  const feesCents = cents("fees", "Custos", form.fees, false);
  const salesCents = salesRelevant ? cents("sales", "Vendas do mês", form.sales, false) : 0;
  const irrfText = (form.irrf ?? "").trim();
  const irrfCents = irrfText ? cents("irrf", "IRRF retido", form.irrf, false) : null;

  if (feesCents < 0) {
    errors.push({ field: "fees", label: "Custos", message: "Não pode ser negativo." });
  }
  if (salesCents < 0) {
    errors.push({ field: "sales", label: "Vendas do mês", message: "Não pode ser negativo." });
  }
  if ((irrfCents ?? 0) < 0) {
    errors.push({ field: "irrf", label: "IRRF retido", message: "Não pode ser negativo." });
  }

  if (errors.length > 0) return { errors, amounts: null };
  return { errors, amounts: { grossCents, feesCents, salesCents, irrfCents } };
}

function asFieldKey(path: PropertyKey | undefined): FieldKey | null {
  const key = typeof path === "string" ? path : typeof path === "number" ? String(path) : "";
  return key === "tradeDate" || key === "gross" || key === "fees" || key === "sales" ||
    key === "irrf" || key === "notes"
    ? key
    : null;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface Props {
  initialDate?: string;
  editing?: OperationRow | null;
  onSaved?: () => void;
  onCancel?: () => void;
}

export function OperationForm({ initialDate, editing, onSaved, onCancel }: Props) {
  const { refresh } = useAppData();
  const [errors, setErrors] = useState<FormError[]>([]);
  const [saving, setSaving] = useState(false);
  const [brokers, setBrokers] = useState<Array<{ id: number; name: string }>>([]);
  const [showBroker, setShowBroker] = useState(false);

  const [form, setForm] = useState<FormState>(() => ({
    tradeDate: editing?.tradeDate ?? initialDate ?? todayIso(),
    modality: (editing?.modality as Modality) ?? "DAY_TRADE",
    assetClass: (editing?.assetClass as AssetClass) ?? "ACAO",
    gross: editing ? (editing.grossResultCents / 100).toFixed(2).replace(".", ",") : "",
    fees: editing && editing.feesCents ? (editing.feesCents / 100).toFixed(2).replace(".", ",") : "",
    sales: editing && editing.salesCents ? (editing.salesCents / 100).toFixed(2).replace(".", ",") : "",
    irrf:
      editing && editing.irrfWithheldCents !== null
        ? (editing.irrfWithheldCents / 100).toFixed(2).replace(".", ",")
        : "",
    notes: editing?.notes ?? "",
    brokerId: editing?.brokerId ?? null,
  }));

  useEffect(() => {
    listBrokers()
      .then((rows) => setBrokers(rows))
      .catch(() => setBrokers([]));
  }, []);

  useEffect(() => {
    if (initialDate && !editing) setForm((f) => ({ ...f, tradeDate: initialDate }));
  }, [initialDate, editing]);

  const bucket = useMemo(
    () => resolveBucket(form.modality as Modality, form.assetClass as AssetClass),
    [form.modality, form.assetClass],
  );

  const needsSales = form.modality === "SWING" && form.assetClass === "ACAO";
  // Prévia das vendas no rodapé: fica oculta enquanto o texto não for um valor válido.
  const salesPreview = needsSales ? parseBRLToCents(String(form.sales ?? "")) : null;

  const fieldErrors = useMemo(() => {
    const map = new Map<FieldKey, string[]>();
    for (const e of errors) {
      if (!e.field) continue;
      map.set(e.field, [...(map.get(e.field) ?? []), e.message]);
    }
    return map;
  }, [errors]);

  function errorFor(key: FieldKey): string | null {
    const list = fieldErrors.get(key);
    return list && list.length > 0 ? list.join(" ") : null;
  }

  function fieldClass(key: FieldKey): string {
    return errorFor(key) ? "field invalid" : "field";
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors([]);
    const parsed = schema.safeParse(form);
    if (!parsed.success) {
      setErrors(
        parsed.error.issues.map((i) => ({
          field: asFieldKey(i.path[0]),
          label: null,
          message: i.message,
        })),
      );
      return;
    }

    const { errors: amountErrors, amounts } = readAmounts(form, needsSales);
    if (!amounts) {
      setErrors(amountErrors);
      return;
    }
    const { grossCents, feesCents, salesCents, irrfCents } = amounts;

    setSaving(true);
    try {
      const payload = {
        kind: "CONSOLIDATED" as const,
        tradeDate: parsed.data.tradeDate,
        entryDate: null,
        exitDate: null,
        brokerId: form.brokerId ?? null,
        assetId: editing?.assetId ?? null,
        assetClass: parsed.data.assetClass,
        modality: parsed.data.modality,
        bucketCode: bucket,
        side: editing?.side ?? null,
        quantity: editing?.quantity ?? null,
        entryPrice: editing?.entryPrice ?? null,
        exitPrice: editing?.exitPrice ?? null,
        multiplier: editing?.multiplier ?? 1,
        grossResultCents: grossCents,
        feesCents,
        salesCents,
        irrfWithheldCents: irrfCents,
        notes: (form.notes ?? "").trim() || null,
      };

      if (editing) await updateOperation(editing.id, payload);
      else await createOperation(payload);

      refresh();
      onSaved?.();
      if (!editing) {
        setForm((f) => ({ ...f, gross: "", fees: "", sales: "", irrf: "", notes: "" }));
      }
    } catch (err) {
      setErrors([
        {
          field: null,
          label: null,
          message: err instanceof Error ? err.message : "Falha ao salvar o lançamento.",
        },
      ]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="card flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold">
          {editing ? "Editar lançamento" : "Novo lançamento"}
          <span className="ml-2 text-[11px] font-normal" style={{ color: "var(--ink-muted)" }}>
            modo rápido (resultado consolidado do dia)
          </span>
        </h2>
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} aria-label="Cancelar">
            <X size={15} />
          </button>
        )}
      </div>

      {errors.length > 0 && (
        <ul
          className="rounded-lg px-3 py-2 text-xs"
          style={{ background: "color-mix(in srgb, var(--loss) 15%, transparent)", color: "var(--loss)" }}
        >
          {errors.map((e, i) => (
            <li key={`${e.field ?? "geral"}-${i}`}>
              • {e.label ? `${e.label}: ` : ""}
              {e.message}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className={fieldClass("tradeDate")}>
          <label htmlFor="tradeDate">Data</label>
          <input
            id="tradeDate"
            type="date"
            value={String(form.tradeDate ?? "")}
            onChange={(e) => set("tradeDate", e.target.value)}
            aria-invalid={errorFor("tradeDate") ? true : undefined}
            aria-describedby={errorFor("tradeDate") ? "tradeDate-error" : undefined}
            required
          />
          {errorFor("tradeDate") && (
            <p id="tradeDate-error" className="field-error">
              {errorFor("tradeDate")}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="modality">Modalidade</label>
          <select
            id="modality"
            value={form.modality}
            onChange={(e) => set("modality", e.target.value as Modality)}
          >
            <option value="DAY_TRADE">Day trade (20%)</option>
            <option value="SWING">Swing trade</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="assetClass">Classe do ativo</label>
          <select
            id="assetClass"
            value={form.assetClass}
            onChange={(e) => set("assetClass", e.target.value as AssetClass)}
          >
            {CLASSES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className={fieldClass("gross")}>
          <label htmlFor="gross">Resultado (R$)</label>
          <input
            id="gross"
            inputMode="decimal"
            placeholder="ex.: 143,00 ou -57,92"
            value={String(form.gross ?? "")}
            onChange={(e) => set("gross", e.target.value)}
            className="num !text-left"
            aria-invalid={errorFor("gross") ? true : undefined}
            aria-describedby={errorFor("gross") ? "gross-error" : undefined}
            required
          />
          {errorFor("gross") && (
            <p id="gross-error" className="field-error">
              {errorFor("gross")}
            </p>
          )}
        </div>

        <div className={fieldClass("fees")}>
          <label htmlFor="fees">Custos (R$)</label>
          <input
            id="fees"
            inputMode="decimal"
            placeholder="corretagem, emolumentos…"
            value={String(form.fees ?? "")}
            onChange={(e) => set("fees", e.target.value)}
            className="num !text-left"
            aria-invalid={errorFor("fees") ? true : undefined}
            aria-describedby={errorFor("fees") ? "fees-error" : undefined}
          />
          {errorFor("fees") && (
            <p id="fees-error" className="field-error">
              {errorFor("fees")}
            </p>
          )}
        </div>

        <div className={fieldClass("irrf")}>
          <label htmlFor="irrf">IRRF retido (R$)</label>
          <input
            id="irrf"
            inputMode="decimal"
            placeholder="1% no day trade"
            value={String(form.irrf ?? "")}
            onChange={(e) => set("irrf", e.target.value)}
            className="num !text-left"
            aria-invalid={errorFor("irrf") ? true : undefined}
            aria-describedby={errorFor("irrf") ? "irrf-error" : undefined}
          />
          {errorFor("irrf") && (
            <p id="irrf-error" className="field-error">
              {errorFor("irrf")}
            </p>
          )}
        </div>

        {needsSales && (
          <div className={fieldClass("sales")}>
            <label htmlFor="sales">Vendas do mês (R$) — define a isenção de R$ 20.000</label>
            <input
              id="sales"
              inputMode="decimal"
              placeholder="total vendido em ações à vista"
              value={String(form.sales ?? "")}
              onChange={(e) => set("sales", e.target.value)}
              className="num !text-left"
              aria-invalid={errorFor("sales") ? true : undefined}
              aria-describedby={errorFor("sales") ? "sales-error" : undefined}
            />
            {errorFor("sales") && (
              <p id="sales-error" className="field-error">
                {errorFor("sales")}
              </p>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor="broker">Corretora (opcional)</label>
          <select
            id="broker"
            value={form.brokerId ? String(form.brokerId) : ""}
            onChange={(e) => set("brokerId", e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">— sem corretora —</option>
            {brokers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className={`${fieldClass("notes")} sm:col-span-2 lg:col-span-3`}>
          <label htmlFor="notes">Observação</label>
          <input
            id="notes"
            maxLength={500}
            placeholder="setup, ativo, contrato…"
            value={String(form.notes ?? "")}
            onChange={(e) => set("notes", e.target.value)}
            aria-invalid={errorFor("notes") ? true : undefined}
            aria-describedby={errorFor("notes") ? "notes-error" : undefined}
          />
          {errorFor("notes") && (
            <p id="notes-error" className="field-error">
              {errorFor("notes")}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
          Grupo tributário: <strong>{bucket.replace("_", " ")}</strong>
          {salesPreview !== null ? (
            <>
              {" "}
              · vendas <Money cents={salesPreview} className="inline" />
            </>
          ) : null}
        </div>
        <div className="flex gap-2">
          {brokers.length === 0 && (
            <button type="button" className="btn" onClick={() => setShowBroker((v) => !v)}>
              + corretora
            </button>
          )}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={15} />
            {saving ? "Salvando…" : editing ? "Salvar alterações" : "Salvar"}
          </button>
        </div>
      </div>

      {showBroker && (
        <QuickBroker
          onCreated={async (id, name) => {
            set("brokerId", id);
            setBrokers((b) => [...b, { id, name }]);
            setShowBroker(false);
          }}
        />
      )}

      <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
        Prejuízo do dia reduz a base do mês; custos também são deduzidos. O DARF (6015) vence no
        último dia útil do mês seguinte.
      </div>
    </form>
  );
}

function QuickBroker({ onCreated }: { onCreated: (id: number, name: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex items-end gap-2">
      <div className="field flex-1">
        <label htmlFor="newBroker">Nova corretora</label>
        <input
          id="newBroker"
          value={name}
          placeholder="ex.: Clear"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <button
        type="button"
        className="btn"
        disabled={busy || !name.trim()}
        onClick={async () => {
          setBusy(true);
          try {
            const id = await createBroker(name.trim());
            onCreated(id, name.trim());
            setName("");
          } finally {
            setBusy(false);
          }
        }}
      >
        Criar
      </button>
    </div>
  );
}
