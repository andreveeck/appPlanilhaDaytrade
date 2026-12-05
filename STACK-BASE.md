# STACK BASE - Blueprint Padrão para Aplicações Web

> Este documento define a estrutura técnica obrigatória para qualquer aplicação web desenvolvida. Todas as novas aplicações devem seguir este padrão.

## 1. Objetivo

Desenvolver aplicações web que rodam 100% no navegador do usuário (client-first), com performance alta, privacidade total, custo zero de backend inicial e preparadas para SEO forte e indexação no Google.

## 2. Stack Core Obrigatória

### Frontend - O que o usuário vê
- **React 18+ com Next.js 14+ (App Router):** Framework obrigatório. Next.js garante SSR/SSG para SEO.
- **TypeScript:** Tipagem obrigatória em todo o código.
- **Tailwind CSS + shadcn/ui:** Estilização padrão.
- **Node.js 20+ LTS:** Ambiente de desenvolvimento e build.

### Banco de Dados - Client-Side First
- **SQLite no Navegador:** Uso obrigatório de `sql.js` ou `@sqlite.org/sqlite-wasm` (SQLite compilado para WASM).
- **Persistência:** Salvamento do arquivo `.db` no `IndexedDB` via `idb-keyval` ou `Dexie.js`.
- **ORM:** `Drizzle ORM` com driver `drizzle-orm/sql-js` para tipagem e queries.
- **Princípio:** Nenhum dado sensível do usuário sai do navegador sem consentimento explícito.

### Backend Complementar (Quando Necessário)
- **Supabase (Opcional/Eventual):** Usado SOMENTE quando for necessário:
  - Autenticação de usuários
  - Sincronização entre dispositivos
  - Armazenamento de arquivos (Supabase Storage)
  - Features colaborativas ou backup em nuvem
- **Regra:** O app deve funcionar 100% offline mesmo sem Supabase. Supabase é um add-on, nunca dependência core.

### Versionamento e Deploy
- **GitHub:** Versionamento único. Commits semânticos (`feat:`, `fix:`, `chore:`).
- **Vercel:** Deploy automático conectado ao GitHub.
  - Branch `main` -> Produção
  - Branch `develop` / PRs -> Preview Deploy
  - Variáveis de ambiente configuradas na Vercel.

## 3. Arquitetura Padrão

```
[Navegador do Usuário]
   |
   +-- React (Next.js) -> Renderiza UI
   +-- SQLite WASM (sql.js) -> Lê/Escreve no .db
   +-- IndexedDB -> Persiste o .db entre sessões
   |
   +-- (Opcional) Supabase Client -> Auth / Sync / Storage

[Vercel]
   +-- Hospeda Frontend estático + Serverless Functions (se precisar)
   +-- Edge Network para performance
```

- **Nenhum servidor Node tradicional:** Usar apenas Next.js API Routes / Server Actions se precisar de backend.
- **PWA Ready:** A aplicação deve ser instalável. Incluir `manifest.json` e Service Worker básico.

## 4. Estrutura de Pastas Padrão

```
/src
  /app                 # App Router Next.js (layout.tsx, page.tsx)
  /components/ui       # Componentes shadcn/ui
  /components/app      # Componentes específicos do app
  /lib
    /db                # db.ts, schema.ts, client.ts do SQLite
    /supabase          # client.ts do Supabase (se usar)
    /seo               # seo.ts com funções de metadata
  /hooks
  /types
/public
  /icons
  /manifest.json
  sitemap.xml (gerado)
  robots.txt
```

## 5. Requisito Obrigatório: SEO Forte

Toda aplicação, mesmo sendo client-first, DEVE ser desenvolvida com SEO nível máximo.

### 5.1 Checklist Técnico de SEO
- [ ] **Next.js App Router com Metadata API:** Todo `page.tsx` deve exportar `metadata` com `title`, `description` únicos.
- [ ] **Títulos Hierárquicos:** Apenas um `h1` por página. Uso correto de `h2`, `h3`.
- [ ] **URLs Semânticas:** URLs amigáveis, sem IDs. Ex: `/calculadora-imc` e não `/app?id=123`.
- [ ] **Sitemap Dinâmico:** Gerar `app/sitemap.ts` automaticamente com todas as rotas públicas.
- [ ] **Robots.txt:** Gerar `app/robots.ts` permitindo indexação e apontando para o sitemap.
- [ ] **Imagens Otimizadas:** Uso obrigatório de `next/image` com `alt` descritivo.
- [ ] **Performance (Core Web Vitals):** LCP < 2.5s, CLS < 0.1. Lazy-load para SQLite WASM.
- [ ] **Dados Estruturados (JSON-LD):** Incluir schema.org (`SoftwareApplication`, `FAQPage`, `Article`) via `<script type="application/ld+json">`.
- [ ] **Open Graph e Twitter Cards:** `og:title`, `og:description`, `og:image` (1200x630) em todas as páginas públicas.
- [ ] **Conteúdo Indexável:** Todo conteúdo principal deve estar no HTML inicial (SSR/SSG), nunca apenas após carregar o SQLite.

