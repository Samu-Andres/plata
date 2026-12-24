import { expect, test } from 'vitest'
import { convert, editAmount, format, parseAmount, parseRate, plainAmount, rateLabel, tidyAmount, toInput } from './money'

const rates = { USD: 1658.3, USDs: 1746, CLP: 1.6049 }
const plain = (s: string) => s.replace(/\u00a0/g, ' ')

test('formato argentino, y CLP sin centavos', () => {
  expect(plain(format(1250050, 'ARS'))).toBe('$ 12.500,50')
  expect(plain(format(33120000, 'ARS'))).toBe('$ 331.200')
  expect(plain(format(-900000, 'ARS'))).toBe('-$ 9.000')
  expect(plain(format(5000, 'USDs'))).toBe('USDs 50,00')
  expect(plain(format(100005, 'USD'))).toBe('US$ 1.000,05')
  expect(plain(format(20000, 'CLP'))).toBe('CLP 20.000')
})

test('lee montos con coma, con puntos de miles y con punto decimal', () => {
  expect(parseAmount('12.500,50', 'ARS')).toBe(1250050)
  expect(parseAmount('12500,5', 'ARS')).toBe(1250050)
  expect(parseAmount('12.500', 'ARS')).toBe(1250000)
  expect(parseAmount('12500.50', 'ARS')).toBe(1250050)
  expect(parseAmount('0,29', 'USD')).toBe(29)
  expect(parseAmount('20.000', 'CLP')).toBe(20000)
  expect(parseAmount('20.000,90', 'CLP')).toBe(20000)
  expect(parseAmount('', 'ARS')).toBeNull()
  expect(parseAmount(',', 'ARS')).toBeNull()
})

test('agrupa miles mientras se escribe', () => {
  expect(tidyAmount('12500', 2)).toBe('12.500')
  expect(tidyAmount('12.5000', 2)).toBe('125.000')
  expect(tidyAmount('12.500,', 2)).toBe('12.500,')
  expect(tidyAmount('12.500,509', 2)).toBe('12.500,50')
  expect(tidyAmount(',5', 2)).toBe('0,5')
  expect(tidyAmount('0012', 2)).toBe('12')
  expect(tidyAmount('20000,', 0)).toBe('20.000')
  expect(tidyAmount('abc', 2)).toBe('')
})

test('lo que se muestra en un campo se vuelve a leer igual', () => {
  for (const [minor, currency] of [[1250050, 'ARS'], [5, 'USD'], [100000, 'USDs'], [20000, 'CLP']] as const)
    expect(parseAmount(toInput(minor, currency), currency)).toBe(minor)
})

test('convierte entre monedas y devuelve null si falta la cotización', () => {
  expect(convert(8730000, 'ARS', 'USDs', rates)).toBe(5000)
  expect(convert(5000, 'USDs', 'ARS', rates)).toBe(8730000)
  expect(convert(20000, 'CLP', 'USD', rates)).toBe(1936)
  expect(convert(10000, 'USDs', 'USD', rates)).toBe(10529)
  expect(convert(777, 'CLP', 'CLP', {})).toBe(777)
  expect(convert(100, 'USD', 'ARS', {})).toBeNull()
})

test('lee cotizaciones con coma o punto', () => {
  expect(parseRate('1.746')).toBe(1746)
  expect(parseRate('1.746,50')).toBe(1746.5)
  expect(parseRate('1,6049')).toBe(1.6049)
  expect(parseRate('1.6049')).toBe(1.6049)
  expect(parseRate('0')).toBeNull()
  expect(parseRate('x')).toBeNull()
})

test('entiende montos pegados y muestra la cotización de la moneda más fuerte', () => {
  expect(tidyAmount(plainAmount('US$ 12,500.50'), 2)).toBe('12.500,50')
  expect(tidyAmount(plainAmount('12500.5'), 2)).toBe('12.500,5')
  expect(tidyAmount(plainAmount('$ 12.500'), 2)).toBe('12.500')
  expect(plain(rateLabel(20000, 'USD', 33120000, 'ARS'))).toBe('1 USD = $ 1.656,00')
  expect(plain(rateLabel(20000, 'CLP', 1974, 'USD'))).toBe('1 USD = CLP 1.013,17')
})

test('el punto del teclado es coma, venga solo o con más texto', () => {
  const type = (keys: string) => [...keys].reduce((text, key) => editAmount(text + key, text.length + 1, key, 2), '')
  expect(type('500.00')).toBe('500,00')
  expect(type('12500,5')).toBe('12.500,5')
  expect(type('1234567.89')).toBe('1.234.567,89')
  expect(editAmount('500.00', 6, '500.00', 2)).toBe('500,00')
  expect(editAmount('500.00', 6, null, 2)).toBe('500,00')
  expect(editAmount('12.500.000', 10, null, 2)).toBe('12.500.000')
  expect(editAmount('12.50', 5, '', 2)).toBe('1.250')
})
