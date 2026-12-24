import { isoDate } from './dates'
import type { State } from './db'
import { saveFile } from './files'
import { parseBackup, toBackup, toCsv } from './ledger'
import type { Store } from './store'

const WEEK = 7 * 24 * 60 * 60 * 1000

export const backupDue = ({ movements, prefs }: State) =>
  movements.length > 0 && Date.now() - (prefs.lastBackupAt ?? prefs.startedAt ?? 0) >= WEEK

export async function exportJson({ state, save }: Pick<Store, 'state' | 'save'>) {
  const saved = await saveFile(`plata-${isoDate()}.json`, 'application/json', toBackup(state))
  if (saved) await save({ prefs: { lastBackupAt: Date.now() } })
  return saved
}

export const exportCsv = (state: State) => saveFile(`plata-${isoDate()}.csv`, 'text/csv', toCsv(state))

/** Reemplaza todo por la copia. Devuelve un mensaje para mostrar, o null si se canceló. */
export async function importJson(file: File, { state, replace }: Pick<Store, 'state' | 'replace'>) {
  const data = parseBackup(await file.text())
  const n = data.movements.length
  const count = `${data.accounts.length} cuentas y ${n} ${n === 1 ? 'movimiento' : 'movimientos'}`
  if (state.accounts.length && !confirm(`La copia tiene ${count}. Va a reemplazar todo lo que hay ahora en la app. ¿Seguimos?`)) return null
  await replace({ ...data, prefs: { startedAt: Date.now(), lastBackupAt: Date.now() } })
  return `Copia importada: ${count}.`
}
