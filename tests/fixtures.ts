import type { ImageExtraction } from '../shared/extraction'
import type { Group, Item } from '../src/services/order'

export const uploadFixture = {
  name: 'sample.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAYCAIAAAAUMWhjAAAAJklEQVR4nO3NMQEAAAjDMMC/52ECvlRA00nqs3m9AwAAAAAAAJy1C7oDLV5LB/0AAAAASUVORK5CYII=', 'base64'),
}

export const extractionFixture = {
  groups: [{
    name: 'کمد دیواری',
    items: [{
      partName: 'بدنه',
      length: 158.4, width: 68.5, quantity: 2, pvcOnLength: 1, pvcOnWidth: 0,
      material: 'سفید', notes: 'لبهٔ روبه‌رو',
      confidence: { length: 0.74, width: 0.96, quantity: 0.95, pvcOnLength: 0.94, pvcOnWidth: 0.95, material: 0.88 },
    }],
  }],
} satisfies ImageExtraction

export function item(patch: Partial<Item> = {}): Item {
  return { id: crypto.randomUUID(), partName: 'بدنه', length: '158.4', width: '68.5', quantity: '2',
    pvcOnLength: '0', pvcOnWidth: '0', material: '', notes: '', uncertain: [], ...patch }
}

export function group(items: Item[], name = 'کمد دیواری'): Group {
  return { id: crypto.randomUUID(), name, items }
}
