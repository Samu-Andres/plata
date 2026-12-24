import { FOREIGN, type Quotes } from './ledger'

const SOURCE = { USD: 'dolares/bolsa', USDs: 'dolares/cripto', CLP: 'cotizaciones/clp' }

/** Trae las que pueda. Las que fallan no vienen, y la app sigue con la última guardada. */
export async function fetchQuotes(): Promise<Quotes> {
  const quotes: Quotes = {}
  await Promise.all(
    FOREIGN.map(async (c) => {
      try {
        const response = await fetch(`https://dolarapi.com/v1/${SOURCE[c]}`, { signal: AbortSignal.timeout(8000) })
        const { compra, fechaActualizacion } = await response.json()
        if (response.ok && typeof compra === 'number' && compra > 0)
          quotes[c] = { value: compra, at: String(fechaActualizacion), manual: false }
      } catch {
        // Sin internet o respuesta rota: se usa la última guardada.
      }
    }),
  )
  return quotes
}
