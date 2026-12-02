import { describe, expect, it } from 'vitest'
import { calculateItem, calculateOrder, pvcLengthInMeters } from '../src/services/calculations'
import { validJalali } from '../src/services/locale'
import { group, item } from './fixtures'

describe('PVC dimensions and linear length', () => {
  it.each([
    ['0', '0', '158.4', '68.5', '0'],
    ['1', '0', '158.4', '68.3', '324.8'],
    ['0', '1', '158.2', '68.5', '145'],
    ['1', '1', '158.2', '68.3', '469.8'],
    ['2', '2', '158', '68.1', '939.6'],
  ])('applies %s length edges and %s width edges', (pvcOnLength, pvcOnWidth, finalLength, finalWidth, totalPVC) => {
    const row = item({ pvcOnLength, pvcOnWidth, material: 'سفید' })
    expect(calculateItem(row, group([row])).result).toMatchObject({ finalLength, finalWidth, totalPVC })
  })

  it.each([
    ['150', '100', '1', '1', '2', '516'],
    ['170', '120', '2', '1', '1', '472'],
  ])('adds 4 cm to each banded edge on each %s × %s piece', (length, width, pvcOnLength, pvcOnWidth, quantity, totalPVC) => {
    const row = item({ length, width, pvcOnLength, pvcOnWidth, quantity })
    expect(calculateItem(row, group([row])).result?.totalPVC).toBe(totalPVC)
  })

  it('handles mixed numerals, decimal separators and high-precision quantities exactly', () => {
    const row = item({ length: '١٫۰۰۰۰۰۰۰۱', width: '۰،۲۵', quantity: '۳', pvcOnLength: '١', material: 'سبز' })
    expect(calculateItem(row, group([])).result).toMatchObject({ finalLength: '1.00000001', finalWidth: '0.05', totalPVC: '15.00000003' })
  })

  it.each(['', '0', '-3', '5e3', '2.000000009', '100001'])('rejects invalid dimensions %s', length => {
    expect(calculateItem(item({ length }), group([])).errors.length).toBeTruthy()
  })

  it('rejects a zero or negative final size', () => {
    const errors = calculateItem(item({ width: '0.4', length: '0.1', pvcOnLength: '2', pvcOnWidth: '1', material: 'آبی' }), group([])).errors
    expect(errors).toHaveProperty('width')
    expect(errors).toHaveProperty('length')
  })

  it.each(['', '-1', '3', '1.2'])('rejects invalid and missing edge counts %s', count => {
    expect(calculateItem(item({ pvcOnLength: count, pvcOnWidth: count }), group([])).errors).toMatchObject({
      pvcOnLength: expect.any(String), pvcOnWidth: expect.any(String),
    })
  })
  it('requires a positive quantity and includes missing materials in an unassigned total', () => {
    expect(calculateItem(item({ quantity: '0', pvcOnWidth: '1', material: ' ' }), group([])).errors).toMatchObject({
      quantity: expect.any(String),
    })
    expect(calculateOrder([group([item({ pvcOnLength: '1', material: ' ' })])]).materials)
      .toMatchObject([{ material: '', totals: { rowCount: 1, pieceCount: 2, totalPVC: '324.8' } }])
  })

  it('sums shared material across groups and preserves distinct grades', () => {
    const groups = [
      group([item({ pvcOnLength: '1', material: ' سفيد  مات ' }), item({ pvcOnWidth: '1', material: 'سفید مات ۲' })]),
      group([item({ pvcOnLength: '1', material: 'سفید مات' }), item({ pvcOnLength: '1', material: 'سبز' }), item()]),
    ]
    expect(calculateOrder(groups)).toMatchObject({
      totals: { rowCount: 5, pieceCount: 10, totalPVC: '1119.4' },
      materials: [
        { material: 'سفید مات', totals: { rowCount: 2, pieceCount: 4, totalPVC: '649.6' } },
        { material: 'سفید مات 2', totals: { rowCount: 1, pieceCount: 2, totalPVC: '145' } },
        { material: 'سبز', totals: { rowCount: 1, pieceCount: 2, totalPVC: '324.8' } },
        { material: '', totals: { rowCount: 1, pieceCount: 2, totalPVC: '0' } },
      ],
    })
  })

  it('groups equivalent spacing on board thickness labels', () => {
    const result = calculateOrder([group([
      item({ pvcOnLength: '1', material: '۳میل' }), item({ pvcOnLength: '1', material: '۳ میل' }),
      item({ pvcOnLength: '1', material: '۵ میل' }),
    ])])
    expect(result.materials).toMatchObject([
      { material: '3 میل', totals: { rowCount: 2, pieceCount: 4, totalPVC: '649.6' } },
      { material: '5 میل', totals: { rowCount: 1, pieceCount: 2, totalPVC: '324.8' } },
    ])
  })

  it('converts totals strictly above 999 cm and rounds the meter display to millimeters', () => {
    expect(pvcLengthInMeters('999')).toBeNull()
    expect(pvcLengthInMeters('999.5')).toBe('9.995')
    expect(pvcLengthInMeters('4137.3')).toBe('41.373')
    expect(pvcLengthInMeters('4137.389')).toBe('41.374')
  })
})

it('validates Jalali month lengths and leap years', () => {
  expect(validJalali('۱۴۰۳/۱۲/۳۰')).toBe(true)
  expect(validJalali('۱۴۰۴/۱۲/۳۰')).toBe(false)
  expect(validJalali('۱۴۰۵/۰۶/۳۱')).toBe(true)
  expect(validJalali('۱۴۰۵/۰۷/۳۱')).toBe(false)
})
