import type { Account, Category, Data, Fixed, Movement, Quotes } from './ledger'
import type { Currency } from './money'

export type Prefs = {
  startedAt?: number
  lastBackupAt?: number
  lastAccountId?: string
  lastCurrency?: Currency
  totalIn?: 'ARS' | 'USD'
}
export type State = Data & { prefs: Prefs }
export type Patch = {
  accounts?: Account[]
  categories?: Category[]
  fixed?: Fixed[]
  movements?: Movement[]
  removeMovement?: string
  /** Se combinan con lo guardado. */
  quotes?: Quotes
  prefs?: Prefs
}

// Todas las páginas de usuario.github.io comparten origen: el nombre tiene que ser propio.
const NAME = 'plata-gastos'

let connection: Promise<IDBDatabase> | null = null

function open() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('movements', { keyPath: 'id' })
      request.result.createObjectStore('meta')
    }
    request.onsuccess = () => {
      request.result.onclose = () => (connection = null)
      resolve(request.result)
    }
    request.onerror = () => {
      connection = null
      reject(request.error)
    }
  }))
}

/** Una transacción: se guarda todo o nada, y resuelve recién cuando terminó de guardarse. */
async function run<T>(mode: IDBTransactionMode, work: (movements: IDBObjectStore, meta: IDBObjectStore) => T, retry = true): Promise<T> {
  try {
    const db = await open()
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['movements', 'meta'], mode)
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error ?? new Error('Transacción cancelada'))
      const result = work(tx.objectStore('movements'), tx.objectStore('meta'))
    })
  } catch (error) {
    if (!retry) throw error
    // iOS puede cortar la conexión con la app en segundo plano: se reabre una vez.
    connection = null
    return run(mode, work, false)
  }
}

export async function load(): Promise<State> {
  const r = await run('readonly', (movements, meta) => ({
    movements: movements.getAll(),
    accounts: meta.get('accounts'),
    categories: meta.get('categories'),
    fixed: meta.get('fixed'),
    quotes: meta.get('quotes'),
    prefs: meta.get('prefs'),
  }))
  return {
    movements: r.movements.result,
    accounts: r.accounts.result ?? [],
    categories: r.categories.result ?? [],
    fixed: r.fixed.result ?? [],
    quotes: r.quotes.result ?? {},
    prefs: r.prefs.result ?? {},
  }
}

export const write = (patch: Patch) =>
  run('readwrite', (movements, meta) => {
    patch.movements?.forEach((m) => movements.put(m))
    if (patch.removeMovement) movements.delete(patch.removeMovement)
    if (patch.accounts) meta.put(patch.accounts, 'accounts')
    if (patch.categories) meta.put(patch.categories, 'categories')
    if (patch.fixed) meta.put(patch.fixed, 'fixed')
    for (const key of ['quotes', 'prefs'] as const) {
      if (!patch[key]) continue
      const old = meta.get(key)
      old.onsuccess = () => meta.put({ ...old.result, ...patch[key] }, key)
    }
  })

/** Reemplaza todo en una sola transacción. Sin estado, deja la app como recién instalada. */
export const replaceAll = (state?: State) =>
  run('readwrite', (movements, meta) => {
    movements.clear()
    meta.clear()
    if (!state) return
    state.movements.forEach((m) => movements.put(m))
    for (const key of ['accounts', 'categories', 'fixed', 'quotes', 'prefs'] as const) meta.put(state[key], key)
  })
