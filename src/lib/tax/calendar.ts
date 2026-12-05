/** Calendário de vencimento do DARF: último dia útil do mês seguinte à apuração. */

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function toISO(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

function weekdayOf(year: number, month: number, day: number): number {
  // Dia da semana com algoritmo de Zeller/Dehnard — sem Date(), para não cair em UTC.
  // 0 = domingo ... 6 = sábado
  const d = day;
  const m = month < 3 ? month + 12 : month;
  const y = month < 3 ? year - 1 : year;
  const k = y % 100;
  const j = Math.floor(y / 100);
  const h = (d + Math.floor((13 * (m + 1)) / 5) + k + Math.floor(k / 4) + Math.floor(j / 4) + 5 * j) % 7;
  return (h + 6) % 7;
}

/** Feriados nacionais fixos (mês/dia) considerados por padrão. */
const FIXED_HOLIDAYS: ReadonlyArray<readonly [number, number]> = [
  [1, 1], // Confraternização
  [4, 21], // Tiradentes
  [5, 1], // Dia do Trabalho
  [9, 7], // Independência
  [10, 12], // Nossa Senhora Aparecida
  [11, 2], // Finados
  [11, 15], // Proclamação da República
  [11, 20], // Consciência Negra (feriado nacional desde 2024)
  [12, 25], // Natal
];

function isHoliday(year: number, month: number, day: number, extra: Set<string>): boolean {
  if (extra.has(toISO(year, month, day))) return true;
  return FIXED_HOLIDAYS.some(([hm, hd]) => hm === month && hd === day);
}

/**
 * Retorna o último dia útil do mês informado (month/year), considerando
 * sábados, domingos, feriados fixos e feriados extras informados pelo usuário.
 *
 * Observação: feriados móveis (Carnaval, Sexta-feira Santa, Corpus Christi)
 * não são calculados — informe-os em `extraHolidays`.
 */
export function lastBusinessDay(
  year: number,
  month: number,
  extraHolidays: readonly string[] = [],
): string {
  const extra = new Set(extraHolidays);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();

  for (let day = lastDay; day >= 1; day--) {
    const wd = weekdayOf(year, month, day);
    if (wd === 0 || wd === 6) continue; // domingo / sábado
    if (isHoliday(year, month, day, extra)) continue;
    return toISO(year, month, day);
  }
  // Não deveria acontecer (todo mês tem dia útil), fallback defensivo.
  return toISO(year, month, lastDay);
}

/** Vencimento do DARF: último dia útil do mês seguinte ao da apuração. */
export function darfDueDate(
  apuracaoYear: number,
  apuracaoMonth: number,
  extraHolidays: readonly string[] = [],
): string {
  const year = apuracaoMonth === 12 ? apuracaoYear + 1 : apuracaoYear;
  const month = apuracaoMonth === 12 ? 1 : apuracaoMonth + 1;
  return lastBusinessDay(year, month, extraHolidays);
}
