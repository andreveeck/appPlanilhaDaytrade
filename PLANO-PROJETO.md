# Plano de Viabilidade e Implementação
## App pessoal de registro de day trade e apuração de DARF

**Data:** 04/12/2026  
**Referências:** `PALNILHA DAY TRADE CALCULO DE DARF 2026.xlsx` e `STACK-BASE.md`

---

## 1. Veredito de viabilidade

**O projeto é viável, de baixo custo e recomendado.**

A planilha atual resolve apenas o acompanhamento visual do resultado diário. O maior valor do app não está na interface, e sim em fazer a **apuração tributária correta**: separar modalidades, acumular prejuízos, considerar custos e IRRF e calcular o DARF com vencimento. A stack definida no `STACK-BASE.md` atende bem ao caso, com uma adaptação importante: como o app é pessoal, **não haverá SEO, landing page, login ou Supabase**.

| Dimensão | Avaliação | Comentário |
|---|---|---|
| Técnica | Alta | Next.js + SQLite WASM + Drizzle é maduro; o único ponto de atenção é a integração do `sql.js` com o Next.js |
| Produto | Alta | Substitui a planilha com histórico, filtros, apuração e backup |
| Tributária | Média/Alta | Regras são complexas e precisam de testes; o app será uma ferramenta de controle, não uma declaração oficial |
| Econômica | Alta | Custo de hospedagem praticamente zero; o investimento principal é tempo de desenvolvimento |
| Operacional | Alta | 100% local/offline, sem servidor, sem dados financeiros saindo do navegador |

**Estimativa de esforço:**

- **MVP enxuto** (substitui a planilha): **6 a 8 dias úteis** de desenvolvimento assistido.
- **V1 completa** (operações individuais, swing/FII/ETF, importação, testes): **17 a 22 dias úteis**.
- Em ritmo parcial (2–3 h/dia), projetar **4 a 7 semanas** para a V1.

**Risco principal:** interpretação das regras tributárias, não a tecnologia. Mitigação: motor de cálculo isolado, testes com cenários conhecidos, alíquotas configuráveis e validação com contador.

---

## 2. Diagnóstico da planilha atual

### 2.1 O que ela faz

- Grade com **dias 1–31** nas linhas e **meses** nas colunas.
- Cada célula recebe o **resultado do dia** (ganho ou perda).
- Linha `TOTAL GANHOS`: soma dos dias de cada mês.
- Linha `TOTAL DARF`: `resultado × 21%`.
- Linha `TOTAL LUCRO`: `resultado × 79%`.
- Célula `B36`: soma dos lucros mensais.

Dados existentes: janeiro/2026 com **−R$ 57,92** e fevereiro/2026 com **+R$ 143,00**.

### 2.2 Problemas encontrados

| # | Problema | Impacto |
|---|---|---|
| 1 | Usa **21%** sobre o resultado. A alíquota de day trade é **20%**; o IRRF de 1% é retido e **deduzido**, não somado | DARF superestimado |
| 2 | Aplica imposto sobre **resultado negativo** (janeiro gera “DARF” de −R$ 12,16) | Valor sem sentido fiscal |
| 3 | **Não compensa prejuízos** de meses anteriores | Imposto pago a mais |
| 4 | Não separa **day trade** de **swing trade** | Alíquotas e regras diferentes |
| 5 | Não separa **ações, FIIs, ETFs e derivativos** | Compensação de prejuízo e isenção incorretas |
| 6 | Não considera **custos** (corretagem, emolumentos, ISS, liquidação) | Resultado tributável maior que o real |
| 7 | Não considera **IRRF** (1% no day trade, 0,005% no swing) | DARF incorreto |
| 8 | Não calcula **vencimento** nem controla **pagamento** do DARF | Risco de multa e juros |
| 9 | Não tem **operação individual** nem memória de cálculo | Sem auditoria do resultado |
| 10 | `B36` usa `SUM(C35:M35)` e **exclui dezembro** | Total anual errado |
| 11 | Um arquivo por ano, sem histórico consolidado | Difícil comparar anos |
| 12 | Sem backup, versionamento ou bloqueio de edição | Risco de perda e de alteração retroativa |

### 2.3 Exemplo prático da diferença

