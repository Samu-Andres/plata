import { useState } from 'react'
import { isoDate } from './dates'
import type { Fixed } from './ledger'
import { CURRENCIES, DECIMALS, parseAmount, toInput, type Currency } from './money'
import type { Store } from './store'
import { AmountInput, button, cx, Field, field, Sheet } from './ui'

export function FixedSheet({ item, store: { state, save }, onClose }: { item?: Fixed; store: Pick<Store, 'state' | 'save'>; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [currency, setCurrency] = useState<Currency>(item?.currency ?? 'ARS')
  const [amountText, setAmountText] = useState(item ? toInput(item.amount, item.currency).replace(/,00$/, '') : '')
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? (state.categories.find((c) => c.id === 'internet') ?? state.categories[0]!).id)
  const [date, setDate] = useState(item?.date ?? isoDate())
  const [error, setError] = useState('')
  // Fijo desde que se abre: reintentar un guardado nunca lo duplica.
  const [id] = useState(() => item?.id ?? crypto.randomUUID())
  const others = state.fixed.filter((f) => f.id !== id)

  async function store(fixed: Fixed[]) {
    try {
      await save({ fixed })
      onClose()
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    }
  }
  function submit() {
    const amount = parseAmount(amountText, currency)
    if (!name.trim()) return setError('Escribí un nombre.')
    if (!amount) return setError('Escribí el monto.')
    if (!date) return setError('Elegí el día de cobro.')
    void store([...others, { id, name: name.trim(), amount, currency, categoryId, date }])
  }

  return (
    <Sheet
      title={item ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
          <button type="submit" className={cx(button.primary, 'w-full')}>Guardar</button>
        </>
      }
    >
      <Field label="Nombre">
        <input data-autofocus={item ? undefined : true} className={field} placeholder="Starlink" value={name} maxLength={30} enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Monto">
          <AmountInput className={cx(field, 'text-xl font-semibold tabular-nums')} placeholder="0" decimals={DECIMALS[currency]} value={amountText} onValue={setAmountText} />
        </Field>
        <Field label="Moneda">
          <select className={field} value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Día de cobro"><input type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Field label="Categoría">
        <select className={field} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {state.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </Field>
      <p className="text-sm text-muted">Es por única vez. Aparece en la pantalla principal hasta que toques “Registrar pago”.</p>
      {item && (
        <button
          type="button"
          className={cx(button.plain, 'w-full text-danger')}
          onClick={() => { if (confirm(`¿Borrar “${item.name}”? Si ya lo pagaste, ese gasto queda.`)) void store(others) }}
        >
          Borrar gasto fijo
        </button>
      )}
    </Sheet>
  )
}
