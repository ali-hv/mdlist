import type { CalculatedItem } from './calculations'
import { persian } from './locale'

const UNITS_PER_COLUMN = 26
export const INVOICE_ROW_HEIGHT_MM = 6.9
type InvoiceRow = CalculatedItem & { number: number; details: string[]; units: number }
type InvoiceColumn = { rows: InvoiceRow[]; empty: number }
export type InvoicePage = { columns: [InvoiceColumn, InvoiceColumn] }

const segmenter = new Intl.Segmenter('fa', { granularity: 'grapheme' })
function detailLines(text: string) {
  const output: string[] = []
  for (const paragraph of text.trim().split(/\r?\n/)) {
    let line: string[] = []
    const append = () => { if (line.length) output.push(line.join('').trim()); line = [] }
    for (const word of paragraph.trim().split(/\s+/)) {
      if (!word) continue
      const characters = Array.from(segmenter.segment(word), segment => segment.segment)
      const limit = /[^\p{Script=Arabic}\p{Number}\u200c.،·-]/u.test(word) ? 14 : 20
      if (line.length && line.length + 1 + characters.length > limit) append()
      if (line.length) line.push(' ')
      for (const character of characters) {
        if (line.length >= limit) append()
        line.push(character)
      }
    }
    append()
  }
  return output
}

export function paginateInvoice(rows: CalculatedItem[]): InvoicePage[] {
  const pages: InvoicePage[] = []
  let next = 0
  function column(): InvoiceColumn {
    let empty = UNITS_PER_COLUMN
    const placed: InvoiceRow[] = []
    while (next < rows.length && empty > 0) {
      const row = rows[next]
      const details = detailLines(persian(row.item.notes))
      const units = Math.max(1, Math.ceil(details.length / 2))
      if (units > empty && placed.length) break
      placed.push({ ...row, number: next + 1, details, units })
      empty = Math.max(0, empty - units)
      next++
    }
    return { rows: placed, empty }
  }
  while (next < rows.length) pages.push({ columns: [column(), column()] })
  return pages
}
