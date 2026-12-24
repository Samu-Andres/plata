import { useState } from 'react'
import { shortDateTime } from './dates'
import { FOREIGN, type Quotes } from './ledger'
import { formatRate, parseRate, type Foreign } from './money'
import type { Store } from './store'
import { AmountInput, button, cx, Field, field, Sheet } from './ui'

const LABEL: Record<Foreign, string> = { USD: '1 USD (bolsa, compra)', USDs: '1 USDs (cripto, compra)', CLP: '1 peso chileno' }

export function QuotesSheet({ store: { state, save, refreshQuotes, quotesOk }, onClose }: { store: Store; onClose: () => void }) {
  const [edited, setEdited] = useState<Partial<Record<Foreign, string>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    const quotes: Quotes = {}
    for (const c of FOREIGN) {
      if (edited[c] === undefined) continue
      const value = parseRate(edited[c])
      if (!value) return setError(`Revisá la cotización de ${c}.`)
      quotes[c] = { value, at: new Date().toISOString(), manual: true }
    }
    try {
      await save({ quotes })
      onClose()
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    }
  }

  return (
    <Sheet
      title="Cotizaciones"
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
          <button type="submit" className={cx(button.primary, 'w-full')}>Guardar</button>
        </>
      }
    >
      <p className="text-sm text-muted">
        En pesos argentinos. Se actualizan solas con internet, y eso reemplaza lo que escribas acá. Los movimientos ya anotados conservan la suya.
      </p>
      {FOREIGN.map((c) => {
        const quote = state.quotes[c]
        return (
          <Field key={c} label={LABEL[c]} hint={quote ? `${quote.manual ? 'Escrita a mano' : 'dolarapi.com'} · ${shortDateTime(quote.at)}` : 'Sin cotización guardada'}>
            <AmountInput
              className={cx(field, 'text-xl font-semibold tabular-nums')}
              placeholder="0"
              decimals={4}
              value={edited[c] ?? (quote ? formatRate(quote.value) : '')}
              onValue={(text) => setEdited({ ...edited, [c]: text })}
            />
          </Field>
        )
      })}
      <button
        type="button"
        disabled={busy}
        className={cx(button.plain, 'w-full disabled:opacity-60')}
        onClick={async () => {
          setBusy(true)
          setEdited({})
          await refreshQuotes().finally(() => setBusy(false))
        }}
      >
        {busy ? 'Actualizando…' : 'Actualizar ahora'}
      </button>
      {!quotesOk && !busy && <p className="text-sm text-muted">No se pudieron traer todas. Quedan las últimas guardadas.</p>}
    </Sheet>
  )
}
