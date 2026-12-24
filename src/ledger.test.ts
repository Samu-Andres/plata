import { expect, test } from 'vitest'
import { balances, bothAmounts, owed, parseBackup, toBackup, toCsv, total, unpaid, type Account, type Data, type Fixed, type Movement } from './ledger'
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

  const data: Data = { accounts, categories, movements, fixed: [], quotes: {} }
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

test('la tarjeta de crédito acumula lo que hay que pagar y no toca el total', () => {
  const card: Account = { id: 't', name: 'Tarjeta', currency: 'USD', color: '#4a5560', initial: 0, archived: false, credit: true }
  const all = [...accounts, card]
  const compra = gasto({ id: 't1', accountId: 't', amount: 10000, currency: 'CLP', charged: convert(10000, 'CLP', 'USD', rates)! })
  const before = total(all, balances(all, []), 'ARS', rates)
  const spent = balances(all, [compra])
  expect(spent.get('t')).toBe(-966)
  expect(total(all, spent, 'ARS', rates)).toEqual(before)

  // Pagarla es un cambio desde otra cuenta: baja la deuda y baja la plata.
  const paid = balances(all, [compra, { ...base, id: 'p', type: 'cambio', accountId: 'b', toId: 't', out: 966, in: 966 }])
  expect(paid.get('t')).toBe(0)
  expect(paid.get('b')).toBe(50000 - 966)
})

test('cada cuenta se ve en la moneda elegida y abajo en la otra, sin perder nunca la propia', () => {
  const see = (currency: Account['currency'], saldo: number, show: 'ARS' | 'USD', r: object = rates) =>
    bothAmounts({ ...accounts[0]!, currency }, saldo, show, r).map((t) => t.replaceAll('\u00a0', ' '))
  expect(see('USD', 10050, 'ARS')).toEqual(['≈ $ 166.428', 'US$ 100,50'])
  expect(see('USD', 10050, 'USD')).toEqual(['US$ 100,50', '≈ $ 166.428'])
  expect(see('USDs', 10000, 'ARS')).toEqual(['≈ $ 174.600', 'USDs 100,00'])
  expect(see('USDs', 10000, 'USD')).toEqual(['USDs 100,00', '≈ $ 174.600'])
  expect(see('ARS', 1656000, 'ARS')).toEqual(['$ 16.560', '≈ US$ 10,00'])
  expect(see('ARS', 1656000, 'USD')).toEqual(['≈ US$ 10,00', '$ 16.560'])
  expect(see('CLP', 10000, 'ARS')).toEqual(['≈ $ 16.000', 'CLP 10.000'])
  expect(see('CLP', 10000, 'USD')).toEqual(['≈ US$ 9,66', 'CLP 10.000'])
  expect(see('USD', 0, 'ARS')).toEqual(['$ 0', 'US$ 0,00'])
  expect(see('USD', 10050, 'ARS', {})).toEqual(['US$ 100,50', ''])
})

