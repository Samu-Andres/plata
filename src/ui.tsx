import { useLayoutEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  BedDouble, Bus, Car, Coffee, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, House, Martini, Mountain, PawPrint, Plane, Scissors,
  Shapes, Shirt, ShoppingBag, ShoppingCart, Smartphone, Ticket, Utensils, Wifi, type LucideIcon,
} from 'lucide-react'
import type { Category } from './ledger'
import { editAmount, tidyAmount } from './money'

export const ICONS: Record<string, LucideIcon> = {
  comida: Utensils, salidas: Martini, transporte: Bus, alojamiento: BedDouble, internet: Wifi, compras: ShoppingBag, salud: HeartPulse,
  regalos: Gift, otros: Shapes, nafta: Fuel, auto: Car, avion: Plane, montana: Mountain, entradas: Ticket, cafe: Coffee, super: ShoppingCart,
  casa: House, celular: Smartphone, ropa: Shirt, mascota: PawPrint, gimnasio: Dumbbell, estudio: GraduationCap, peluqueria: Scissors,
}
export const DEFAULT_CATEGORIES: Category[] = [
  ['comida', 'Comida'], ['salidas', 'Salidas'], ['transporte', 'Transporte'], ['alojamiento', 'Alojamiento'], ['internet', 'Internet'],
  ['compras', 'Compras'], ['salud', 'Salud'], ['regalos', 'Regalos'], ['otros', 'Otros'],
].map(([id, name]) => ({ id: id!, name: name!, icon: id! }))

/** Todos con contraste suficiente para texto blanco. */
export const COLORS = ['#5b4bc4', '#1f5fbf', '#17694a', '#b3402f', '#0e6f7a', '#a0346e', '#855600', '#4a5560']

export const cx = (...classes: (string | false | null | undefined)[]) => classes.filter(Boolean).join(' ')

export const button = {
  primary: 'min-h-13 rounded-2xl bg-signal px-5 text-lg font-semibold text-asphalt active:brightness-95 disabled:opacity-60',
  plain: 'min-h-12 rounded-2xl border border-line bg-surface px-4 font-medium active:bg-line',
  quiet: 'min-h-11 min-w-11 rounded-xl px-2 font-medium active:bg-line',
}
export const field = 'min-h-12 w-full min-w-0 appearance-none rounded-2xl border border-line bg-surface px-4 text-base'

export function CategoryIcon({ icon, className = 'size-5' }: { icon: string; className?: string }) {
  const Icon = ICONS[icon] ?? Shapes
  return <Icon className={className} aria-hidden strokeWidth={1.75} />
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm text-muted">{hint}</span>}
    </label>
  )
}

/** Hoja modal: pantalla completa en el teléfono (justo arriba del teclado) y ventana centrada en desktop. */
export function Sheet({ title, onClose, end, footer, onSubmit, children }: {
  title: ReactNode
  onClose: () => void
  end?: ReactNode
  footer?: ReactNode
  onSubmit?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    // Dentro del mismo toque: si no, iOS no abre el teclado.
    ;(dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      className="sheet"
      onCancel={(e) => {
        e.preventDefault()
        // Un cancel de un hijo (hoja apilada o selector de archivos) también llega acá.
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form
        noValidate
        className="flex h-full min-h-0 flex-col sm:max-h-[90dvh]"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onSubmit?.()
        }}
      >
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 in-[.keyboard]:pb-0">
          <button type="button" className={cx(button.quiet, 'justify-self-start')} onClick={onClose}>
            {footer ? 'Cancelar' : 'Cerrar'}
          </button>
          <div className="text-center font-semibold">{title}</div>
          <div className="justify-self-end">{end}</div>
        </header>
        {/* relative: sin eso, los inputs sr-only (absolutos) se salen del scroll y agrandan la hoja. */}
        {/* Con el teclado de iOS y su barra quedan unos 480 px: se ajusta para que monto, categorías y cuentas entren juntos. */}
        <div className="relative min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto overscroll-contain px-4 py-2 in-[.keyboard]:space-y-2 in-[.keyboard]:pt-0">{children}</div>
        {footer && (
          <footer className="space-y-2 border-t border-line px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] in-[.keyboard]:pb-2">{footer}</footer>
        )}
      </form>
    </dialog>,
    document.body, // una hoja puede abrir otra, y un form no puede ir adentro de otro
  )
}

/** Campo de monto: teclado decimal, agrupa miles al escribir y toma el punto del teclado como coma. */
export function AmountInput({ value, onValue, decimals, ...props }: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  value: string
  onValue: (text: string) => void
  decimals: number
}) {
  const ref = useRef<HTMLInputElement>(null)
  const afterCaret = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (afterCaret.current === null) return
    const el = ref.current!
    let at = el.value.length
    for (let left = afterCaret.current; left > 0 && at > 0; at--) if (el.value[at - 1] !== '.') left--
    el.setSelectionRange(at, at)
    afterCaret.current = null
  })
  return (
    <input
      {...props}
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={tidyAmount(value, decimals)}
      onChange={(e) => {
        const { inputType = '', data } = e.nativeEvent as InputEvent
        let text = e.target.value
        let at = e.target.selectionStart ?? text.length
        const same = (pattern: RegExp) => text.replace(pattern, '') === value.replace(pattern, '')
        // Borró un punto de miles: se lleva el dígito de al lado, si no el cursor queda trabado.
        if (inputType === 'deleteContentBackward' && text !== value && same(/\./g)) {
          text = text.slice(0, at - 1) + text.slice(at)
          at--
        }
        afterCaret.current = text.slice(at).replace(/\./g, '').length
        const inserted = inputType.startsWith('delete') ? '' : inputType === 'insertText' ? data : null
        onValue(editAmount(text, at, inserted, decimals))
      }}
    />
  )
}

/** Número protagonista: centavos más chicos, y se achica para entrar entero. Un saldo nunca se corta con "…". */
export function BigMoney({ text, max }: { text: string; max: string }) {
  const [int, cents] = text.split(',')
  return (
    <span className="@container block font-semibold tracking-tight whitespace-nowrap tabular-nums">
      {/* 0.58em: ancho promedio por carácter */}
      <span className="block leading-tight" style={{ fontSize: `min(${max}, ${100 / (text.length * 0.58)}cqi)` }}>
        {int}
        {cents && <span className="text-[0.6em] opacity-70">,{cents}</span>}
      </span>
    </span>
  )
}
