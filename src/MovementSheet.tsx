import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { CategorySheet } from './CategorySheet'
import { isoDate } from './dates'
import { balances, owed, ratesOf, type Account, type Fixed, type Movement } from './ledger'
import { convert, CURRENCIES, DECIMALS, format, parseAmount, rateLabel, toInput, type Currency } from './money'
import type { Store } from './store'
import { AmountInput, button, CategoryIcon, cx, Field, field, Sheet } from './ui'

const TITLE = { gasto: 'Gasto', ingreso: 'Ingreso', cambio: 'Cambio' }
/** Con tarjeta de crédito se arranca en pesos, aunque la cuenta esté en dólares: USD se elige a mano. */
const startIn = (a: Account, currency: Currency) => (a.credit && currency === 'USD' ? 'ARS' : currency)
const editable = (minor: number, currency: Currency) => toInput(minor, currency).replace(/,00$/, '')

export function MovementSheet({ store: { state, save }, movement: old, pay, onClose, onDelete, onQuotes }: {
  store: Pick<Store, 'state' | 'save'>
  movement?: Movement
  /** Gasto fijo que se está pagando: precarga todo menos la cuenta. */
  pay?: Fixed
  onClose: () => void
  onDelete: (movement: Movement) => void
  onQuotes: () => void
}) {
  const { categories, movements, prefs } = state
  const oldTo = old?.type === 'cambio' ? old.toId : undefined
  const accounts = state.accounts.filter((a) => !a.archived || a.id === old?.accountId || a.id === oldTo)
  const byId = (id?: string) => accounts.find((a) => a.id === id)

  const [type, setType] = useState<Movement['type']>(old?.type ?? 'gasto')
  const [accountId, setAccountId] = useState(() => (byId(old?.accountId ?? prefs.lastAccountId) ?? accounts[0]!).id)
  const [toId, setToId] = useState(() => oldTo ?? accounts.find((a) => a.id !== accountId)?.id)
  const account = byId(accountId)!
  const to = byId(toId)

  const [currency, setCurrency] = useState<Currency>(
    old?.type === 'gasto' ? old.currency : pay ? pay.currency : startIn(account, (accountId === prefs.lastAccountId && prefs.lastCurrency) || account.currency),
  )
  const [currencyChosen, setCurrencyChosen] = useState(!!(old || pay))
  const [amountText, setAmountText] = useState(() => {
    if (!old) return pay ? editable(pay.amount, pay.currency) : ''
    return old.type === 'gasto' ? editable(old.amount, old.currency) : editable(old.type === 'cambio' ? old.out : old.amount, account.currency)
  })
  // null = usar lo sugerido por la cotización
  const [otherText, setOtherText] = useState<string | null>(() => (old?.type === 'cambio' && to ? editable(old.in, to.currency) : null))
  const [categoryId, setCategoryId] = useState(old?.type === 'gasto' ? old.categoryId : pay?.categoryId ?? '')
  const [date, setDate] = useState(old?.date ?? isoDate())
  const [note, setNote] = useState(old?.note ?? pay?.name ?? '')
  const [error, setError] = useState('')
  const [newCategory, setNewCategory] = useState(false)
  // Fijo desde que se abre: reintentar un guardado nunca duplica el movimiento.
  const [id] = useState(() => old?.id ?? crypto.randomUUID())
  const saving = useRef(false)

  const from = type === 'gasto' ? currency : account.currency
  const target = type === 'cambio' && to ? to.currency : account.currency
  const differs = type === 'cambio' || from !== target
  const rates = old?.rates ?? ratesOf(state.quotes)
  const amount = parseAmount(amountText, from)

  let suggested = amount ? convert(amount, from, target, rates) : null
  // Al editar solo el monto se mantiene la cotización real que ya tenía ese gasto.
  if (amount && old?.type === 'gasto' && type === 'gasto' && currency === old.currency && accountId === old.accountId)
    suggested = Math.round((old.charged * amount) / old.amount)
  const other = !differs ? amount : otherText === null ? suggested : parseAmount(otherText, target)
  // Lo que se debe de la tarjeta se lee como se anotó: el equivalente solo se pide si no se puede calcular.
  const asksOther = differs && (type === 'cambio' || !account.credit || (!!amount && !suggested))

  const build = (createdAt: number): Movement | null => {
    if (!amount || !other) return null
    const base = { id, createdAt, date, note: note.trim(), accountId, rates }
    const fixedId = old?.type === 'gasto' ? old.fixedId : pay?.id
    if (type === 'gasto') return { ...base, type, categoryId, amount, currency, charged: other, ...(fixedId && { fixedId }) }
    if (type === 'ingreso') return { ...base, type, amount }
    return to ? { ...base, type, toId: to.id, out: amount, in: other } : null
  }

  const rest = useMemo(() => movements.filter((m) => m.id !== old?.id), [movements, old])
  const others = useMemo(() => balances(state.accounts, rest), [state.accounts, rest])
  // Infinity: lo nuevo va después de todo lo de ese día.
  const draft = build(old?.createdAt ?? Infinity)
  const after = (a: Account) => (others.get(a.id) ?? 0) + (draft ? balances([{ ...a, initial: 0 }], [draft]).get(a.id)! : 0)
  const saldo = after(account)
  const text = (a: Account) => (a.credit ? owed(a, state.accounts, draft ? [...rest, draft] : rest).join(' ') : format(after(a), a.currency))
  const takes = account.credit ? 'se suma a' : 'se descuenta de'

  function pickAccount(id: string) {
    if (id === toId) setToId(accountId)
    setAccountId(id)
    setOtherText(null)
    if (!currencyChosen) setCurrency(startIn(byId(id)!, byId(id)!.currency))
  }
  function pickTo(id: string) {
    if (id === accountId) return pickAccount(toId!)
    setToId(id)
    setOtherText(null)
  }

  async function submit() {
    const movement = build(old?.createdAt ?? Date.now())
    const problem =
      !amount ? 'Escribí el monto.'
      : type === 'gasto' && !categoryId ? 'Elegí una categoría.'
      : !movement ? `Escribí cuánto ${type === 'cambio' ? `entra en ${to?.name}` : `${takes} ${account.name}`}.`
      : !date ? 'Elegí la fecha.'
      : ''
    setError(problem)
    if (problem || !movement || saving.current) return
    saving.current = true
    try {
      const remember = !old && !pay && type === 'gasto'
      await save({ movements: [movement], prefs: remember ? { lastAccountId: accountId, lastCurrency: currency } : undefined })
      onClose()
    } catch {
      setError('No se pudo guardar. Lo que escribiste sigue acá: probá de nuevo.')
    } finally {
      saving.current = false
    }
  }

  const title = old ? `Editar ${TITLE[type].toLowerCase()}` : pay ? 'Registrar pago' : (
    <div className="flex rounded-xl bg-line/70 p-0.5 text-sm">
      {(['gasto', 'ingreso', 'cambio'] as const).map((t) => (
        <button
          key={t}
          type="button"
          aria-pressed={type === t}
          disabled={t === 'cambio' && accounts.length < 2}
          className="min-h-11 rounded-[0.65rem] px-3 text-muted disabled:opacity-40 aria-pressed:bg-surface aria-pressed:text-ink"
          onClick={() => {
            setType(t)
            setOtherText(null)
            setError('')
          }}
        >
          {TITLE[t]}
        </button>
      ))}
    </div>
  )

  return (
    <Sheet
      title={title}
      onClose={onClose}
      onSubmit={submit}
      end={old && (
        <button type="button" aria-label="Borrar" className={cx(button.quiet, 'grid place-items-center text-danger')} onClick={() => onDelete(old)}>
          <Trash2 className="size-5" aria-hidden />
        </button>
      )}
      footer={
        <>
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
          <p className={cx('text-sm', saldo < 0 && !account.credit ? 'font-medium text-danger' : 'text-muted')}>
            {account.name} {account.credit ? 'a pagar:' : !draft ? 'tiene' : saldo < 0 ? 'queda en negativo:' : 'queda en'} <span className="tabular-nums">{text(account)}</span>
            {type === 'cambio' && to && <> · {to.name} {to.credit && 'a pagar: '}<span className="tabular-nums">{text(to)}</span></>}
          </p>
          <button type="submit" className={cx(button.primary, 'w-full')}>Guardar</button>
        </>
      }
    >
      <div className="flex items-center gap-2">
        <AmountInput
          data-autofocus={pay ? undefined : true}
          aria-label={type === 'cambio' ? 'Monto que sale' : 'Monto'}
          placeholder="0"
          decimals={DECIMALS[from]}
          value={amountText}
          onValue={(text) => {
            setAmountText(text)
            if (type === 'gasto') setOtherText(null)
          }}
          className="min-w-0 flex-1 bg-transparent py-1 text-5xl font-semibold tracking-tight tabular-nums outline-none placeholder:text-muted/50"
        />
        {type === 'gasto' ? (
          <select
            aria-label="Moneda del gasto"
            className="min-h-12 rounded-2xl border border-line bg-surface pl-4 text-base font-semibold"
            value={currency}
            onChange={(e) => {
              setCurrency(e.target.value as Currency)
              setCurrencyChosen(true)
              setOtherText(null)
            }}
          >
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        ) : (
          <span className="px-2 font-semibold text-muted">{from}</span>
        )}
      </div>

      {type === 'gasto' && (
        <fieldset>
          <legend className="sr-only">Categoría</legend>
          <div className="grid grid-cols-5 gap-x-1 gap-y-2">
            {categories.map((c) => (
              <label key={c.id} className="group flex min-w-0 flex-col items-center gap-1 rounded-xl text-xs has-focus-visible:outline-2">
                <input type="radio" name="categoria" className="sr-only" checked={categoryId === c.id} onChange={() => { setCategoryId(c.id); setError('') }} />
                <span className="grid h-11 w-full place-items-center rounded-xl bg-surface group-has-checked:bg-ink group-has-checked:text-bg">
                  <CategoryIcon icon={c.icon} />
                </span>
                <span className="w-full truncate text-center text-muted group-has-checked:font-semibold group-has-checked:text-ink">{c.name}</span>
              </label>
            ))}
            <button type="button" className="flex flex-col items-center gap-1 text-xs text-muted" onClick={() => setNewCategory(true)}>
              <span className="grid h-11 w-full place-items-center rounded-xl border border-dashed border-muted/50"><Plus className="size-5" aria-hidden /></span>
              Nueva
            </button>
          </div>
        </fieldset>
      )}

      <AccountPicker label={type === 'gasto' ? 'Pagué con' : type === 'ingreso' ? 'Entra en' : 'Sale de'} compact={type === 'gasto'} name="cuenta" accounts={accounts} value={accountId} onPick={pickAccount} />
      {type === 'cambio' && <AccountPicker label="Entra en" name="destino" accounts={accounts} value={toId} onPick={pickTo} />}

      {asksOther && (
        <Field
          label={type === 'cambio' ? `Cuánto entra (${target})` : `${takes[0]!.toUpperCase()}${takes.slice(1)} ${account.name} (${target})`}
          hint={
            amount && other ? (
              <span className="tabular-nums">{rateLabel(amount, from, other, target)}{otherText === null ? ' · sugerido, podés corregirlo' : ''}</span>
            ) : amount && suggested === null && otherText === null ? (
              <>No hay cotización guardada: escribí el monto real o <button type="button" className="min-h-11 font-medium text-ink underline" onClick={onQuotes}>cargá la cotización</button>.</>
            ) : undefined
          }
        >
          <AmountInput
            className={cx(field, 'text-xl font-semibold tabular-nums')}
            placeholder="0"
            decimals={DECIMALS[target]}
            value={otherText ?? (suggested === null ? '' : editable(suggested, target))}
            onValue={setOtherText}
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-3 pb-2">
        <Field label="Fecha"><input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Nota (opcional)"><input className={field} value={note} maxLength={200} enterKeyHint="done" onChange={(e) => setNote(e.target.value)} /></Field>
      </div>

      {newCategory && (
        <CategorySheet categories={categories} save={save} onClose={() => setNewCategory(false)} onSaved={setCategoryId} />
      )}
    </Sheet>
  )
}

function AccountPicker({ label, compact, name, accounts, value, onPick }: {
  label: string
  /** Esconde el rótulo mientras el teclado está abierto. */
  compact?: boolean
  name: string
  accounts: Account[]
  value?: string
  onPick: (id: string) => void
}) {
  const row = useRef<HTMLDivElement>(null)
  // La cuenta elegida puede quedar fuera de la vista. En un efecto: recién ahí la hoja está abierta y se puede medir.
  useEffect(() => {
    const chosen = row.current!.querySelector<HTMLElement>('label:has(:checked)')
    if (chosen) row.current!.scrollLeft = chosen.offsetLeft - row.current!.offsetLeft - 60
  }, [value])
  return (
    <fieldset className="min-w-0" aria-label={label}>
      <legend className={cx('mb-1.5 text-sm font-medium text-muted', compact && 'in-[.keyboard]:hidden')}>{label}</legend>
      <div ref={row} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
        {accounts.map((a) => (
          <label
            key={a.id}
            className="relative flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-surface px-3 font-medium has-checked:bg-ink has-checked:text-bg has-focus-visible:outline-2"
          >
            <input type="radio" name={name} className="sr-only" checked={value === a.id} onChange={() => onPick(a.id)} />
            <span className="size-2.5 rounded-full ring-1 ring-white/30" style={{ background: a.color }} />
            {a.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