Assumindo que os lançamentos sejam day trade:

| Item | Planilha | Cálculo correto |
|---|---:|---:|
| Janeiro | −R$ 57,92 | Prejuízo acumulado de R$ 57,92 |
| Fevereiro | +R$ 143,00 | Base: 143,00 − 57,92 = **R$ 85,08** |
| DARF de fevereiro | R$ 30,03 (21% de 143,00) | **R$ 17,02** (20% de 85,08) |
| Diferença | — | **R$ 13,01 a menos** |

Esse exemplo mostra por que o app precisa de um motor tributário, e não apenas de uma grade mais bonita.

---

## 3. Escopo do produto

### 3.1 Objetivo

Substituir a planilha por um app **local, offline e instalável** que:

1. Registra operações ou resultados diários.
2. Calcula o resultado real com custos.
3. Apura o imposto mensal por modalidade e classe de ativo.
4. Controla prejuízos a compensar e IRRF.
5. Mostra o DARF, o vencimento e o status de pagamento.
6. Permite backup e restauração completos.
7. Funciona sem login, sem nuvem e sem enviar dados para servidor.

### 3.2 MVP enxuto (primeira entrega)

Entrega que já substitui a planilha:

- [ ] Lançamento rápido: data, modalidade (day trade/swing), classe, resultado bruto, custos, IRRF e observação.
- [ ] Cadastro simples de corretoras e ativos.
- [ ] Dashboard anual com grade mensal/diária e totais.
- [ ] Apuração mensal com:
  - day trade 20%;
  - swing ações 15%;
  - FII 20%;
  - ETF configurável;
  - isenção de R$ 20.000,00 para swing de ações à vista;
  - compensação de prejuízos por grupo;
  - IRRF;
  - DARF e vencimento.
- [ ] Backup/restauração em JSON.
- [ ] PWA offline.
- [ ] Configurações de alíquotas e parâmetros.

### 3.3 V1 completa

- Operações individuais (round trip): ativo, lado, quantidade, entrada, saída, multiplicador e custos.
- Modo **detalhado** + modo **consolidado** (resultado do dia), sem duplicidade.
- Múltiplas corretoras e classes de ativo.
- Importação da planilha atual (`.xlsx`) via SheetJS.
- Memória de cálculo detalhada por mês.
- Status do DARF: pendente, pago, atrasado.
- Gráficos: curva de capital, resultado por mês, por ativo e por modalidade.
- Backup em `.db` e `.json`.
- Testes unitários do motor tributário e teste de backup/restauração.

### 3.4 Fora de escopo (explícito)

- SEO, landing page, blog, sitemap e Search Console.
- Login, multiusuário e permissões.
- Sincronização em nuvem e acesso simultâneo em vários dispositivos.
- Integração automática com corretora ou B3.
- Leitura de notas de corretagem em PDF.
- Cotações em tempo real.
- Declaração completa de IRPF ou GCAP.
- Criptomoedas (regime tributário próprio).
- App nativo iOS/Android.

### 3.5 Futuro (v1.1+)

- Importação de CSV/notas de corretagem.
- Métricas de performance: win rate, payoff, drawdown, R-multiple.
- Tags de setup e diário emocional.
- Backup automático via File System Access API.
- Criptografia do arquivo de backup.
- Sincronização opcional via Supabase, somente se houver necessidade real de usar desktop e celular com os mesmos dados.
- Lembretes de vencimento do DARF.
- Comparação entre anos.

---

## 4. Stack e arquitetura

### 4.1 Stack proposta

| Camada | Escolha | Motivo |
|---|---|---|
| Frontend | Next.js 15 (App Router) + TypeScript | Padrão do `STACK-BASE.md` |
| Estilo | Tailwind CSS + shadcn/ui | Produtividade e consistência |
| Banco | SQLite WASM (`sql.js`) | Roda no navegador, sem backend |
| Persistência | IndexedDB via `idb-keyval` | Guarda o arquivo `.db` entre sessões |
| ORM | Drizzle ORM (`drizzle-orm/sql-js`) | Tipagem e migrations |
| Formulários | react-hook-form + Zod | Validação |
| Tabelas | TanStack Table | Filtros e ordenação |
| Gráficos | Recharts | Curva de capital e resultados |
| Datas | date-fns (pt-BR) | Datas locais e vencimentos |
| Testes | Vitest | Motor tributário puro |
| PWA | Serwist ou service worker próprio | Instalação e offline |
| Deploy | Vercel (static export) | Custo zero e simplicidade |

