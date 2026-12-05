"use client";

import { formatBRL } from "@/lib/format/money";

interface Props {
  cents: number;
  /** Pinta verde/vermelho conforme o sinal. */
  colored?: boolean;
  className?: string;
  /** Renderiza "—" para zero. */
  dashZero?: boolean;
}

export function Money({ cents, colored = false, className = "", dashZero = false }: Props) {
  if (dashZero && cents === 0) {
    return <span className={`num ${className}`} style={{ color: "var(--ink-muted)" }}>—</span>;
  }
  const color = !colored
    ? undefined
    : cents > 0
      ? "var(--profit)"
      : cents < 0
        ? "var(--loss)"
        : "var(--ink-muted)";
  return (
    <span className={`num ${className}`} style={color ? { color } : undefined}>
      {formatBRL(cents)}
    </span>
  );
}
