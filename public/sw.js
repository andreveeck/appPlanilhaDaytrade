/**
 * Service worker: offline após a primeira carga, sem prender versões antigas.
 *
 * Estratégia por tipo de requisição:
 * - Navegação (HTML): rede primeiro, cache só como fallback offline. Um deploy
 *   novo chega na primeira visita com internet.
 * - Código e estilo (`/_next/*`, .js/.css/.wasm/fontes): rede primeiro, com o
 *   cache cobrindo o modo offline. Antes era cache-first e um JS antigo ficava
 *   servido para sempre, mesmo depois de trocar os arquivos.
 * - Demais GET same-origin (ícones, manifest): stale-while-revalidate.
 *
 * O nome de CACHE muda quando a estratégia muda: ao ativar, o SW apaga todas as
 * versões antigas, então não é preciso desregistrar nada no navegador.
 */
const CACHE = "daytrade-darf-v3";
const SHELL = ["/", "/manifest.webmanifest"];

/** Requisições de código: precisam vir da rede quando ela está disponível. */
function isCodeRequest(url) {
  return url.pathname.startsWith("/_next/") || /\.(?:js|mjs|css|wasm|woff2?)$/.test(url.pathname);
}

/**
 * Só respostas completas e básicas entram no Cache API: parciais (206, pedidas
 * com Range) e opacas fazem `put` lançar, o que derruba o handler e a página
 * fica sem resposta. Falhar no cache nunca deve falhar na entrega.
 */
async function putIfCacheable(cache, req, res) {
  if (res.status === 200 && res.type === "basic") {
    await cache.put(req, res.clone()).catch(() => undefined);
  }
  return res;
}

async function networkFirst(req, { shellFallback = false } = {}) {
  const cache = await caches.open(CACHE);
  try {
    return await putIfCacheable(cache, req, await fetch(req));
  } catch {
    const cached =
      (await cache.match(req)) ?? (shellFallback ? await cache.match("/") : undefined);
    // Sem rede e sem cache: resposta de erro explícita, nunca `undefined`.
    return cached ?? Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) {
    fetch(req)
      .then((res) => putIfCacheable(cache, req, res))
      .catch(() => undefined);
    return cached;
  }
  try {
    return await putIfCacheable(cache, req, await fetch(req));
  } catch {
    return Response.error();
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // O navegador precisa buscar o próprio sw.js direto para detectar versão nova.
  if (url.pathname === "/sw.js") return;

  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, { shellFallback: true }));
    return;
  }
  if (isCodeRequest(url)) {
    event.respondWith(networkFirst(req));
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});
