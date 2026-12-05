/** Utilidades de dinheiro em centavos e de data civil local (YYYY-MM-DD). */

export function toCents(brl: number): number {
  return Math.round(brl * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/** Aplica uma taxa (fração) sobre centavos, arredondando para o centavo mais próximo. */
export function applyRate(cents: number, rate: number): number {
  return Math.round(cents * rate);
}

/** "2026-02" + ano/mês numérico. */
export function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** Extrai ano e mês de uma trade date YYYY-MM-DD sem passar por Date/UTC. */
export function parseTradeDate(tradeDate: string): { year: number; month: number; day: number } {
  const [y, m, d] = tradeDate.split("-").map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) {
    throw new Error(`Data inválida: ${tradeDate} (esperado YYYY-MM-DD)`);
  }
  return { year: y, month: m, day: d };
}
