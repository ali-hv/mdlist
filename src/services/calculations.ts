import Decimal from 'decimal.js'
import { asciiDigits, decimalInput } from './locale'
import type { Group, Item, ItemValues } from './order'

const Exact = Decimal.clone({ precision: 40, toExpNeg: -30, toExpPos: 40 })
const EDGE_THICKNESS_CM = new Exact('0.2')
const PVC_ALLOWANCE_PER_EDGE_CM = 4

export type ItemErrors = Partial<Record<keyof ItemValues, string>>
export type CalculatedItem = {
  item: Item
  group: Group
  finalLength: string
  finalWidth: string
  totalPVC: string
  quantity: number
  pvcOnLength: number
  pvcOnWidth: number
}
export type MaterialTotal = { material: string; length: string }

function normalizeMaterial(value: string) {
  return asciiDigits(value.normalize('NFC'))
    .replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim()
    .replace(/(\d)\s*(?=میل(?:\s|$))/g, '$1 ')
}

export function pvcLengthInMeters(centimeters: string) {
  const length = new Exact(centimeters)
  return length.gt(999) ? length.div(100).toDecimalPlaces(3).toString() : null
}

function dimension(value: string) {
  const normalized = decimalInput(value)
  if (!/^(?:\d{1,6}(?:\.\d{0,8})?|\.\d{1,8})$/.test(normalized)) return null
  const parsed = new Exact(normalized)
  return parsed.gt(0) && parsed.lte(100_000) ? parsed : null
}

function whole(value: string, minimum: number, maximum: number) {
  const normalized = asciiDigits(value.trim())
  if (!/^\d{1,6}$/.test(normalized)) return null
  const number = Number(normalized)
  return number >= minimum && number <= maximum ? number : null
}

export function calculateItem(item: Item, group: Group): { errors: ItemErrors; result?: CalculatedItem } {
  const length = dimension(item.length)
  const width = dimension(item.width)
  const quantity = whole(item.quantity, 1, 100_000)
  const pvcOnLength = whole(item.pvcOnLength, 0, 2)
  const pvcOnWidth = whole(item.pvcOnWidth, 0, 2)
  const errors: ItemErrors = {}

  for (const [key, value, edges] of [
    ['length', length, pvcOnWidth], ['width', width, pvcOnLength],
  ] as const) {
    if (!value) errors[key] = 'عدد مثبت تا ۱۰۰٬۰۰۰ با حداکثر ۸ رقم اعشار وارد کنید.'
    else if (edges !== null && value.lte(EDGE_THICKNESS_CM.times(edges))) {
      errors[key] = 'این اندازه پس از کسر ضخامت PVC باید مثبت بماند.'
    }
  }
  if (quantity === null) errors.quantity = 'تعداد باید عدد صحیح مثبت تا ۱۰۰٬۰۰۰ باشد.'
  if (pvcOnLength === null) errors.pvcOnLength = 'تعداد لبه را از ۰ تا ۲ وارد کنید.'
  if (pvcOnWidth === null) errors.pvcOnWidth = 'تعداد لبه را از ۰ تا ۲ وارد کنید.'
  if (Object.keys(errors).length || !length || !width || quantity === null || pvcOnLength === null || pvcOnWidth === null) {
    return { errors }
  }

  const finalLength = length.minus(EDGE_THICKNESS_CM.times(pvcOnWidth))
  const finalWidth = width.minus(EDGE_THICKNESS_CM.times(pvcOnLength))
  const totalPVC = length.plus(PVC_ALLOWANCE_PER_EDGE_CM).times(pvcOnLength)
    .plus(width.plus(PVC_ALLOWANCE_PER_EDGE_CM).times(pvcOnWidth))
    .times(quantity)
  return { errors, result: { item, group, finalLength: finalLength.toString(), finalWidth: finalWidth.toString(),
    totalPVC: totalPVC.toString(), quantity, pvcOnLength, pvcOnWidth } }
}

export function calculateOrder(groups: Group[]) {
  const rows: CalculatedItem[] = []
  const errors = new Map<string, ItemErrors>()
  const totals = new Map<string, Decimal>()
  let pieceCount = 0

  for (const group of groups) {
    for (const item of group.items) {
      const calculated = calculateItem(item, group)
      if (!calculated.result) {
        errors.set(item.id, calculated.errors)
        continue
      }
      const row = calculated.result
      rows.push(row)
      pieceCount += row.quantity
      if (row.totalPVC === '0') continue
      const name = normalizeMaterial(item.material)
      totals.set(name, (totals.get(name) ?? new Exact(0)).plus(row.totalPVC))
    }
  }

  const materials: MaterialTotal[] = Array.from(totals, ([material, length]) => ({ material, length: length.toString() }))
  return { rows, errors, pieceCount, materials }
}
