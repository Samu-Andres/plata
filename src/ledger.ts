import { convert, CURRENCIES, DECIMALS, format, type Currency, type Foreign, type Rates } from './money'

/** Todos los montos son enteros en la unidad mínima de su moneda. */
export type Account = {
  id: string; name: string; currency: Currency; color: string; initial: number; archived: boolean
  /** Tarjeta de crédito: no tiene plata, acumula lo que hay que pagar (saldo negativo). */
  credit?: boolean
}
export type Category = { id: string; name: string; icon: string }
/** Gasto previsto que se paga una sola vez. Está pagado si algún gasto lo señala con `fixedId`. */
export type Fixed = { id: string; name: string; amount: number; currency: Currency; categoryId: string; date: string }
export type Quote = { value: number; at: string; manual: boolean }
export type Quotes = Partial<Record<Foreign, Quote>>

type Base = {
  id: string
  /** AAAA-MM-DD, fecha local */
  date: string
  createdAt: number
  note: string
  accountId: string
  /** Cotizaciones vigentes al anotarlo: que cambie el dólar no toca movimientos viejos. */
  rates: Rates
}
export type Gasto = Base & { type: 'gasto'; categoryId: string; amount: number; currency: Currency; charged: number; fixedId?: string }
export type Ingreso = Base & { type: 'ingreso'; amount: number }
export type Cambio = Base & { type: 'cambio'; toId: string; out: number; in: number }
export type Movement = Gasto | Ingreso | Cambio
export type Data = { accounts: Account[]; categories: Category[]; movements: Movement[]; fixed: Fixed[]; quotes: Quotes }

export const FOREIGN = ['USD', 'USDs', 'CLP'] as const satisfies readonly Foreign[]

export function ratesOf(quotes: Quotes): Rates {
  const rates: Rates = {}
  for (const c of FOREIGN) if (quotes[c]) rates[c] = quotes[c].value
  return rates
}

/** El saldo nunca se guarda: siempre sale de acá. */
export function balances(accounts: Account[], movements: Movement[]) {
  const result = new Map(accounts.map((a) => [a.id, a.initial]))
  const add = (id: string, delta: number) => result.set(id, (result.get(id) ?? 0) + delta)
  for (const m of movements) {
    if (m.type === 'gasto') add(m.accountId, -m.charged)
    else if (m.type === 'ingreso') add(m.accountId, m.amount)
    else {
      add(m.accountId, -m.out)
      add(m.toId, m.in)
    }
  }
  return result
}

/** Lo que hay que pagar de una tarjeta de crédito, un texto por cada moneda en que se anotó: sin convertir, para leer lo mismo que se escribió. */
export function owed(card: Account, accounts: Account[], movements: Movement[]): string[] {
  const due = new Map<Currency, number>()
  const add = (c: Currency, amount: number) => due.set(c, (due.get(c) ?? 0) + amount)
  const own = movements.filter((m) => m.accountId === card.id || (m.type === 'cambio' && m.toId === card.id))
  for (const m of own.sort((a, b) => byRecent(b, a))) {
    if (m.type === 'gasto') add(m.currency, m.amount)
    else if (m.type === 'ingreso') add(card.currency, -m.amount)
    else if (m.accountId === card.id) add(card.currency, m.out)
    else {
      // Un pago baja lo anotado en la moneda con la que se pagó; si no hay nada en esa, baja lo de la tarjeta.
      const paid = accounts.find((a) => a.id === m.accountId)!.currency
      if (paid !== card.currency && (due.get(paid) ?? 0) > 0) add(paid, -m.out)
      else add(card.currency, -m.in)
    }
    // Si lo pagado ya cubre todo, no queda una moneda contra otra: solo lo que sobró.
    const left = [...due].map(([c, n]) => (n ? convert(n, c, card.currency, m.rates) : 0))
    const sum = left.reduce<number>((s, n) => s + (n ?? NaN), 0)
    if (sum <= 0 && [...due.values()].some((n) => n < 0)) {
      due.clear()
      add(card.currency, sum)
    }
  }
  const [first, ...rest] = [...due].filter(([, n]) => n).sort(([, a], [, b]) => Math.sign(b) - Math.sign(a))
  if (!first) return [format(0, card.currency)]
  return [format(first[1], first[0]), ...rest.map(([c, n]) => `${n < 0 ? '-' : '+'}\u00a0${format(Math.abs(n), c)}`)]
}