### 4.2 Arquitetura

```
[Navegador do usuário]
  │
  ├─ Next.js (export estático)
  │    ├─ UI (React + shadcn/ui)
  │    ├─ Motor tributário (TypeScript puro)
  │    ├─ Repositórios (Drizzle)
  │    └─ SQLite WASM (sql.js)
  │           │
  │           ├─ export() → arquivo .db
  │           └─ IndexedDB (persistência entre sessões)
  │
  └─ Backup manual (.db / .json)
```

**Não há servidor de aplicação.** A Vercel hospeda apenas os arquivos estáticos. Nenhum dado financeiro sai do navegador. A URL pública expõe somente a interface; o banco fica no IndexedDB de cada navegador.

### 4.3 Decisões técnicas importantes

1. **`sql.js` em vez de `@sqlite.org/sqlite-wasm`**
   - `sql.js` não exige cabeçalhos COOP/COEP e é mais simples de integrar com Next.js.
   - O banco inteiro fica em memória; para um uso pessoal (milhares de operações), o tamanho é irrelevante.
   - Persistência após cada escrita, com debounce de ~500 ms e flush em `visibilitychange`/`beforeunload`.
   - Se o banco crescer muito (> 50 MB), migrar para `sqlite-wasm` com OPFS.

2. **Valores monetários em centavos (`INTEGER`)**
   - Evita erros de ponto flutuante em somas e impostos.
   - Preços e quantidades podem ser `REAL`; o resultado é arredondado para centavos.

3. **Datas como `YYYY-MM-DD` locais**
   - Não usar `new Date('2026-01-03')` diretamente (interpretação UTC).
   - Trade date é data civil local, não timestamp.

4. **Motor tributário puro**
   - Funções sem dependência de banco ou React.
   - Entrada: lista de operações + regras do ano.
   - Saída: apuração por mês/grupo, memória de cálculo e DARF.
   - Isso permite testar exaustivamente e trocar regras sem tocar na UI.

5. **Migrations**
   - Schema versionado com `drizzle-kit`.
   - Aplicação das migrations no primeiro carregamento e registro em tabela `__migrations`.

6. **Carregamento do WASM**
   - Copiar `sql-wasm.wasm` para `public/`.
   - Importar o banco apenas no cliente (`dynamic` com `ssr: false` ou provider client-only).
   - Lazy loading para não atrasar o primeiro paint.

7. **Sem chamadas de rede em runtime**
   - Sem analytics, sem fontes externas em runtime, sem APIs.
   - Isso garante privacidade e funcionamento offline.

### 4.4 Aderência ao `STACK-BASE.md`

| Requisito | Aderência | Observação |
|---|---|---|
| Next.js App Router | Sim | Com `output: 'export'` |
| TypeScript | Sim | `strict: true` |
| Tailwind + shadcn/ui | Sim | — |
| SQLite WASM | Sim | `sql.js` |
| IndexedDB | Sim | `idb-keyval` |
| Drizzle ORM | Sim | Driver `sql-js` |
| Supabase | Não | Desnecessário para uso pessoal local |
| SEO forte | Não | App pessoal; `noindex` e `robots.txt` bloqueando indexação |
| Landing page | Não | Fora do escopo por decisão do usuário |
| PWA | Sim | Instalável e offline |
| Backup/restauração | Sim | `.db` e `.json` |
| Vercel | Sim | Deploy estático |

**Justificativa documentada do desvio:** o `STACK-BASE.md` exige SEO e landing page para aplicações públicas. Este app é de uso pessoal, não precisa ser descoberto pelo Google e não deve ser indexado. A regra de ouro (offline, rápido, dados no navegador) é mantida.

### 4.5 Estrutura de pastas proposta

