export const CURRENCIES = ['ARS', 'USD', 'USDs', 'CLP'] as const
export type Currency = (typeof CURRENCIES)[number]
export type Foreign = Exclude<Currency, 'ARS'>
/** Pesos argentinos por cada unidad de la moneda. */
export type Rates = Partial<Record<Foreign, number>>

export const DECIMALS: Record<Currency, number> = { ARS: 2, USD: 2, USDs: 2, CLP: 0 }
export const SYMBOL: Record<Currency, string> = { ARS: '$', USD: 'US$', USDs: 'USDs', CLP: 'CLP' }

const digits = (text: string) => text.replace(/\D/g, '')
const group = (int: string) => int.replace(/\B(?=(\d{3})+$)/g, '.')

/** Monto en unidad mínima -> "$ 12.500,50". Los pesos muestran centavos solo si hay. */
export function format(minor: number, currency: Currency) {
  const text = toInput(Math.abs(minor), currency)
  const amount = currency === 'ARS' ? text.replace(/,00$/, '') : text
  return `${minor < 0 ? '-' : ''}${SYMBOL[currency]}\u00a0${amount}`
}

/** Monto en unidad mínima -> texto editable, sin símbolo. */
export function toInput(minor: number, currency: Currency) {
  const d = DECIMALS[currency]
  const text = String(minor).padStart(d + 1, '0')
  return d ? `${group(text.slice(0, -d))},${text.slice(-d)}` : group(text)
}

/** Separa enteros y decimales. El último separador es el decimal, salvo "12.500", que son miles. */
function split(text: string): [int: string, frac: string] {
  const clean = text.replace(/[^\d.,]/g, '')
  const last = Math.max(clean.lastIndexOf(','), clean.lastIndexOf('.'))
  if (last < 0 || /^\d{1,3}(\.\d{3})+$/.test(clean)) return [digits(clean), '']
  return [digits(clean.slice(0, last)), digits(clean.slice(last + 1))]
}

export function parseAmount(text: string, currency: Currency): number | null {
  const [int, frac] = split(text)
  if (!int && !frac) return null
  const d = DECIMALS[currency]
  const minor = Number(int + frac.slice(0, d).padEnd(d, '0'))
  return Number.isSafeInteger(minor) ? minor : null
}

export function parseRate(text: string): number | null {
  const [int, frac] = split(text)
  const value = Number(`${int || 0}.${frac || 0}`)
  return Number.isFinite(value) && value > 0 ? value : null
}

/** Ordena lo que se va tipeando: agrupa miles y corta decimales de más. Acá el punto siempre es de miles. */
export function tidyAmount(text: string, decimals: number) {
  const [head = '', ...rest] = text.split(',')
  const int = digits(head).replace(/^0+(?=\d)/, '').slice(0, 12)
  if (!decimals || !rest.length) return group(int)
  return `${group(int) || '0'},${digits(rest.join('')).slice(0, decimals)}`
}

const rateOf = (currency: Currency, rates: Rates) => (currency === 'ARS' ? 1 : rates[currency])

/** null si falta alguna cotización. */
export function convert(minor: number, from: Currency, to: Currency, rates: Rates): number | null {
  if (from === to) return minor
  const a = rateOf(from, rates)
  const b = rateOf(to, rates)
  if (!a || !b) return null
  return Math.round(((minor / 10 ** DECIMALS[from]) * a * 10 ** DECIMALS[to]) / b)
}

/** Texto de otro lado ("12,500.50", "$ 12500.5") -> entero y coma decimal. */
export function plainAmount(text: string) {
  const [int, frac] = split(text)
  return frac ? `${int},${frac}` : int
}

/**
 * Un cambio en un campo de monto -> texto con miles agrupados.
 * `inserted` es lo que entró en ese cambio: una tecla, varias juntas (dictado, autocompletar) o null si no se sabe.
 */
export function editAmount(text: string, caret: number, inserted: string | null, decimals: number) {
  // El punto del teclado es coma decimal; los puntos que ya estaban son de miles.
  if (inserted === null) text = plainAmount(text)
  else if (inserted) text = text.slice(0, caret - inserted.length) + (/^[.,]$/.test(inserted) ? ',' : plainAmount(inserted)) + text.slice(caret)
  return tidyAmount(text, decimals)
}

/** Cotización entre dos montos, siempre "1 de la moneda más fuerte = tanto de la otra". */
export function rateLabel(a: number, from: Currency, b: number, to: Currency) {
  const ratio = a / 10 ** DECIMALS[from] / (b / 10 ** DECIMALS[to])
  const [strong, weak, value] = ratio >= 1 ? [to, from, ratio] : [from, to, 1 / ratio]
  return `1 ${strong} = ${SYMBOL[weak]}\u00a0${formatRate(value)}`
}

export const formatRate = (value: number) =>
  value.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: value < 10 ? 4 : 2 })
