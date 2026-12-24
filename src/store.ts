import { useCallback, useEffect, useState } from 'react'
import { load, replaceAll, write, type Patch, type State } from './db'
import { fetchQuotes } from './quotes'

export type Store = {
  state: State
  save: (patch: Patch) => Promise<void>
  replace: (state?: State) => Promise<void>
  refreshQuotes: () => Promise<void>
  quotesOk: boolean
}

export function useStore() {
  const [state, setState] = useState<State | null>(null)
  const [failed, setFailed] = useState(false)
  const [quotesOk, setQuotesOk] = useState(true)

  // Después de guardar se relee: lo que se ve es siempre lo que quedó guardado.
  const reload = useCallback(() => load().then(setState), [])
  const save = useCallback((patch: Patch) => write(patch).then(reload), [reload])
  const refreshQuotes = useCallback(async () => {
    const quotes = await fetchQuotes()
    setQuotesOk(Object.keys(quotes).length === 3)
    if (Object.keys(quotes).length) await save({ quotes })
  }, [save])
  const replace = useCallback(
    async (next?: State) => {
      await replaceAll(next)
      await reload()
      void refreshQuotes()
    },
    [reload, refreshQuotes],
  )

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      reload().then(refreshQuotes, () => setFailed(true))
    }
    refresh()
    navigator.storage?.persist?.()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [reload, refreshQuotes])

  return { state, failed, save, replace, refreshQuotes, quotesOk }
}
