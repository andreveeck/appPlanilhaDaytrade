"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Calculator,
  LayoutDashboard,
  ListChecks,
  Moon,
  Plus,
  Settings,
  Sun,
} from "lucide-react";
import { AppDataProvider, useAppData } from "@/components/providers/app-data";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/calendario", label: "Calendário", icon: CalendarDays },
  { href: "/operacoes", label: "Lançamentos", icon: ListChecks },
  { href: "/apuracao", label: "Apuração", icon: Calculator },
  { href: "/configuracoes", label: "Ajustes", icon: Settings },
];

function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !(dark ?? true);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("daytrade-darf/theme", next ? "dark" : "light");
    } catch {
      /* modo privado */
    }
    setDark(next);
  }

  if (dark === null) return null;
  return (
    <button className="btn btn-ghost" onClick={toggle} aria-label="Alternar tema" title="Alternar tema">
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}

function DbStatus() {
  const { status } = useAppData();
  const map = {
    loading: { label: "carregando banco…", color: "var(--warn)" },
    ready: { label: "offline · dados locais", color: "var(--profit)" },
    error: { label: "erro no banco", color: "var(--loss)" },
  } as const;
  const s = map[status];
  return (
    <span className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
      <span
        aria-hidden
        style={{
          width: 7,
          height: 7,
          borderRadius: 99,
          background: s.color,
          display: "inline-block",
        }}
      />
      {s.label}
    </span>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // Atalho: N = novo lançamento (PLANO §7.6)
  useEffect(() => {    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        router.push("/operacoes?novo=1");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  // PWA: registra o service worker para funcionar offline após a primeira carga.
  // `updateViaCache: "none"` impede usar uma cópia velha do sw.js; quando uma
  // versão nova assume o controle, recarregamos uma vez para sair do JS antigo
  // sem desregistrar nada. Também procuramos atualização quando o app volta ao
  // primeiro plano — no celular ele costuma ficar aberto por dias.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    let controlled = Boolean(container.controller);
    let reloading = false;
    let registration: ServiceWorkerRegistration | null = null;

    function onControllerChange() {
      // Primeira instalação: não havia versão antiga para trocar. Marcamos que
      // agora há controle, para a próxima atualização já recarregar.
      if (!controlled) {
        controlled = true;
        return;
      }
      if (reloading) return;
      reloading = true;
      window.location.reload();
    }

    function checkForUpdate() {
      if (document.visibilityState !== "visible") return;
      registration?.update().catch(() => undefined);
    }

    container.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", checkForUpdate);
    container
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
      })
      .catch(() => {
        /* offline não é bloqueante */
      });

    return () => {
      container.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", checkForUpdate);
    };
  }, []);

  return (
    <div className="min-h-screen" style={{ background: "var(--surface)" }}>
      {/* Sidebar (desktop) */}
      <aside
        className="fixed left-0 top-0 z-20 hidden h-full w-56 flex-col border-r md:flex"
        style={{ background: "var(--surface-2)", borderColor: "var(--line)" }}
      >
        <div className="px-4 py-5">
          <div className="text-sm font-bold tracking-tight">DAY TRADE</div>
          <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
            registro & DARF
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-2">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium"
                style={{
                  background: active ? "var(--surface-3)" : "transparent",
                  color: active ? "var(--ink)" : "var(--ink-muted)",
                }}
              >
                <Icon size={16} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="px-4 py-4">
          <DbStatus />
          <div className="mt-3 text-[11px]" style={{ color: "var(--ink-muted)" }}>
            atalho <kbd className="rounded border px-1">N</kbd> novo lançamento
          </div>
        </div>
      </aside>

      {/* Topbar */}
      <header
        className="sticky top-0 z-10 flex items-center justify-between border-b px-4 py-3 md:pl-60"
        style={{ background: "var(--surface-2)", borderColor: "var(--line)" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold md:hidden">DAY TRADE</span>
          <span className="hidden text-sm font-semibold md:inline">
            {NAV.find((n) => (n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)))?.label ??
              "Dashboard"}
          </span>
          <span className="md:hidden">
            <DbStatus />
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/operacoes?novo=1" className="btn btn-primary">
            <Plus size={15} />
            <span className="hidden sm:inline">Novo lançamento</span>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="px-4 pb-24 pt-5 md:pl-60 md:pb-10">{children}</main>

      {/* Nav inferior (mobile) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-20 flex border-t md:hidden"
        style={{ background: "var(--surface-2)", borderColor: "var(--line)" }}
      >
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px]"
              style={{ color: active ? "var(--brand)" : "var(--ink-muted)" }}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AppDataProvider>
      <ShellInner>{children}</ShellInner>
    </AppDataProvider>
  );
}
