import { useState } from 'react'
import type { Category } from './ledger'
import type { Store } from './store'
import { button, CategoryIcon, cx, Field, field, ICONS, Sheet } from './ui'

export function CategorySheet({ category, categories, save, onClose, onSaved }: {
  category?: Category
  categories: Category[]
  save: Store['save']
  onClose: () => void
  onSaved?: (id: string) => void
}) {
  const [name, setName] = useState(category?.name ?? '')
  const [icon, setIcon] = useState(category?.icon ?? 'otros')
  const [error, setError] = useState('')

  async function submit() {
    const clean = name.trim()
    if (!clean) return setError('Escribí un nombre.')
    if (categories.some((c) => c.id !== category?.id && c.name.toLowerCase() === clean.toLowerCase())) return setError('Ya hay una categoría con ese nombre.')
    const next = { id: category?.id ?? crypto.randomUUID(), name: clean, icon }
    try {
      await save({ categories: category ? categories.map((c) => (c.id === next.id ? next : c)) : [...categories, next] })
      onSaved?.(next.id)
      onClose()
    } catch {
      setError('No se pudo guardar. Probá de nuevo.')
    }
  }

  return (
    <Sheet
      title={category ? 'Editar categoría' : 'Nueva categoría'}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
          <button type="submit" className={cx(button.primary, 'w-full')}>Guardar</button>
        </>
      }
    >
      <Field label="Nombre"><input data-autofocus className={field} value={name} maxLength={24} enterKeyHint="done" onChange={(e) => setName(e.target.value)} /></Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-muted">Ícono</legend>
        <div className="grid grid-cols-6 gap-2">
          {Object.keys(ICONS).map((key) => (
            <label key={key} className="grid h-12 place-items-center rounded-xl bg-surface has-checked:bg-ink has-checked:text-bg has-focus-visible:outline-2">
              <input type="radio" name="icono" aria-label={key} className="sr-only" checked={icon === key} onChange={() => setIcon(key)} />
              <CategoryIcon icon={key} />
            </label>
          ))}
        </div>
      </fieldset>
    </Sheet>
  )
}
