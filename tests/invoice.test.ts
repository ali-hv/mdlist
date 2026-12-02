import { expect, it } from 'vitest'
import { calculateOrder } from '../src/services/calculations'
import { paginateInvoice } from '../src/services/invoice'
import { group, item } from './fixtures'

it('fills 26 rows per column and continues numbering at 53 on a new sheet', () => {
  const [{ rows }] = calculateOrder([group(Array.from({ length: 53 }, () => item()))]).materials
  const pages = paginateInvoice(rows)
  expect(pages).toHaveLength(2)
  expect(pages[0].columns?.map(column => column.rows.length)).toEqual([26, 26])
  expect(pages[1].columns?.[0].rows[0].number).toBe(53)
  expect(pages[1].columns?.[0].rows[0].details).toEqual([])
  expect(pages[1].columns?.[1].empty).toBe(26)
})

it('allocates space for handwritten notes without adding part names or material summary pages', () => {
  const groups = [group(Array.from({ length: 55 }, (_, index) => item({
    notes: index % 3 ? 'پشت‌بند با شیار مخصوص برای نصب داخل کمد و ثبت ابعاد روی لبه'.repeat(4) : '',
    pvcOnLength: '1', material: 'جنس سفارشی',
  })))]
  const [{ rows }] = calculateOrder(groups).materials
  const pages = paginateInvoice(rows)
  const columns = pages.flatMap(page => page.columns)
  expect(columns.flatMap(column => column.rows.map(row => row.number))).toEqual(Array.from({ length: 55 }, (_, index) => index + 1))
  for (const column of columns) expect(column.rows.reduce((sum, row) => sum + row.units, 0) + column.empty).toBe(26)
  expect(columns[0].rows[1].details.join(' ')).toContain('پشت‌بند')
  expect(columns[0].rows[1].details.join(' ')).not.toContain(groups[0].items[1].partName)
  expect(pages.every(page => page.columns.some(column => column.rows.length > 0))).toBe(true)
})