/** Un saldo en la moneda elegida y, en segundo lugar, en la otra. Si la cuenta es de una tercera moneda, el segundo es el suyo. */
export function bothAmounts(a: Account, saldo: number, show: 'ARS' | 'USD', rates: Rates): [main: string, other: string] {
  const own = format(saldo, a.currency)
  // USDs también es dólar: se muestra tal cual, no convertido a USD.
  const ownFirst = a.currency === show || (show === 'USD' && a.currency === 'USDs')
  const to = !ownFirst ? show : show === 'USD' ? 'ARS' : 'USD'
  const value = convert(saldo, a.currency, to, rates)
  if (value === null) return [own, '']
  const converted = `${value ? '≈ ' : ''}${format(to === 'ARS' ? Math.round(value / 100) * 100 : value, to)}`
  return ownFirst ? [own, converted] : [converted, own]
}

export function unpaid(fixed: Fixed[], movements: Movement[]) {
  const paid = new Set(movements.map((m) => (m.type === 'gasto' ? m.fixedId : undefined)))
  return fixed.filter((f) => !paid.has(f.id)).sort((a, b) => a.date.localeCompare(b.date))
}

/** Suma la plata de las cuentas activas en una moneda; las tarjetas de crédito no tienen. Si falta alguna cotización no inventa un total. */
export function total(accounts: Account[], saldos: Map<string, number>, to: Currency, rates: Rates) {
  let value = 0
  const missing = new Set<Foreign>()
  for (const a of accounts) {
    const saldo = saldos.get(a.id) ?? 0
    if (a.archived || a.credit || !saldo) continue
    const converted = convert(saldo, a.currency, to, rates)
    if (converted !== null) value += converted
    else for (const c of [a.currency, to]) if (c !== 'ARS' && !rates[c]) missing.add(c)
  }
  return { value: missing.size ? null : value, missing: [...missing] }
}

export const byRecent = (a: Movement, b: Movement) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt

// ---------- Copia de seguridad ----------

const VERSION = 1

export const toBackup = ({ accounts, categories, movements, fixed, quotes }: Data) =>
  JSON.stringify({ app: 'plata', version: VERSION, exportedAt: new Date().toISOString(), accounts, categories, movements, fixed, quotes }, null, 1)

