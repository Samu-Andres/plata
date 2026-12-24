import { afterEach, expect, test, vi } from 'vitest'
import { fetchQuotes } from './quotes'

afterEach(() => vi.unstubAllGlobals())

const reply = (compra: unknown) => new Response(JSON.stringify({ compra, venta: 9999, fechaActualizacion: '2026-12-24T16:05:00.000Z' }))

test('usa cripto para USDs, bolsa para USD y clp para CLP, siempre compra', async () => {
  vi.stubGlobal('fetch', async (url: string) =>
    reply(url.endsWith('dolares/cripto') ? 1744.32 : url.endsWith('dolares/bolsa') ? 1658.3 : url.endsWith('cotizaciones/clp') ? 1.6049 : null))
  const at = '2026-12-24T16:05:00.000Z'
  expect(await fetchQuotes()).toEqual({
    USDs: { value: 1744.32, at, manual: false },
    USD: { value: 1658.3, at, manual: false },
    CLP: { value: 1.6049, at, manual: false },
  })
})

test('si una falla o viene rota, devuelve solo las buenas', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('cripto')) throw new Error('sin internet')
    return url.endsWith('bolsa') ? reply(1658.3) : reply(0)
  })
  expect(Object.keys(await fetchQuotes())).toEqual(['USD'])
})