test('lo que se debe de la tarjeta se lee como se anotó, y pagarlo lo baja', () => {
  const card: Account = { ...accounts[1]!, id: 't', initial: 0, credit: true }
  const see = (...movements: Movement[]) => owed(card, [...accounts, card], movements).join(' ').replaceAll('\u00a0', ' ')
  const pesos = gasto({ id: '1', createdAt: 1, accountId: 't', amount: 2300000, charged: 1389 })
  const dolares = gasto({ id: '2', createdAt: 2, accountId: 't', amount: 3069, currency: 'USD', charged: 3069 })
  const pago = (accountId: string, out: number, entra: number): Movement => ({ ...base, id: '3', createdAt: 3, type: 'cambio', accountId, toId: 't', out, in: entra })

  expect(see()).toBe('$ 0')
  expect(see(pesos)).toBe('$ 23.000')
  expect(see(pesos, dolares)).toBe('$ 23.000 + US$ 30,69')
  expect(see(pesos, dolares, gasto({ id: 'x' }))).toBe('$ 23.000 + US$ 30,69')
  // Pagar con pesos baja los pesos, aunque el dólar haya cambiado; con dólares (o dólar digital), los dólares.
  expect(see(pesos, dolares, pago('e', 2300000, 1450))).toBe('US$ 30,69')
  expect(see(pesos, dolares, pago('e', 1000000, 604))).toBe('$ 13.000 + US$ 30,69')
  expect(see(pesos, dolares, pago('b', 3069, 3069))).toBe('$ 23.000')
  expect(see(pesos, dolares, pago('a', 2911, 3069))).toBe('$ 23.000')
  expect(see(pesos, pago('b', 500, 500))).toBe('$ 23.000 - US$ 5,00')
  // Todo pagado en dólares queda en cero, y lo que se compra después arranca limpio. El orden de la lista no importa.
  expect(see(pesos, dolares, pago('b', 4458, 4458))).toBe('$ 0')
  expect(see({ ...pesos, id: '4', createdAt: 4 }, pago('b', 4458, 4458), dolares, pesos)).toBe('$ 23.000')
  // Da lo mismo si la tarjeta se creó en pesos.
  const enPesos: Account = { ...card, currency: 'ARS' }
  const lista = [{ ...pesos, charged: 2300000 }, { ...dolares, charged: 5082264 }, pago('b', 3069, 5082264)] as Movement[]
  expect(owed(enPesos, [...accounts, enPesos], lista.slice(0, 2)).join(' ').replaceAll('\u00a0', ' ')).toBe('$ 23.000 + US$ 30,69')
  expect(owed(enPesos, [...accounts, enPesos], lista).join(' ').replaceAll('\u00a0', ' ')).toBe('$ 23.000')
  // Lo pagado de más no se pierde.
  expect(see(dolares, pago('b', 4000, 4000), { ...pesos, createdAt: 4 })).toBe('$ 23.000 - US$ 9,31')
})

test('un gasto fijo queda pagado con su gasto, vuelve si se borra, y viaja en la copia', () => {
  const internet: Fixed = { id: 'f', name: 'Internet', amount: 5000, currency: 'USD', categoryId: 'comida', date: '2027-01-05' }
  const card: Account = { ...accounts[1]!, id: 't', initial: 0, credit: true }
  const pago = gasto({ id: 'p', accountId: 't', amount: 5000, currency: 'USD', charged: 5000, fixedId: 'f' })
  expect(unpaid([internet], [cambio])).toEqual([internet])
  expect(unpaid([internet], [cambio, pago])).toEqual([])

  const data: Data = { accounts: [...accounts, card], categories, movements: [pago], fixed: [internet], quotes: {} }
  expect(parseBackup(toBackup(data))).toStrictEqual(data)
  // Una copia de antes de que existieran los gastos fijos entra igual.
  const old = JSON.parse(toBackup({ ...data, movements: [cambio] }))
  delete old.fixed
  expect(parseBackup(JSON.stringify(old)).fixed).toEqual([])
})

test('rechaza copias dañadas sin aceptar nada a medias', () => {
  const data: Data = { accounts, categories, movements: [cambio, gasto({})], fixed: [], quotes: {} }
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
  expect(broken((d) => (d.fixed = [{ id: 'f', name: 'X', amount: 0, currency: 'ARS', categoryId: 'comida', date: '2027-01-05' }]))).toThrow()
  expect(broken(() => {})).not.toThrow()
})

test('CSV para planilla argentina: punto y coma, coma decimal y texto escapado', () => {
  const csv = toCsv({
    accounts, categories, fixed: [], quotes: {},
    movements: [gasto({ accountId: 'a', amount: 8730050, charged: 5000, note: 'Asado; "rico"' }), cambio, gasto({ id: 'x', note: '=1+1' })],
  })
  const lines = csv.replace('\ufeff', '').trim().split('\r\n')
  expect(lines).toHaveLength(4)
  expect(lines[1]).toContain('2026-12-24;Gasto;Comida;Cuenta A;87300,50;ARS;50,00;USDs')
  expect(lines[1]).toContain('"Asado; ""rico"""')
  expect(lines[2]).toContain('Cambio;;Cuenta B;200,00;USD;200,00;USD;Efectivo;331200,00;ARS')
  expect(lines[3]).toContain("'=1+1")
})