/** Valida todo antes de devolver algo: o entra la copia completa, o no entra nada. */
export function parseBackup(text: string): Data {
  let raw: any
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es una copia válida.')
  }
  if (raw?.app !== 'plata') throw new Error('Ese archivo no es una copia de esta app.')
  if (raw.version !== VERSION) throw new Error('La copia es de otra versión de la app.')

  const check = (ok: unknown, what: string) => {
    if (!ok) throw new Error(`La copia está dañada (${what}). No se cambió nada.`)
  }
  const str = (v: unknown, what: string) => (check(typeof v === 'string' && v, what), v as string)
  const int = (v: unknown, what: string) => (check(Number.isSafeInteger(v), what), v as number)
  const positive = (v: unknown, what: string) => (check(int(v, what) > 0, what), v as number)
  const list = (v: unknown, what: string) => (check(Array.isArray(v), what), v as any[])
  const currency = (v: unknown) => (check(CURRENCIES.includes(v as Currency), 'moneda'), v as Currency)
  const rate = (v: unknown) => (check(typeof v === 'number' && Number.isFinite(v) && v > 0, 'cotización'), v as number)
  const unique = <T extends { id: string }>(items: T[], what: string) => {
    const ids = new Set(items.map((i) => i.id))
    check(ids.size === items.length, `${what} repetidos`)
    return ids
  }

  const accounts = list(raw.accounts, 'cuentas').map((a): Account => ({
    id: str(a?.id, 'cuenta'),
    name: str(a.name, 'nombre de cuenta'),
    currency: currency(a.currency),
    color: (check(/^#[0-9a-f]{6}$/i.test(a.color), 'color'), a.color),
    initial: (check(int(a.initial, 'saldo inicial') >= 0, 'saldo inicial'), a.initial),
    archived: a.archived === true,
    ...(a.credit === true && { credit: true }),
  }))
  const categories = list(raw.categories, 'categorías').map((c): Category => ({
    id: str(c?.id, 'categoría'),
    name: str(c.name, 'nombre de categoría'),
    icon: str(c.icon, 'ícono'),
  }))
  const accountIds = unique(accounts, 'cuentas')
  const categoryIds = unique(categories, 'categorías')
  const account = (v: unknown) => (check(accountIds.has(v as string), 'cuenta inexistente'), v as string)

  const category = (v: unknown) => (check(categoryIds.has(v as string), 'categoría inexistente'), v as string)
  const day = (v: unknown) => (check(/^\d{4}-\d{2}-\d{2}$/.test(v as string), 'fecha'), v as string)

  // Las copias anteriores a los gastos fijos no traen esta lista.
  const fixed = list(raw.fixed ?? [], 'gastos fijos').map((f): Fixed => ({
    id: str(f?.id, 'gasto fijo'),
    name: str(f.name, 'nombre de gasto fijo'),
    amount: positive(f.amount, 'monto'),
    currency: currency(f.currency),
    categoryId: category(f.categoryId),
    date: day(f.date),
  }))
  const fixedIds = unique(fixed, 'gastos fijos')

  const movements = list(raw.movements, 'movimientos').map((m): Movement => {
    const rates: Rates = {}
    for (const c of FOREIGN) if (m?.rates?.[c] !== undefined) rates[c] = rate(m.rates[c])
    const base = {
      id: str(m?.id, 'movimiento'),
      date: day(m.date),
      createdAt: int(m.createdAt, 'fecha de carga'),
      note: typeof m.note === 'string' ? m.note : '',
      accountId: account(m.accountId),
      rates,
    }
    if (m.type === 'gasto') {
      return {
        ...base, type: 'gasto', categoryId: category(m.categoryId), currency: currency(m.currency),
        amount: positive(m.amount, 'monto'), charged: positive(m.charged, 'monto descontado'),
        ...(fixedIds.has(m.fixedId) && { fixedId: m.fixedId }),
      }
    }
    if (m.type === 'ingreso') return { ...base, type: 'ingreso', amount: positive(m.amount, 'monto') }
    check(m.type === 'cambio' && m.toId !== m.accountId, 'tipo de movimiento')
    return { ...base, type: 'cambio', toId: account(m.toId), out: positive(m.out, 'monto'), in: positive(m.in, 'monto') }
  })
  unique(movements, 'movimientos')

  const quotes: Quotes = {}
  for (const c of FOREIGN) {
    const q = raw.quotes?.[c]
    if (q) quotes[c] = { value: rate(q.value), at: str(q.at, 'cotización'), manual: q.manual === true }
  }
  return { accounts, categories, movements, fixed, quotes }
}

// ---------- CSV ----------

/** Punto y coma, coma decimal y BOM: así lo abre bien una planilla en español. */
export function toCsv({ accounts, categories, movements }: Data) {
  const account = new Map(accounts.map((a) => [a.id, a]))
  const category = new Map(categories.map((c) => [c.id, c.name]))
  const money = (minor: number, c: Currency) => (minor / 10 ** DECIMALS[c]).toFixed(DECIMALS[c]).replace('.', ',')
  // Un texto que empieza con = + - @ se ejecutaría como fórmula en la planilla.
  const text = (s = '') => {
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
    return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
  }
  const rows = [...movements].sort(byRecent).map((m) => {
    const from = account.get(m.accountId)!
    const to = m.type === 'cambio' ? account.get(m.toId)! : undefined
    const [amount, currency, inAccount] =
      m.type === 'gasto' ? [m.amount, m.currency, m.charged] as const
      : m.type === 'ingreso' ? [m.amount, from.currency, m.amount] as const
      : [m.out, from.currency, m.out] as const
    return [
      m.date,
      { gasto: 'Gasto', ingreso: 'Ingreso', cambio: 'Cambio' }[m.type],
      m.type === 'gasto' ? text(category.get(m.categoryId)) : '',
      text(from.name), money(amount, currency), currency, money(inAccount, from.currency), from.currency,
      text(to?.name), m.type === 'cambio' ? money(m.in, to!.currency) : '', to?.currency ?? '',
      ...FOREIGN.map((c) => String(m.rates[c] ?? '').replace('.', ',')),
      text(m.note),
    ].join(';')
  })
  const head = 'Fecha;Tipo;Categoría;Cuenta;Monto;Moneda;Monto en la cuenta;Moneda de la cuenta;Cuenta destino;Monto recibido;Moneda recibida;Cotización USD;Cotización USDs;Cotización CLP;Nota'
  return `\ufeff${[head, ...rows].join('\r\n')}\r\n`
}