```
/src
  /app
    /(app)
      page.tsx                 # Dashboard
      operacoes/page.tsx       # Lista e formulário de operações
      calendario/page.tsx      # Grade mensal estilo planilha
      apuracao/page.tsx        # Apuração e DARF
      configuracoes/page.tsx   # Corretoras, ativos, alíquotas, backup
    layout.tsx
  /components
    /ui                        # shadcn/ui
    /app                       # Componentes do domínio
  /lib
    /db
      schema.ts
      client.ts
      migrations.ts
      repositories/
    /tax
      engine.ts
      rules.ts
      types.ts
    /backup
    /format
  /hooks
  /types
/public
  /icons
  manifest.webmanifest
  sql-wasm.wasm
```

---

## 5. Modelo de dados

### 5.1 Entidades principais

| Tabela | Função |
|---|---|
| `settings` | Preferências e parâmetros gerais (chave/valor) |
| `brokers` | Corretoras |
| `assets` | Ativos, classe e multiplicador |
| `tax_buckets` | Grupos tributários, alíquotas, isenção e regra de compensação |
| `operations` | Operações detalhadas ou resultados consolidados |
| `monthly_inputs` | Ajustes mensais: IRRF, vendas, observações |
| `darf_payments` | DARFs pagos, valores e datas |
| `app_meta` | Versão do schema, último backup, versão do app |

### 5.2 Tabela `operations` (núcleo)

```sql
CREATE TABLE operations (
  id                INTEGER PRIMARY KEY,
  kind              TEXT NOT NULL CHECK (kind IN ('DETAILED', 'CONSOLIDATED')),
  trade_date        TEXT NOT NULL,              -- YYYY-MM-DD
  entry_date        TEXT,                       -- apenas DETAILED
  exit_date         TEXT,                       -- apenas DETAILED
  broker_id         INTEGER REFERENCES brokers(id),
  asset_id          INTEGER REFERENCES assets(id),
  asset_class       TEXT NOT NULL,              -- ACAO, FII, ETF, OPCAO, FUTURO, OUTRO
  modality          TEXT NOT NULL CHECK (modality IN ('DAY_TRADE', 'SWING')),
  bucket_code       TEXT NOT NULL,              -- DAY_TRADE, SWING_ACOES, SWING_FII...
  side              TEXT CHECK (side IN ('LONG', 'SHORT')),
  quantity          REAL,
  entry_price       REAL,
  exit_price        REAL,
  multiplier        REAL NOT NULL DEFAULT 1,
  gross_result_cents INTEGER NOT NULL,
  fees_cents        INTEGER NOT NULL DEFAULT 0,
  sales_cents       INTEGER NOT NULL DEFAULT 0, -- valor de venda (isenção)
  notes             TEXT,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
```

**Regras:**

- `DETAILED`: `gross_result_cents` é calculado a partir de quantidade, preços e multiplicador.
- `CONSOLIDATED`: `gross_result_cents` é informado pelo usuário (modo rápido).
- `sales_cents` é obrigatório para swing de ações à vista, pois a isenção depende do total vendido no mês.
- **Classificação de day trade:** operação detalhada é day trade quando entrada e saída ocorrem no mesmo dia, com o mesmo ativo e a mesma corretora. Permitir ajuste manual com aviso, pois há casos de borda.
- Uma mesma data + bucket não pode ter operações detalhadas e consolidadas ao mesmo tempo (validação na UI).
- Índices em `trade_date`, `bucket_code` e `(trade_date, modality)`.

### 5.3 Grupos tributários (`tax_buckets`)

| Código | Alíquota | Isenção | Compensação |
|---|---:|---:|---|
| `DAY_TRADE` | 20% | Não | Somente com day trade |
| `SWING_ACOES` | 15% | R$ 20.000,00/mês (vendas) | Somente com swing ações |
| `SWING_FII` | 20% | Não | Somente com FII |
| `SWING_ETF` | 15% ou 20% | Não | Somente com ETF |
| `SWING_DERIV` | 15% | Não | Somente com derivativos |

As alíquotas e a isenção ficam no banco, por ano, para permitir atualização sem recompilar o app. Se você operar day trade de FII, criar um bucket separado (`DAY_TRADE_FII`) para respeitar a compensação por espécie.

