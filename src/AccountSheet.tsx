import { useState } from 'react'
import { balances, type Account } from './ledger'
import { CURRENCIES, DECIMALS, format, parseAmount, toInput, type Currency } from './money'
import type { Store } from './store'
import { AmountInput, button, COLORS, cx, Field, field, Sheet } from './ui'

const CURRENCY_NAME: Record<Currency, string> = {
  ARS: 'ARS · Peso argentino', USD: 'USD · Dólar', USDs: 'USDs · Dólar digital', CLP: 'CLP · Peso chileno',
}

export function AccountSheet({ account, store: { state, save }, onClose }: { account?: Account; store: Pick<Store, 'state' | 'save'>; onClose: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [currency, setCurrency] = useState<Currency>(account?.currency ?? 'ARS')
  const [initial, setInitial] = useState(account?.initial ? toInput(account.initial, account.currency).replace(/,00$/, '') : '')
  const [credit, setCredit] = useState(account?.credit ?? false)
  const [color, setColor] = useState(account?.color ?? COLORS[state.accounts.length % COLORS.length]!)
  const [error, setError] = useState('')
  const used = !!account && state.movements.some((m) => m.accountId === account.id || (m.type === 'cambio' && m.toId === account.id))

  async function submit(archived = account?.archived ?? false) {
    if (!name.trim()) return setError('Escribí un nombre.')
    const next: Account = {
      id: account?.id ?? crypto.randomUUID(), name: name.trim(), currency, color, archived,
      ...(credit ? { credit, initial: 0 } : { initial: parseAmount(initial, currency) ?? 0 }),
    }
    try {
      await save({ accounts: account ? state.accounts.map((a) => (a.id === next.id ? next : a)) : [...state.accounts, next] })
      onClose()
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    }
  }

  return (
    <Sheet
      title={account ? 'Editar cuenta' : 'Nueva cuenta'}
      onClose={onClose}
      onSubmit={() => submit()}
      footer={
        <>
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
          <button type="submit" className={cx(button.primary, 'w-full')}>Guardar</button>
        </>
      }
    >
      <Field label="Nombre">
        <input data-autofocus={account ? undefined : true} className={field} value={name} maxLength={30} enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Moneda" hint={used ? 'No se puede cambiar porque la cuenta ya tiene movimientos.' : undefined}>
        <select className={cx(field, 'disabled:opacity-60')} value={currency} disabled={used} onChange={(e) => setCurrency(e.target.value as Currency)}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{CURRENCY_NAME[c]}</option>)}
        </select>
      </Field>
      <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-4">
        <input type="checkbox" className="size-5 shrink-0 accent-ink" checked={credit} onChange={(e) => setCredit(e.target.checked)} />
        <span className="font-medium">Es tarjeta de crédito</span>
      </label>
      {credit ? (
        <p className="text-sm text-muted">No tiene saldo ni suma al total: junta lo que tenés que pagar. Cuando la pagues, anotá un Cambio desde la cuenta que usaste hacia la tarjeta.</p>
      ) : <Field
        label="Saldo inicial"
        hint={account && used ? `Es lo que había antes del primer movimiento. Saldo actual: ${format(balances(state.accounts, state.movements).get(account.id)!, account.currency)}` : undefined}
      >
        <AmountInput className={cx(field, 'text-xl font-semibold tabular-nums')} placeholder="0" decimals={DECIMALS[currency]} value={initial} onValue={setInitial} />
      </Field>}
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-muted">Color</legend>
        <div className="grid grid-cols-8 gap-1">
          {COLORS.map((c, i) => (
            <label key={c} className="grid h-11 place-items-center rounded-xl has-checked:bg-surface has-checked:outline-2 has-checked:outline-ink">
              <input type="radio" name="color" aria-label={`Color ${i + 1}`} className="sr-only" checked={color === c} onChange={() => setColor(c)} />
              <span className="size-7 rounded-full" style={{ background: c }} />
            </label>
          ))}
        </div>
      </fieldset>
      {account && (
        <button type="button" className={cx(button.plain, 'w-full')} onClick={() => submit(!account.archived)}>
          {account.archived ? 'Volver a usar esta cuenta' : 'Archivar cuenta'}
        </button>
      )}
      {account && !account.archived && <p className="text-sm text-muted">Archivada no suma al total ni aparece para anotar. Sus movimientos quedan.</p>}
    </Sheet>
  )
}