### 5.2 Conteúdo
- [ ] Textos com no mínimo 300 palavras em páginas de landing.
- [ ] FAQ com perguntas reais para pegar featured snippets do Google.

## 6. Requisito Obrigatório: Google Search Console

A aplicação deve nascer pronta para ser indexada.

- [ ] **Verificação de Propriedade:** Incluir meta tag de verificação da Search Console via `metadata.verification.google`.
- [ ] **Sitemap Enviável:** URL final deve ser `https://seu-dominio.vercel.app/sitemap.xml` e estar acessível.
- [ ] **Robots.txt Acessível:** URL final `https://seu-dominio.vercel.app/robots.txt`.
- [ ] **Sem `noindex` em produção:** Garantir que `next.config.js` não bloqueie indexação.
- [ ] **Canonical URL:** Definir `metadataBase` e `alternates.canonical` em `layout.tsx`.
- [ ] **404 e 500 Personalizados:** Criar `not-found.tsx` e `error.tsx` para não gerar soft 404.
- [ ] **Mobile Friendly:** Testar no Lighthouse. Design responsivo obrigatório.

## 7. Requisito Obrigatório: Backup e Restauração Local

Toda aplicação DEVE oferecer controle total dos dados ao usuário. Como o banco SQLite fica no navegador, o backup é responsabilidade da interface.

### 7.1 Regra Obrigatória
- [ ] **Botão "Exportar Backup":** Visível em Configurações ou no Header. Deve gerar um arquivo `.db` ou `.sqlite` ou `.json` (com dump completo do banco) e fazer o download para o dispositivo do usuário.
- [ ] **Botão "Importar Backup":** Deve permitir selecionar um arquivo `.db` / `.sqlite` / `.json` previamente exportado e restaurar completamente o banco no `IndexedDB`.
- [ ] **Nomeação Padrão:** O arquivo exportado deve seguir o padrão `backup-NOME-DO-APP-AAAA-MM-DD.db`.
- [ ] **Confirmação de Sobrescrita:** Ao importar, exibir modal de confirmação: "Isso irá substituir todos os dados atuais. Deseja continuar?"
- [ ] **Validação:** Ao importar, validar se o arquivo é um SQLite válido antes de substituir.
- [ ] **Sem Nuvem Obrigatória:** O backup deve funcionar 100% offline, sem enviar nada para Supabase ou outro servidor.

**Implementação Padrão Sugerida:**
```typescript
// Exportar
const dbFile = db.export(); // Uint8Array do sql.js
saveAs(new Blob([dbFile]), `backup-meu-app-${new Date().toISOString().slice(0,10)}.db`)

// Importar
const file = input.files[0]
const buffer = await file.arrayBuffer()
await IDB.set('sqlite-db', buffer)
window.location.reload()
```

## 8. Fluxo de Trabalho Padrão

1.  `git clone` do template
2.  `npm install`
3.  Desenvolvimento local: `npm run dev`
4.  Commit: `git add . && git commit -m "feat: ..."`
5.  Push para GitHub: `git push origin main`
6.  Vercel detecta push e faz deploy automático
7.  Após deploy, enviar sitemap no Google Search Console

## 8. Variáveis de Ambiente Padrão

```
# .env.local
NEXT_PUBLIC_APP_URL=https://seu-app.vercel.app
NEXT_PUBLIC_SUPABASE_URL= # Opcional
NEXT_PUBLIC_SUPABASE_ANON_KEY= # Opcional
GOOGLE_VERIFICATION_ID= # Para Search Console
```

## 9. Regra de Ouro

> **Se funciona offline, é rápido, é indexável no Google e o dado do usuário fica no navegador dele, estamos seguindo o blueprint.**

Nenhum app deve ser criado fora desta estrutura sem justificativa documentada.
