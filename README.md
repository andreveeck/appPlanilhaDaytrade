# Day Trade — Registro e DARF

App pessoal, **100% local/offline**, para registrar o resultado diário de day trade e swing trade e
apurar o DARF (código 6015) com vencimento, prejuízos a compensar, IRRF e isenção de R$ 20.000,00.
Nenhum dado financeiro sai do navegador: o SQLite (WASM) fica no IndexedDB.

Plano completo em [`PLANO-PROJETO.md`](./PLANO-PROJETO.md) e stack em [`STACK-BASE.md`](./STACK-BASE.md).

## Rodar

```bash
npm install
npm run dev        # http://localhost:3000
```

Outros comandos:

```bash
npm test           # 23 testes (motor tributário + camada de dados)
npm run typecheck  # TypeScript strict
npm run build      # export estático em /out (deploy na Vercel)
```

## Telas

| Rota | O que faz |
|---|---|
| `/` | Dashboard: cards do ano, grade mensal (resultado, DARF, líquido), curva de capital |
| `/calendario` | Grade 12 meses × dias 1–31 estilo planilha; clique no dia para lançar |
| `/operacoes` | Lançamento rápido (consolidado), filtros, editar/duplicar/excluir |
| `/apuracao` | Apuração por grupo tributário, memória de cálculo, DARF e status de pagamento |
| `/configuracoes` | Corretoras, ativos, alíquotas por ano, backup/restauração, zona de perigo |

Atalhos: **N** = novo lançamento.

## Como o imposto é calculado

Por mês e por grupo tributário (`DAY_TRADE`, `SWING_ACOES`, `SWING_FII`, `SWING_ETF`, `SWING_DERIV`):

1. ganhos − perdas − custos = resultado líquido;
2. isenção de R$ 20.000,00 em vendas de ações à vista (swing) — se ultrapassar, tudo é tributável;
3. compensação de prejuízo **apenas dentro do mesmo grupo** (nunca entre modalidades),
   inclusive prejuízos de exercícios anteriores (não prescrevem);
4. base × alíquota (DT 20%, ações 15%, FII 20%, ETF/derivativos 15%);
5. dedução do IRRF retido (crédito excedente carrega para os próximos meses);
6. DARF mínimo de R$ 10,00 acumula para o mês seguinte;
7. vencimento = último dia útil do mês seguinte (sábados, domingos e feriados fixos;
   feriados móveis podem ser informados em `holidays`);
8. um DARF por mês, código **6015**.

Os 10 cenários obrigatórios do plano (§6.3) são cobertos por testes em
`src/lib/tax/engine.test.ts`, incluindo a reprodução de janeiro/fevereiro de 2026 da planilha
(original): DARF de fevereiro cai de R$ 30,03 para **R$ 17,02**.

**Decisões conservadoras documentadas**

- ganho isento **não** consome prejuízo acumulado;
- IRRF automático é opt-in (`autoIrrf`); no fluxo rápido o valor é informado no lançamento;
- DARF mínimo de R$ 10,00 avaliado no **total do mês** (um DARF por mês), somando os grupos;
- multa/juros por atraso não são calculados — só há alerta.

## Stack

Next.js 15 (App Router, `output: 'export'`) · TypeScript strict · Tailwind 4 ·
`sql.js` (SQLite WASM) + Drizzle ORM + IndexedDB (`idb-keyval`) · Zod · Recharts · Vitest · PWA.

Desvio documentado do `STACK-BASE.md`: sem SEO/landing/login/Supabase — app pessoal, indexação
bloqueada (`robots.txt`, `metadata.robots`).

## Backup

- `Exportar .db` → `backup-daytrade-darf-AAAA-MM-DD.db` (banco SQLite completo);
- `Exportar .json` → dump das tabelas legível;
- `Importar backup` → valida a assinatura SQLite antes de substituir tudo (com confirmação);
- zona de perigo exige digitar `APAGAR`.

> **Disclaimer:** ferramenta de organização e estimativa. As regras devem ser validadas com a
> legislação vigente e com um contador; o app não substitui a apuração oficial nem o IRPF.

## Estrutura

```
/src
  /app                  # páginas (App Router) + layout + globals.css
  /components/app       # shell, formulário de lançamento, Money
  /components/providers # contexto de dados (inicialização do banco)
  /hooks/use-data.ts    # useOperations / useApuracao / useMonthlySummary
  /lib/tax              # MOTOR TRIBUTÁRIO PURO (engine, rules, calendar) + testes
  /lib/db               # schema (Drizzle), client (sql.js + IndexedDB), repositories
  /lib/format           # formatação monetária pt-BR
/scripts                # cópia do WASM e geração de ícones (sem dependências)
/public                 # sql-wasm.wasm, manifest, sw.js, ícones
```
