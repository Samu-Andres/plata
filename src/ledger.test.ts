import { expect, test } from 'vitest'
import { balances, parseBackup, toBackup, toCsv, total, type Account, type Data, type Movement } from './ledger'
import { convert } from './money'

const rates = { USD: 1656, USDs: 1746, CLP: 1.6 }
const base = { date: '2026-12-24', createdAt: 1, note: '', rates }
const accounts: Account[] = [
  { id: 'a', name: 'Cuenta A', currency: 'USDs', color: '#5b4bc4', initial: 10000, archived: false },
  { id: 'b', name: 'Cuenta B', currency: 'USD', color: '#1f5fbf', initial: 50000, archived: false },
  { id: 'e', name: 'Efectivo', currency: 'ARS', color: '#1b7a54', initial: 0, archived: false },
]
const categories = [{ id: 'comida', name: 'Comida', icon: 'comida' }]
const gasto = (over: Partial<Extract<Movement, { type: 'gasto' }>>): Movement => ({
  ...base, id: 'g', type: 'gasto', accountId: 'e', categoryId: 'comida', amount: 850000, currency: 'ARS', charged: 850000, ...over,
})
const cambio: Movement = { ...base, id: 'c', type: 'cambio', accountId: 'b', toId: 'e', out: 20000, in: 33120000 }

test('caso de aceptación completo', () => {
  const charged = convert(8730000, 'ARS', 'USDs', rates)!
  let movements: Movement[] = [gasto({ id: 'g1', accountId: 'a', amount: 8730000, charged })]
  expect(balances(accounts, movements).get('a')).toBe(5000)

  movements = [...movements, cambio]
  expect(balances(accounts, movements).get('b')).toBe(30000)
  expect(balances(accounts, movements).get('e')).toBe(33120000)

  movements = [...movements, gasto({ id: 'g2' })]
  expect(balances(accounts, movements).get('e')).toBe(32270000)

  movements = movements.map((m) => (m.id === 'g2' ? gasto({ id: 'g2', amount: 900000, charged: 900000 }) : m))
  expect(balances(accounts, movements).get('e')).toBe(32220000)

  movements = movements.filter((m) => m.id !== 'g2')
  expect(balances(accounts, movements).get('e')).toBe(33120000)

  const data: Data = { accounts, categories, movements, quotes: {} }
  const restored = parseBackup(toBackup(data))
  expect(restored).toEqual(data)
  expect(balances(restored.accounts, restored.movements)).toEqual(balances(accounts, movements))
})

test('los ingresos suman', () => {
  const ingreso: Movement = { ...base, id: 'i', type: 'ingreso', accountId: 'e', amount: 5000 }
  expect(balances(accounts, [ingreso]).get('e')).toBe(5000)
})

test('el total convierte cada moneda, ignora archivadas y avisa qué cotización falta', () => {
  const b = balances(accounts, [])
  expect(total(accounts, b, 'ARS', rates)).toEqual({ value: 17460000 + 82800000, missing: [] })
  expect(total(accounts, b, 'USD', rates).value).toBe(Math.round(10000 * 1746 / 1656) + 50000)
  expect(total([{ ...accounts[0]!, archived: true }, accounts[1]!], b, 'ARS', rates).value).toBe(82800000)
  expect(total(accounts, b, 'ARS', { USD: 1656 })).toEqual({ value: null, missing: ['USDs'] })
  expect(total(accounts, b, 'USD', { USDs: 1746 })).toEqual({ value: null, missing: ['USD'] })
})

test('rechaza copias dañadas sin aceptar nada a medias', () => {
  const data: Data = { accounts, categories, movements: [cambio, gasto({})], quotes: {} }
  const broken = (edit: (d: any) => void) => {
    const d = JSON.parse(toBackup(data))
    edit(d)
    return () => parseBackup(JSON.stringify(d))
  }
  expect(() => parseBackup('hola')).toThrow()
  expect(() => parseBackup('{}')).toThrow()
  expect(broken((d) => (d.movements[1].charged = 10.5))).toThrow()
  expect(broken((d) => (d.movements[1].charged = -1))).toThrow()
  expect(broken((d) => (d.movements[1].accountId = 'nadie'))).toThrow()
  expect(broken((d) => (d.movements[1].categoryId = 'nadie'))).toThrow()
  expect(broken((d) => (d.movements[0].toId = 'b'))).toThrow()
  expect(broken((d) => (d.movements[0].id = d.movements[1].id))).toThrow()
  expect(broken((d) => (d.movements[0].date = '24/12/2026'))).toThrow()
  expect(broken((d) => (d.accounts[0].currency = 'EUR'))).toThrow()
  expect(broken((d) => (d.version = 99))).toThrow()
  expect(broken(() => {})).not.toThrow()
})

test('CSV para planilla argentina: punto y coma, coma decimal y texto escapado', () => {
  const csv = toCsv({
    accounts, categories, quotes: {},
    movements: [gasto({ accountId: 'a', amount: 8730050, charged: 5000, note: 'Asado; "rico"' }), cambio, gasto({ id: 'x', note: '=1+1' })],
  })
  const lines = csv.replace('\ufeff', '').trim().split('\r\n')
  expect(lines).toHaveLength(4)
  expect(lines[1]).toContain('2026-12-24;Gasto;Comida;Cuenta A;87300,50;ARS;50,00;USDs')
  expect(lines[1]).toContain('"Asado; ""rico"""')
  expect(lines[2]).toContain('Cambio;;Cuenta B;200,00;USD;200,00;USD;Efectivo;331200,00;ARS')
  expect(lines[3]).toContain("'=1+1")
})
