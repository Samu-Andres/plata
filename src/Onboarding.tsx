import { useState } from 'react'
import { importJson } from './backup'
import type { Account } from './ledger'
import { DECIMALS, parseAmount, type Currency } from './money'
import { ImportButton } from './Settings'
import type { Store } from './store'
import { AmountInput, button, COLORS, cx, DEFAULT_CATEGORIES } from './ui'

const SUGGESTED: { name: string; currency: Currency; credit?: boolean }[] = [
  { name: 'ARQ', currency: 'USDs' },
  { name: 'Prex', currency: 'USD' },
  { name: 'Efectivo pesos', currency: 'ARS' },
  { name: 'Efectivo Chile', currency: 'CLP' },
  { name: 'Tarjeta Black', currency: 'ARS', credit: true },
]

export function Onboarding({ store }: { store: Store }) {
  const [rows, setRows] = useState(() => SUGGESTED.map((s) => ({ ...s, use: true, text: '' })))
  const [error, setError] = useState('')
  const update = (i: number, change: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (i === j ? { ...r, ...change } : r)))

  async function start() {
    const accounts = rows.flatMap((r, i): Account[] =>
      r.use ? [{ id: crypto.randomUUID(), name: r.name, currency: r.currency, color: COLORS[i]!, initial: parseAmount(r.text, r.currency) ?? 0, archived: false, ...(r.credit && { credit: true }) }] : [])
    if (!accounts.length) return setError('Dejá al menos una cuenta marcada.')
    try {
      await store.save({ accounts, categories: DEFAULT_CATEGORIES, prefs: { startedAt: Date.now() } })
    } catch {
      setError('No se pudo guardar en este dispositivo. ¿Estás en modo privado?')
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-5 px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">¿Cuánto tenés hoy?</h1>
        <p className="mt-2 text-muted">Completá el saldo de cada cuenta. Lo que dejes vacío arranca en cero, y después podés cambiar todo.</p>
      </div>
      <InstallNotice />
      <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); start() }}>
        <div className="divide-y divide-line rounded-2xl bg-surface">
          {rows.map((r, i) => (
            <div key={r.name} className="flex items-center gap-2 px-3 py-2">
              <label className={cx('flex min-h-12 min-w-0 flex-1 items-center gap-3', !r.use && 'opacity-50')}>
                <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={r.use} onChange={(e) => update(i, { use: e.target.checked })} />
                <span className="truncate font-medium">{r.name}</span>
              </label>
              {r.credit ? <span className="text-sm text-muted">Crédito, sin saldo</span> : <AmountInput
                aria-label={`Saldo de ${r.name} en ${r.currency}`}
                placeholder="0"
                disabled={!r.use}
                decimals={DECIMALS[r.currency]}
                value={r.text}
                onValue={(text) => update(i, { text })}
                className="min-h-12 w-32 rounded-xl bg-bg px-3 text-right text-lg font-semibold tabular-nums disabled:opacity-50"
              />}
              <span className="w-11 text-sm text-muted">{r.currency}</span>
            </div>
          ))}
        </div>
        <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
        <button type="submit" className={cx(button.primary, 'w-full')}>Empezar</button>
      </form>
      <ImportButton
        className={cx(button.quiet, 'w-full text-muted')}
        onFile={(file) => importJson(file, store).catch((e: Error) => setError(e.message))}
      />
    </main>
  )
}

/** En iPhone, Safari y la app instalada guardan por separado: hay que instalar antes de cargar. */
export function InstallNotice() {
  const ios = /iPhone|iPad/.test(navigator.userAgent)
  if (!ios || matchMedia('(display-mode: standalone)').matches) return null
  return (
    <p className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
      <strong className="font-semibold">Primero instalala.</strong> En Safari tocá Compartir (si no lo ves, está en el botón ≡ de la barra) → “Ver más” → “Agregar a
      Inicio”, y abrila desde el ícono. Lo que cargues acá en Safari no pasa a la app instalada, y Safari puede borrarlo.
    </p>
  )
}
