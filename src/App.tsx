import { useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowDownLeft, ArrowLeftRight, Plus, Settings as Gear } from 'lucide-react'
import { AccountSheet } from './AccountSheet'
import { backupDue, exportJson } from './backup'
import { dayLabel, dueLabel, shortDateTime } from './dates'
import type { State } from './db'
import { balances, balanceText, byRecent, FOREIGN, ratesOf, total, unpaid, type Account, type Fixed, type Movement, type Quotes } from './ledger'
import { convert, format, formatRate } from './money'
import { MovementSheet } from './MovementSheet'
import { InstallNotice, Onboarding } from './Onboarding'
import { QuotesSheet } from './QuotesSheet'
import { Settings } from './Settings'
import { useStore, type Store } from './store'
import { BigMoney, button, CategoryIcon, cx } from './ui'

const PAGE = 100

export function App() {
  const { state, failed, ...rest } = useStore()
  if (!state)
    return failed ? (
      <p className="p-6">No se pudieron leer los datos guardados. Cerrá la app y volvé a abrirla. No borres los datos del sitio: ahí están tus movimientos.</p>
    ) : null
  const store = { state, ...rest }
  return state.accounts.length ? <Home store={store} /> : <Onboarding store={store} />
}

type Open = { sheet: 'movement'; movement?: Movement; pay?: Fixed } | { sheet: 'settings' | 'account' } | null