**Observação:** a definição legal de day trade considera operações iniciadas e encerradas no mesmo dia, com o mesmo ativo e na mesma instituição intermediadora. O app deve seguir essa regra por padrão e permitir override manual.

### 5.4 Apuração mensal

A apuração pode ser calculada em tempo real a partir das operações. Para auditoria e status de pagamento, persistir:

- um snapshot mensal (`monthly_closings`) quando o usuário “fechar” o mês; ou
- apenas os pagamentos (`darf_payments`) e recalcular o restante.

**Recomendação:** recalcular sempre e persistir apenas os pagamentos e ajustes. Isso evita inconsistência quando uma operação antiga é editada. Se o mês já estiver pago e for alterado, mostrar alerta.

---

## 6. Motor tributário

### 6.1 Regras consideradas

| Operação | Alíquota | Isenção | IRRF |
|---|---:|---|---:|
| Day trade (ações, opções, futuros) | 20% | Não | 1% sobre resultado positivo diário |
| Swing trade de ações à vista | 15% | Vendas até R$ 20.000,00/mês | 0,005% sobre vendas |
| Swing trade de FII | 20% | Não | 0,005% sobre vendas |
| Swing trade de ETF | 15% (ETF de índice) ou 20% | Não | 0,005% sobre vendas |
| Swing trade de opções/futuros | 15% | Não | 0,005% sobre vendas |

**Observações:**

- A isenção de R$ 20.000,00 considera o **valor total das vendas** de ações à vista no mês, não o lucro. Se ultrapassar, todo o ganho é tributável.
- A isenção **não se aplica** a day trade, FII, ETF, opções ou futuros.
- Prejuízos de day trade só compensam ganhos de day trade; prejuízos de swing só compensam ganhos de swing, respeitando o grupo (ações, FII, ETF, derivativos).
- Prejuízos não prescrevem.
- Prejuízos em operações isentas não devem ser compensados (adotar comportamento conservador e documentar).
- O IRRF é uma antecipação: deduz-se do imposto devido no mês; se sobrar, vira crédito para meses seguintes.
- DARF código **6015**.
- Vencimento: **último dia útil do mês seguinte** ao da apuração.
- DARF mínimo de **R$ 10,00**; valores menores acumulam para o mês seguinte.
- Multa e juros por atraso não serão calculados no MVP; o app apenas alerta.

> **Disclaimer:** este app é uma ferramenta de organização e estimativa. As regras devem ser validadas com a legislação vigente e com um contador. O app não substitui a apuração oficial nem a declaração de IRPF.

### 6.2 Fluxo de cálculo

Para cada mês e cada `bucket`:

1. Somar operações do mês.
2. Separar ganhos e perdas.
3. Calcular `resultado_liquido = ganhos − perdas − custos`.
4. Verificar isenção (swing ações: total de vendas ≤ R$ 20.000,00).
5. Buscar `prejuizo_acumulado` do mesmo grupo.
6. Calcular `base = max(0, resultado_liquido − prejuizo_acumulado)`.
7. Calcular `imposto_bruto = base × alíquota`.
8. Subtrair IRRF e créditos.
9. Se `imposto_devido < R$ 10,00`, acumular para o próximo mês.
10. Somar os buckets para gerar **um DARF por mês**.
11. Calcular o vencimento (último dia útil do mês seguinte).
12. Gerar a memória de cálculo com todos os valores.

### 6.3 Cenários de teste obrigatórios

| # | Cenário | Resultado esperado |
|---|---|---|
| 1 | Day trade +R$ 1.000, sem prejuízo | DARF R$ 200,00 |
| 2 | Day trade +R$ 1.000, prejuízo anterior R$ 400 | DARF R$ 120,00 |
| 3 | Day trade −R$ 500 | Sem DARF; prejuízo R$ 500 acumulado |
| 4 | Day trade +R$ 300, IRRF R$ 10 | DARF R$ 50,00 |
| 5 | Swing ações, vendas R$ 15.000, lucro R$ 1.000 | Isento |
| 6 | Swing ações, vendas R$ 25.000, lucro R$ 1.000 | DARF R$ 150,00 |
| 7 | FII, lucro R$ 1.000 | DARF R$ 200,00 |
| 8 | Day trade com imposto R$ 5,00 | Sem DARF; acumula R$ 5,00 |
| 9 | Operações em janeiro/2026 | Vencimento no último dia útil de fevereiro/2026 |
| 10 | Prejuízo de day trade e lucro de swing | Não compensa entre modalidades |

