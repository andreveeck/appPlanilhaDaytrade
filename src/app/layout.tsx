import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/app/app-shell";

export const metadata: Metadata = {
  // App pessoal: nada de indexação (PLANO-PROJETO §4.4 — desvio documentado do STACK-BASE).
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  title: "Day Trade — Registro e DARF",
  description:
    "Registro pessoal de operações de day trade e swing trade com apuração de DARF, cálculo 100% local no navegador.",
};

export const viewport: Viewport = {
  themeColor: "#0b0e12",
  width: "device-width",
  initialScale: 1,
};

const themeInit = `
try {
  var t = localStorage.getItem("daytrade-darf/theme");
  var dark = t ? t === "dark" : true;
  document.documentElement.classList.toggle("dark", dark);
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