function Home({ store }: { store: Store }) {
  const { state, save, quotesOk } = store
  const { accounts, movements, categories, quotes, prefs } = state
  const [open, setOpen] = useState<Open>(null)
  const [quotesOpen, setQuotesOpen] = useState(false)
  const [accountFilter, setAccountFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [deleted, setDeleted] = useState<Movement | null>(null)
  const [problem, setProblem] = useState('')
  const [backupLater, setBackupLater] = useState(false)

  const saldos = useMemo(() => balances(accounts, movements), [accounts, movements])
  const saldo = (a: Account) => balanceText(a, saldos.get(a.id) ?? 0)
  const rates = ratesOf(quotes)
  const active = accounts.filter((a) => !a.archived)
  const totalIn = prefs.totalIn ?? 'ARS'
  const pending = unpaid(state.fixed, movements)
  const sum = total(accounts, saldos, totalIn, rates)

  const shown = useMemo(
    () =>
      movements
        .filter((m) => !accountFilter || m.accountId === accountFilter || (m.type === 'cambio' && m.toId === accountFilter))
        .filter((m) => !categoryFilter || (m.type === 'gasto' && m.categoryId === categoryFilter))
        .sort(byRecent),
    [movements, accountFilter, categoryFilter],
  )
  const days = new Map<string, Movement[]>()
  for (const m of shown.slice(0, limit)) days.set(m.date, [...(days.get(m.date) ?? []), m])

  const attempt = (work: Promise<unknown>) => work.then(() => setProblem(''), () => setProblem('No se pudo guardar. Probá de nuevo.'))

  async function remove(movement: Movement) {
    setOpen(null)
    await attempt(save({ removeMovement: movement.id }).then(() => setDeleted(movement)))
  }
  async function undo() {
    if (deleted) await attempt(save({ movements: [deleted] }).then(() => setDeleted(null)))
  }

  return (
    <>
      <div className="mx-auto max-w-5xl px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(7rem+env(safe-area-inset-bottom))] md:grid md:grid-cols-[5fr_6fr] md:items-start md:gap-10 md:pt-8">
        <div className="md:sticky md:top-8">
          <header>
            <div className="flex items-center justify-between">
              <h1 className="font-medium text-muted">Total estimado</h1>
              <div className="flex items-center gap-1">
                <div className="flex rounded-xl bg-line/70 p-0.5 text-sm">
                  {(['ARS', 'USD'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={totalIn === c}
                      className="min-h-11 rounded-[0.65rem] px-3 text-muted aria-pressed:bg-surface aria-pressed:text-ink"
                      onClick={() => attempt(save({ prefs: { totalIn: c } }))}
                    >
                      {c === 'ARS' ? 'Pesos' : 'Dólares'}
                    </button>
                  ))}
                </div>
                <button type="button" aria-label="Ajustes" className={cx(button.quiet, 'grid place-items-center')} onClick={() => setOpen({ sheet: 'settings' })}>
                  <Gear className="size-5" aria-hidden />
                </button>
              </div>
            </div>
            {sum.value !== null ? (
              <div className="mt-1"><BigMoney text={format(sum.value, totalIn)} max="3rem" /></div>
            ) : (
              <p className="mt-2 text-lg">
                Falta la cotización de {new Intl.ListFormat('es').format(sum.missing)}.{' '}
                <button type="button" className="min-h-11 font-semibold underline" onClick={() => setQuotesOpen(true)}>Escribirla</button>
              </p>
            )}
            <button type="button" className="mt-1 min-h-11 text-left text-sm text-muted" onClick={() => setQuotesOpen(true)}>
              <QuotesLine quotes={quotes} ok={quotesOk} />
            </button>
          </header>

          <div className="mt-3 space-y-3 empty:hidden">
            <InstallNotice />
            {backupDue(state) && !backupLater && (
              <div className="rounded-2xl border border-line bg-surface px-4 py-3">
                <p className="text-sm">{prefs.lastBackupAt ? 'Pasó más de una semana desde tu última copia.' : 'Todavía no hiciste ninguna copia.'} Si perdés el teléfono, se pierde todo.</p>
                <div className="mt-1 flex gap-2">
                  <button type="button" className={cx(button.quiet, '-ml-2 font-semibold underline')} onClick={() => attempt(exportJson(store))}>Hacer copia</button>
                  <button type="button" className={cx(button.quiet, 'text-muted')} onClick={() => setBackupLater(true)}>Más tarde</button>
                </div>
              </div>
            )}
          </div>

          <section aria-label="Cuentas" className="mt-4 grid grid-cols-2 gap-2.5">
            {active.map((a) => {
              const inPesos = a.currency === 'ARS' || a.credit ? null : convert(saldos.get(a.id) ?? 0, a.currency, 'ARS', rates)
              const selected = accountFilter === a.id
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={selected}
                  className={cx(
                    'flex min-h-26 min-w-0 flex-col justify-between rounded-2xl p-3.5 text-left text-white transition-opacity',
                    accountFilter && !selected && 'opacity-45',
                  )}
                  style={{ background: a.color }}
                  onClick={() => { setAccountFilter(selected ? '' : a.id); setLimit(PAGE) }}
                >
                  <span className="w-full truncate text-sm font-medium">{a.name}</span>
                  <span className="w-full">
                    <BigMoney text={saldo(a)} max="1.25rem" />
                    <span className="block min-h-5 text-sm tabular-nums opacity-85">{a.credit ? 'a pagar' : inPesos ? `≈ ${format(Math.round(inPesos / 100) * 100, 'ARS')}` : ''}</span>
                  </span>
                </button>
              )
            })}
            {!active.length && <button type="button" className={cx(button.plain, 'col-span-2')} onClick={() => setOpen({ sheet: 'account' })}>Crear una cuenta</button>}
          </section>

          {pending.length > 0 && (
            <section aria-label="Gastos fijos por pagar" className="mt-2.5 space-y-2.5">
              {pending.map((f) => (
                <div key={f.id} className="rounded-2xl bg-surface p-3.5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bg">
                      <CategoryIcon icon={categories.find((c) => c.id === f.categoryId)?.icon ?? ''} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{f.name}</span>
                      <span className="block text-sm text-muted">{dueLabel(f.date)}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{format(f.amount, f.currency)}</span>
                  </div>
                  <button
                    type="button"
                    className="mt-3 min-h-11 w-full rounded-xl bg-bg font-medium active:bg-line"
                    onClick={() => setOpen(active.length ? { sheet: 'movement', pay: f } : { sheet: 'account' })}
                  >
                    Registrar pago
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>

        <main className="mt-7 md:mt-0">
          <h2 className="text-lg font-semibold">Movimientos</h2>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <Filter label="Filtrar por cuenta" all="Cuenta: todas" value={accountFilter} options={accounts} onPick={(id) => { setAccountFilter(id); setLimit(PAGE) }} />
            <Filter label="Filtrar por categoría" all="Categoría: todas" value={categoryFilter} options={categories} onPick={(id) => { setCategoryFilter(id); setLimit(PAGE) }} />
          </div>

          {!shown.length && (
            <p className="mt-8 text-center text-muted">
              {movements.length ? 'No hay movimientos con ese filtro.' : 'Tocá + cuando pagues algo y aparece acá.'}
            </p>
          )}
          {[...days].map(([date, list]) => (
            <section key={date} className="mt-5">
              <h3 className="mb-1.5 text-sm font-medium text-muted first-letter:uppercase">{dayLabel(date)}</h3>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
                {list.map((m) => <li key={m.id}><MovementRow movement={m} state={state} onOpen={() => setOpen({ sheet: 'movement', movement: m })} /></li>)}
              </ul>
            </section>
          ))}
          {shown.length > limit && (
            <button type="button" className={cx(button.plain, 'mt-4 w-full')} onClick={() => setLimit(limit + PAGE)}>Ver más</button>
          )}
        </main>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 flex flex-col items-center gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div role="status" className="contents">
          {(problem || deleted) && (
            <div className="pointer-events-auto flex min-h-13 w-full max-w-md items-center justify-between gap-3 rounded-2xl bg-ink pr-1 pl-4 text-bg shadow-lg">
              <span>{problem || 'Movimiento borrado.'}</span>
              {deleted ? (
                <UndoButton key={deleted.id} onUndo={undo} onExpire={() => setDeleted(null)} />
              ) : (
                <button type="button" className="min-h-11 px-3 font-semibold" onClick={() => setProblem('')}>Cerrar</button>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="Anotar movimiento"
          className="pointer-events-auto grid size-17 place-items-center rounded-full bg-signal text-asphalt shadow-lg shadow-black/25 active:brightness-95"
          // flushSync: el foco tiene que pasar dentro del toque para que iOS abra el teclado.
          onClick={() => flushSync(() => setOpen(active.length ? { sheet: 'movement' } : { sheet: 'account' }))}
        >
          <Plus className="size-8" strokeWidth={2.5} aria-hidden />
        </button>
      </div>

      {open?.sheet === 'movement' && (
        <MovementSheet store={store} movement={open.movement} pay={open.pay} onClose={() => setOpen(null)} onDelete={remove} onQuotes={() => setQuotesOpen(true)} />
      )}
      {open?.sheet === 'account' && <AccountSheet store={store} onClose={() => setOpen(null)} />}
      {open?.sheet === 'settings' && <Settings store={store} saldos={saldo} onQuotes={() => setQuotesOpen(true)} onClose={() => setOpen(null)} />}
      {quotesOpen && <QuotesSheet store={store} onClose={() => setQuotesOpen(false)} />}
    </>
  )
}

/** Se va sola a los 10 segundos. */
function UndoButton({ onUndo, onExpire }: { onUndo: () => void; onExpire: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onExpire, 10_000)
    return () => clearTimeout(timer)
  }, [])
  return <button type="button" className="min-h-11 px-3 font-semibold underline" onClick={onUndo}>Deshacer</button>
}

function QuotesLine({ quotes, ok }: { quotes: Quotes; ok: boolean }) {
  const have = FOREIGN.filter((c) => quotes[c])
  if (!have.length) return <>Sin cotizaciones. Tocá para escribirlas.</>
  const oldest = have.map((c) => quotes[c]!.at).sort()[0]!
  return (
    <>
      <span className="block tabular-nums">{have.map((c) => `${c} ${formatRate(quotes[c]!.value)}`).join(' · ')}</span>
      <span className="block">{ok ? 'Cotización' : 'Sin conexión, cotización'} del {shortDateTime(oldest)}</span>
    </>
  )
}

function Filter({ label, all, value, options, onPick }: {
  label: string
  all: string
  value: string
  options: { id: string; name: string }[]
  onPick: (id: string) => void
}) {
  return (
    <select
      aria-label={label}
      className={cx('min-h-11 w-full min-w-0 truncate rounded-xl px-3 text-base', value ? 'bg-ink font-medium text-bg' : 'bg-surface')}
      value={value}
      onChange={(e) => onPick(e.target.value)}
    >
      <option value="">{all}</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  )
}

function MovementRow({ movement: m, state, onOpen }: { movement: Movement; state: State; onOpen: () => void }) {
  const account = state.accounts.find((a) => a.id === m.accountId)!
  let icon, title, detail, amount, second
  if (m.type === 'gasto') {
    const category = state.categories.find((c) => c.id === m.categoryId)
    icon = <CategoryIcon icon={category?.icon ?? ''} />
    title = m.note || category?.name
    detail = m.note ? `${category?.name} · ${account.name}` : account.name
    amount = format(-m.amount, m.currency)
    second = m.currency !== account.currency && format(-m.charged, account.currency)
  } else if (m.type === 'ingreso') {
    icon = <ArrowDownLeft className="size-5" aria-hidden />
    title = m.note || 'Ingreso'
    detail = account.name
    amount = `+${format(m.amount, account.currency)}`
  } else {
    const to = state.accounts.find((a) => a.id === m.toId)!
    icon = <ArrowLeftRight className="size-5" aria-hidden />
    title = m.note || 'Cambio'
    detail = `${account.name} → ${to.name}`
    amount = `+${format(m.in, to.currency)}`
    second = format(-m.out, account.currency)
  }
  return (
    <button type="button" className="flex min-h-16 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-line" onClick={onOpen}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-bg">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
      <span className="text-right tabular-nums">
        <span className={cx('block font-semibold', m.type === 'ingreso' && 'text-ok')}>{amount}</span>
        {second && <span className="block text-sm text-muted">{second}</span>}
      </span>
    </button>
  )
}
