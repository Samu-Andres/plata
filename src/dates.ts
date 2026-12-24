/** AAAA-MM-DD en hora local (toISOString daría el día siguiente a la noche). */
export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function dayLabel(iso: string) {
  const now = new Date()
  if (iso === isoDate(now)) return 'Hoy'
  if (iso === isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Ayer'
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-AR', {
    weekday: 'long', day: 'numeric', month: 'long', year: y === now.getFullYear() ? undefined : 'numeric',
  })
}

export const shortDateTime = (at: string | number) =>
  new Date(at).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
