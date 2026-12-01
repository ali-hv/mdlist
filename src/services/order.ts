import type { ConfidenceField, ImageExtraction } from '../../shared/extraction'
import { persian, todayJalali } from './locale'

export const DEFAULT_COMPANY = 'تعاونی صنعت چوب فرتاک'

export type Order = {
  company: string
  invoiceNumber: string
  customer: string
  project: string
  phone: string
  orderDate: string
  deliveryDate: string
  sheetSpecs: string
  sheetDimensions: string
  sheetCount: string
  grain: '' | 'grain' | 'plain'
  pvcSpecs: string
}
export function newOrder(): Order {
  return { company: DEFAULT_COMPANY, invoiceNumber: '', customer: '', project: '', phone: '',
    orderDate: todayJalali(), deliveryDate: '', sheetSpecs: '', sheetDimensions: '', sheetCount: '', grain: '', pvcSpecs: '' }
}

export type ItemValues = {
  partName: string
  length: string
  width: string
  quantity: string
  pvcOnLength: string
  pvcOnWidth: string
  material: string
  notes: string
}
export type Item = ItemValues & { id: string; uncertain: ConfidenceField[] }
export type Group = { id: string; name: string; sourceId?: string; items: Item[] }
export type SourceImage = { id: string; file: File; url: string }

export function newItem(): Item {
  return { id: crypto.randomUUID(), partName: '', length: '', width: '', quantity: '۱', pvcOnLength: '۰',
    pvcOnWidth: '۰', material: '', notes: '', uncertain: [] }
}

export function newGroup(): Group {
  return { id: crypto.randomUUID(), name: '', items: [newItem()] }
}

export function extractedGroups(pages: ImageExtraction[], imageIds: string[]): Group[] {
  const numberText = (value: number | null) => value === null ? '' : persian(value.toLocaleString('en-US', {
    useGrouping: false, maximumFractionDigits: 20,
  })).replace('.', '٫')
  return pages.flatMap((page, index) => page.groups.map(group => ({
    id: crypto.randomUUID(),
    name: group.name ?? '',
    sourceId: imageIds[index],
    items: group.items.map(item => {
      const uncertain = (Object.keys(item.confidence) as ConfidenceField[]).filter(field =>
        item.confidence[field] === null || item.confidence[field] < 0.8 || item[field] === null)
      return {
        id: crypto.randomUUID(), partName: item.partName ?? '', notes: item.notes ?? '',
        length: numberText(item.length), width: numberText(item.width), quantity: numberText(item.quantity),
        pvcOnLength: numberText(item.pvcOnLength), pvcOnWidth: numberText(item.pvcOnWidth),
        material: item.material ?? '', uncertain,
      }
    }),
  })))
}
