import { useEffect, useState, type ReactNode } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { AccountSheet } from './AccountSheet'
import { exportCsv, exportJson, importJson } from './backup'
import { CategorySheet } from './CategorySheet'
import { dueLabel, shortDateTime } from './dates'
import { FixedSheet } from './FixedSheet'
import { unpaid, type Account, type Category, type Fixed } from './ledger'
import type { Store } from './store'
import { button, CategoryIcon, cx, Sheet } from './ui'

export function Settings({ store, saldos, onQuotes, onClose }: {
  store: Store
  saldos: (account: Account) => string
  onQuotes: () => void
  onClose: () => void
}) {
  const { state, save, replace } = store
  const [account, setAccount] = useState<Account | 'new'>()
  const [category, setCategory] = useState<Category | 'new'>()
  const [fixed, setFixed] = useState<Fixed | 'new'>()
  const [message, setMessage] = useState('')
  const [persisted, setPersisted] = useState<boolean>()
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  const attempt = (work: () => Promise<unknown>) => async () => {
    try {
      const result = await work()
      setMessage(typeof result === 'string' ? result : '')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Algo falló. Probá de nuevo.')
    }
  }
  const { lastBackupAt } = state.prefs
  const pending = unpaid(state.fixed, state.movements)
  const active = state.accounts.filter((a) => !a.archived)
  const archived = state.accounts.filter((a) => a.archived)

  const accountRow = (a: Account) => (
    <Row key={a.id} onClick={() => setAccount(a)} icon={<span className="size-3 rounded-full" style={{ background: a.color }} />} end={`${a.credit ? 'A pagar ' : ''}${saldos(a)}`}>
      {a.name}
    </Row>
  )

  return (
    <Sheet title="Ajustes" onClose={onClose}>
      <Group title="Cuentas">
        {active.map(accountRow)}
        <Row onClick={() => setAccount('new')} icon={<Plus className="size-5" aria-hidden />}>Nueva cuenta</Row>
      </Group>
      <Group title="Gastos fijos">
        {state.fixed.map((f) => (
          <Row
            key={f.id}
            onClick={() => setFixed(f)}
            icon={<CategoryIcon icon={state.categories.find((c) => c.id === f.categoryId)?.icon ?? ''} />}
            end={pending.includes(f) ? dueLabel(f.date) : 'Pagado'}
          >
            {f.name}
          </Row>
        ))}
        <Row onClick={() => setFixed('new')} icon={<Plus className="size-5" aria-hidden />}>Nuevo gasto fijo</Row>
      </Group>
      {archived.length > 0 && <Group title="Cuentas archivadas">{archived.map(accountRow)}</Group>}

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted">Copia de seguridad</h2>
        <p className="text-sm text-muted">
          Los datos están solo en este dispositivo. {lastBackupAt ? `Última copia: ${shortDateTime(lastBackupAt)}.` : 'Todavía no hiciste ninguna copia.'}
          {persisted === false && ' El navegador no garantizó guardarlos siempre: hacé copias seguido.'}
        </p>
        <button type="button" className={cx(button.plain, 'w-full')} onClick={attempt(async () => (await exportJson(store)) && 'Copia exportada.')}>
          Exportar copia (JSON)
        </button>
        <ImportButton className={cx(button.plain, 'w-full')} onFile={(file) => attempt(() => importJson(file, store))()} />
        <button type="button" className={cx(button.plain, 'w-full')} onClick={attempt(() => exportCsv(state))}>Exportar planilla (CSV)</button>
        <p role="status" className="text-sm font-medium empty:hidden">{message}</p>
      </section>

      <Group title="Cotizaciones">
        <Row onClick={onQuotes}>Ver o escribir cotizaciones</Row>
      </Group>

      <Group title="Categorías">
        {state.categories.map((c) => (
          <Row key={c.id} onClick={() => setCategory(c)} icon={<CategoryIcon icon={c.icon} />}>{c.name}</Row>
        ))}
        <Row onClick={() => setCategory('new')} icon={<Plus className="size-5" aria-hidden />}>Nueva categoría</Row>
      </Group>

      <button
        type="button"
        className={cx(button.plain, 'mb-6 w-full text-danger')}
        onClick={attempt(async () => {
          const n = state.movements.length
          if (confirm(`Se borran todas las cuentas y ${n} ${n === 1 ? 'movimiento' : 'movimientos'}. No se puede deshacer: sin una copia, se pierden. ¿Borrar todo?`)) await replace()
        })}
      >
        Borrar todo
      </button>

      {account && <AccountSheet account={account === 'new' ? undefined : account} store={store} onClose={() => setAccount(undefined)} />}
      {fixed && <FixedSheet item={fixed === 'new' ? undefined : fixed} store={store} onClose={() => setFixed(undefined)} />}
      {category && (
        <CategorySheet category={category === 'new' ? undefined : category} categories={state.categories} save={save} onClose={() => setCategory(undefined)} />
      )}
    </Sheet>
  )
}

export function ImportButton({ className, onFile }: { className: string; onFile: (file: File) => void }) {
  return (
    <label className={cx(className, 'flex cursor-pointer items-center justify-center has-focus-visible:outline-2')}>
      Importar copia
      <input
        type="file"
        accept=".json,application/json"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // permite volver a elegir el mismo archivo
          if (file) onFile(file)
        }}
      />
    </label>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 text-sm font-medium text-muted">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">{children}</div>
    </section>
  )
}

function Row({ icon, end, onClick, children }: { icon?: ReactNode; end?: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left active:bg-line" onClick={onClick}>
      {icon && <span className="grid w-5 place-items-center">{icon}</span>}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {end && <span className="max-w-1/2 text-right text-muted tabular-nums">{end}</span>}
      <ChevronRight className="size-4 text-muted" aria-hidden />
    </button>
  )
}
