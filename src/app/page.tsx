"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Calculator, Plus, TrendingDown } from "lucide-react";
import {
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Money } from "@/components/app/money";
import { useMonthlySummary, useApuracao, useOperations } from "@/hooks/use-data";
import { totalAccumulatedLoss } from "@/lib/tax/engine";
import { formatBRL } from "@/lib/format/money";

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function Card({
  title,
  children,
  hint,
}: {
  title: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="card p-4">
      <div className="text-[11px] uppercase tracking-wide" style={{ color: "var(--ink-muted)" }}>
        {title}
      </div>
      <div className="mt-1 text-xl font-bold">{children}</div>
      {hint && (
        <div className="mt-1 text-[11px]" style={{ color: "var(--ink-muted)" }}>
          {hint}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);

  const { months, totalResultCents } = useMonthlySummary(year);
  const { result } = useApuracao(year);
  const { operations } = useOperations(year);

  const currentMonth = new Date().getMonth() + 1;
  const darfMes =
    year === currentYear ? (result?.months.find((m) => m.month === currentMonth)?.darfCents ?? 0) : 0;
  const darfAno = (result?.months ?? []).reduce((s, m) => s + m.darfCents, 0);
  const prejuizo = totalAccumulatedLoss(result?.carryOut ?? {});

  const curve = useMemo(() => {
    const rows = [...(operations ?? [])].sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));
    let acc = 0;
    return rows.map((r) => {
      acc += r.grossResultCents - r.feesCents;
      return { date: r.tradeDate.slice(5).replace("-", "/"), value: acc / 100 };
    });
  }, [operations]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Dashboard</h1>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Tudo calculado localmente — nada sai do seu navegador.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Ano"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-lg border px-2 py-1.5 text-sm"
            style={{ background: "var(--surface-3)", borderColor: "var(--line)", color: "var(--ink)" }}
          >
            {Array.from({ length: 5 }, (_, i) => currentYear - 3 + i).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <Link href="/operacoes?novo=1" className="btn btn-primary">
            <Plus size={15} />
            Novo lançamento
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card title={`Resultado de ${year}`} hint="líquido de custos">
          <Money cents={totalResultCents} colored />
        </Card>
        <Card
          title={year === currentYear ? "DARF do mês" : "DARF do ano"}
          hint="código 6015 · vence no mês seguinte"
        >
          <Money cents={year === currentYear ? darfMes : darfAno} colored={false} />
        </Card>
        <Card title="Prejuízo a compensar" hint="somatório dos grupos tributários">
          <span style={{ color: prejuizo > 0 ? "var(--loss)" : "var(--ink)" }}>
            <Money cents={prejuizo} />
          </span>
        </Card>
        <Card title="Lançamentos" hint="no ano selecionado">
          <span className="num !text-left">{operations?.length ?? "—"}</span>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Grade mensal</h2>
            <Link href="/calendario" className="text-xs" style={{ color: "var(--brand)" }}>
              ver calendário <ArrowUpRight size={12} className="inline" />
            </Link>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Mês</th>
                <th className="!text-right">Resultado</th>
                <th className="!text-right">DARF</th>
                <th className="!text-right">Líquido</th>
              </tr>
            </thead>
            <tbody>
              {MONTH_NAMES.map((name, i) => {
                const m = months.find((x) => x.month === i + 1);
                const hasData = Boolean(m);
                return (
                  <tr key={name} style={{ opacity: hasData ? 1 : 0.45 }}>
                    <td>
                      <Link href={`/operacoes?date=${year}-${String(i + 1).padStart(2, "0")}-01`}>
                        {name}
                      </Link>
                    </td>
                    <td>
                      <Money cents={m?.resultCents ?? 0} colored dashZero={!hasData} />
                    </td>
                    <td>
                      <Money cents={m?.darfCents ?? 0} dashZero />
                    </td>
                    <td>
                      <Money
                        cents={(m?.resultCents ?? 0) - (m?.darfCents ?? 0)}
                        colored
                        dashZero={!hasData}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="font-bold">Total</td>
                <td>
                  <Money cents={totalResultCents} colored />
                </td>
                <td>
                  <Money cents={darfAno} />
                </td>
                <td>
                  <Money cents={totalResultCents - darfAno} colored />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="card flex flex-col p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Curva de capital</h2>
            <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
              acumulado do ano
            </span>
          </div>
          {curve.length === 0 ? (
            <div
              className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg py-10 text-center text-sm"
              style={{ color: "var(--ink-muted)", background: "var(--surface-3)" }}
            >
              <TrendingDown size={20} />
              Sem lançamentos em {year}.
              <Link href="/operacoes?novo=1" className="btn btn-primary">
                <Plus size={15} /> Registrar o primeiro dia
              </Link>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={curve} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--ink-muted)" }} minTickGap={28} />
                  <YAxis
                    tick={{ fontSize: 10, fill: "var(--ink-muted)" }}
                    width={70}
                    tickFormatter={(v: number) => formatBRL(Math.round(v * 100))}
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatBRL(Math.round(Number(value) * 100)),
                      "Resultado acumulado",
                    ]}
                    contentStyle={{
                      background: "var(--surface-2)",
                      border: "1px solid var(--line)",
                      borderRadius: 8,
                      fontSize: 12,
                      color: "var(--ink)",
                    }}
                  />
                  <ReferenceLine y={0} stroke="var(--line)" />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="var(--brand)"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <Link href="/apuracao" className="btn">
              <Calculator size={14} /> Abrir apuração
            </Link>
            <Link href="/calendario" className="btn">
              Grade dia a dia
            </Link>
          </div>
        </div>
      </div>

      <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
        <strong>Disclaimer:</strong> ferramenta de organização e estimativa. Confirme as regras com a
        legislação vigente e um contador; o app não substitui a apuração oficial nem o IRPF.
      </p>
    </div>
  );
}