### 6.4 Memória de cálculo

Cada apuração deve exibir, de forma auditável:

```
Mês: 02/2026 — Day trade
Ganhos:                     R$ 143,00
Perdas:                     R$ 0,00
Custos:                     R$ 0,00
Resultado:                  R$ 143,00
Prejuízo anterior:          R$ 57,92
Base tributável:            R$ 85,08
Alíquota:                   20%
Imposto bruto:              R$ 17,02
IRRF:                       R$ 0,00
Imposto devido:             R$ 17,02
Vencimento:                 27/02/2026 (último dia útil)
```

---

## 7. Telas e experiência

### 7.1 Dashboard

- Seletor de ano.
- Cards: resultado do ano, DARF estimado do mês, prejuízo a compensar, total de operações.
- Grade mensal com resultado e DARF de cada mês.
- Curva de capital do ano.
- Botão “Novo lançamento” em destaque.

### 7.2 Calendário

- Reproduz a lógica da planilha: 12 meses × dias 1–31.
- Células coloridas: verde para ganho, vermelho para perda, cinza para sem lançamento.
- Clique no dia abre o lançamento rápido já com a data preenchida.
- Alternância entre visão “calendário” e “tabela”.

### 7.3 Operações

- Tabela com filtros por data, ativo, corretora, modalidade e bucket.
- Formulário detalhado: ativo, lado, quantidade, entrada, saída, multiplicador, custos, IRRF, notas.
- Formulário consolidado: data, modalidade, bucket, resultado bruto, custos, vendas (quando aplicável), IRRF, notas.
- Ações: editar, duplicar, excluir, exportar CSV.
- Validação para não misturar detalhado e consolidado no mesmo dia/bucket.

### 7.4 Apuração

- Seletor de mês.
- Cards por bucket com ganhos, perdas, prejuízo acumulado, base e imposto.
- Memória de cálculo expandível.
- Card do DARF: valor, código 6015, vencimento, status.
- Botão “Marcar como pago”.
- Alerta se o mês foi editado depois do pagamento.

### 7.5 Configurações

- Corretoras e ativos.
- Alíquotas e isenção por ano.
- Backup: exportar `.db`, exportar `.json`, importar, última data de backup.
- Zona de perigo: apagar todos os dados (com confirmação dupla).
- Tema claro/escuro.

### 7.6 Atalhos e produtividade

- `N`: novo lançamento.
- `Ctrl/Cmd + S`: salvar.
- `Esc`: fechar modal.
- Navegação por teclado no calendário.
- Lançamento rápido pensado para 10–20 segundos por dia.

### 7.7 Mobile

- Layout responsivo, navegação inferior.
- Tabelas viram cards em telas pequenas.
- Botões grandes para lançamento rápido.

---

## 8. Roadmap

| Fase | Entrega | Estimativa |
|---|---|---:|
| 0 | Validação das regras, wireframes e decisões de escopo | 1–2 dias |
| 1 | Fundação: Next.js, Tailwind, shadcn, SQLite WASM, Drizzle, IndexedDB, backup inicial | 2–3 dias |
| 2 | Operações: CRUD, formulários, cálculo detalhado, calendário | 3–4 dias |
| 3 | Motor tributário: buckets, isenção, prejuízos, IRRF, DARF, testes | 4–5 dias |
| 4 | Dashboard, apuração, filtros, gráficos e polimento | 3–4 dias |
| 5 | Backup `.db`/`.json`, importação da planilha, PWA e deploy | 2 dias |
| 6 | Validação com dados reais, testes de restore, ajustes | 2 dias |
| **Total V1** | | **17–22 dias** |

**Marco MVP enxuto:** fases 0, 1, 3 (versão simplificada), 4 (dashboard) e 5 (backup). Entrega em **6–8 dias** e já substitui a planilha.

### 8.1 Ordem recomendada de implementação

