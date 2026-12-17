/** Utilitários de dinheiro e formatação no padrão brasileiro. */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (digits: number) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Arredonda para centavo inteiro (meio para cima, simétrico). */
export function roundCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.sign(value) * Math.round(Math.abs(value) + Number.EPSILON * 10);
}

/** Soma valores em centavos de forma segura. */
export function sumCents(values: number[]): number {
  return values.reduce((acc, v) => acc + roundCents(v), 0);
}

export function formatBRL(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return '—';
  return brl.format(roundCents(cents) / 100);
}

/** Formata preço por litro com 3 casas (padrão de bomba). */
export function formatPricePerLiter(centsPerLiter: number | null | undefined): string {
  if (centsPerLiter == null || !Number.isFinite(centsPerLiter)) return '—';
  return 'R$ ' + num(3).format(centsPerLiter / 100);
}

/** Custo por km com 4 casas (ex.: R$ 0,1944). */
export function formatPerKm(centsPerKm: number | null | undefined): string {
  if (centsPerKm == null || !Number.isFinite(centsPerKm)) return '—';
  return 'R$ ' + num(4).format(centsPerKm / 100);
}

export function formatNumber(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return num(digits).format(value);
}

export function formatKm(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${num(digits).format(value)} km`;
}

export function formatLiters(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${num(2).format(value)} L`;
}

export function formatPercent(ratio: number | null | undefined, digits = 0): string {
  if (ratio == null || !Number.isFinite(ratio)) return '—';
  return `${num(digits).format(ratio * 100)}%`;
}

/**
 * Converte texto digitado pelo usuário (ex.: "12", "12,5", "1.234,56", "R$ 7,00")
 * em número. Retorna NaN se inválido.
 */
export function parseDecimal(input: string | number | null | undefined): number {
  if (typeof input === 'number') return input;
  if (input == null) return NaN;
  let s = String(input).trim().replace(/R\$\s?/i, '').replace(/\s/g, '');
  if (s === '') return NaN;
  const hasComma = s.includes(',');
  if (hasComma) {
    // formato brasileiro: pontos são milhar
    s = s.replace(/\./g, '').replace(',', '.');
  }
  if (!/^-?\d*\.?\d+$/.test(s) && !/^-?\d+\.?$/.test(s)) return NaN;
  return Number(s);
}

/** Converte texto em reais para centavos inteiros. */
export function parseBRLToCents(input: string | number | null | undefined): number {
  const n = parseDecimal(input);
  if (!Number.isFinite(n)) return NaN;
  return roundCents(n * 100);
}

/** Converte centavos em string editável "12,50". */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return '';
  return num(2).format(cents / 100).replace(/\./g, '');
}

export function numberToInput(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '';
  const fixed = Number(value.toFixed(digits));
  return String(fixed).replace('.', ',');
}
