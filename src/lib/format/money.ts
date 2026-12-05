/** Formatação monetária pt-BR. Puro, sem dependência de Intl no runtime do servidor. */

export function formatCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const units = Math.floor(abs / 100);
  const frac = abs % 100;
  const thousands = String(units).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = negative ? "-" : "";
  return `${sign}${thousands},${String(frac).padStart(2, "0")}`;
}

/** "R$ 1.234,56" */
export function formatBRL(cents: number): string {
  return `R$ ${formatCents(cents)}`;
}

/** Decimal brasileiro sem o símbolo: "0,005%" ou "20%" */
export function formatPercent(rate: number): string {
  const pct = rate * 100;
  const raw = String(pct).replace(".", ",");
  return `${raw}%`;
}

/**
 * Sinais de menos "tipográficos": o U+2212 citado na mensagem do formulário,
 * travessões copiados de planilhas e o menos de largura total. Todos valem como "-".
 */
const TYPOGRAPHIC_MINUS = /[\u2212\u2010\u2011\u2012\u2013\u2014\u2015\uFE63\uFF0D]/g;

/**
 * `true` quando o texto tem só sinal e/ou separador decimal, sem nenhum dígito
 * ("−", "−,", "R$"). Serve para explicar o erro sem repetir o caractere na
 * dica de formato: “−” não valer como número não é um problema de sintaxe.
 */
export function hasNoDigits(input: string): boolean {
  const text = input
    .replace(/[\s\u00A0\u202F]/g, "")
    .replace(/R\$/gi, "")
    .replace(TYPOGRAPHIC_MINUS, "-");
  return text !== "" && !/\d/.test(text) && /^[-+.,]+$/.test(text);
}

/**
 * Converte "1.234,56", "R$ 143,00", "1234.56" ou "−57,92" para centavos.
 *
 * Retorna `null` quando o texto não é um valor monetário válido ("abc", "−" solto,
 * mais de duas casas decimais). Nunca devolve R$ 0,00 por engano: quem chama decide
 * se isso é erro de preenchimento.
 */
export function parseBRLToCents(input: string): number | null {
  let text = input
    .replace(/[\s\u00A0\u202F]/g, "")
    .replace(/R\$/gi, "")
    .replace(TYPOGRAPHIC_MINUS, "-");

  // Menos à direita ("57,92-"), como sai de alguns relatórios contábeis.
  if (text.endsWith("-")) text = `-${text.slice(0, -1)}`;

  // Ponto de milhar ("1.234,56"); ponto decimal ("1234.56") é preservado.
  const normalized = text.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}