1. Motor tributário puro + testes (sem UI). Isso reduz o maior risco primeiro.
2. Fundação do banco e persistência.
3. Lançamento rápido + calendário.
4. Apuração e DARF.
5. Operações detalhadas.
6. Dashboard, gráficos e polimento.
7. Backup, PWA e deploy.

> Alternativa: começar pela fundação e UI para ter algo visível rápido. Funciona, mas adia o risco tributário. Para este projeto, recomendo resolver o cálculo primeiro.

---

## 9. Riscos e mitigação

| Risco | Probabilidade | Impacto | Mitigação |
|---|---|---|---|
| Regra tributária interpretada incorretamente | Média | Alto | Testes com cenários conhecidos, parâmetros configuráveis, disclaimer e validação com contador |
| Perda de dados por limpeza do navegador | Média | Alto | Backup manual facilitado, lembrete periódico, exportação `.db`/`.json` |
| Integração `sql.js` + Drizzle + Next.js | Média | Médio | Spike técnico na fase 1; fallback para SQL puro com `sql.js` |
| Escopo crescer (importação, sync, gráficos) | Alta | Médio | Fases bem definidas e lista de fora de escopo |
| Desktop e celular com bancos separados | Alta | Baixo | Documentar; sync via Supabase só se necessário |
| Mudança de regra tributária | Baixa/Média | Médio | Alíquotas e parâmetros por ano no banco |
| Erros de arredondamento | Baixa | Médio | Valores em centavos e arredondamento explícito |
| Datas interpretadas como UTC | Baixa | Médio | Strings `YYYY-MM-DD` e `date-fns` |
| Feriados no vencimento do DARF | Baixa | Baixo | Tabela de feriados + ajuste manual |
| Vazamento de dados | Muito baixa | Alto | Sem backend, sem analytics; backup é responsabilidade do usuário |

---

## 10. Critérios de aceite da V1

- [ ] Recriar os totais de janeiro (−R$ 57,92) e fevereiro (+R$ 143,00) da planilha.
- [ ] Calcular corretamente o DARF de fevereiro considerando o prejuízo de janeiro.
- [ ] Tratar isenção de R$ 20.000,00 em swing de ações.
- [ ] Calcular IRRF e DARF mínimo.
- [ ] Manter prejuízos por grupo e modalidade, sem compensação cruzada indevida.
- [ ] Fazer backup e restaurar sem perda de dados.
- [ ] Funcionar offline após a primeira carga.
- [ ] Não enviar nenhuma requisição com dados financeiros para servidor.
- [ ] Passar nos testes do motor tributário.
- [ ] Funcionar em Chrome/Edge no desktop e em navegador mobile.
- [ ] Ter documentação de uso e disclaimer tributário.

---

## 11. Decisões pendentes

1. **Nível de detalhe:** você quer registrar cada operação (ativo, quantidade, entrada/saída) ou apenas o resultado do dia, como na planilha?  
   *Recomendação: os dois, com o modo rápido como padrão e o detalhado como opcional.*

2. **Abrangência:** o foco é só day trade ou você também opera swing trade, FIIs e ETFs?  
   *Recomendação: day trade + swing de ações no MVP; FII/ETF na V1.*

3. **Corretoras:** uma ou várias?  
   *Recomendação: já modelar múltiplas, mesmo que você use só uma hoje.*

4. **Dispositivos:** precisa usar no desktop e no celular com os mesmos dados?  
   *Recomendação: começar local com backup; sync é um projeto separado.*

5. **Importação:** quer migrar os lançamentos da planilha atual?  
   *Recomendação: sim, via importação de `.xlsx` na V1.*

6. **Visual:** prefere tema escuro e layout denso (estilo terminal/trading) ou algo mais clean?  
   *Recomendação: escuro por padrão, com opção clara.*

---

## 12. Próximo passo

Se o escopo estiver aprovado, a sequência é:

1. Confirmar as decisões da seção 11.
2. Implementar o motor tributário puro + testes.
3. Subir a fundação do projeto (Next.js, SQLite WASM, Drizzle, IndexedDB).
4. Entregar o MVP enxuto com lançamento rápido, calendário, apuração e backup.

Com isso, a planilha é substituída em poucos dias e a base fica pronta para evoluir para operações detalhadas, importação e métricas.
