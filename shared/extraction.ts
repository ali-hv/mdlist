import { z } from 'zod'

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const MAX_IMAGES = 4
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024
export const MAX_REQUEST_BYTES = 16 * 1024 * 1024
export const EXTRACTION_API_VERSION = '2'

const confidenceShape = {
  length: z.number().nullable(),
  width: z.number().nullable(),
  quantity: z.number().nullable(),
  pvcOnLength: z.number().nullable(),
  pvcOnWidth: z.number().nullable(),
  material: z.number().nullable(),
}
export type ConfidenceField = keyof typeof confidenceShape
const rawPart = z.strictObject({
  partName: z.string().nullable(),
  length: z.number().nullable(),
  width: z.number().nullable(),
  quantity: z.number().nullable(),
  pvcOnLength: z.number().nullable(),
  pvcOnWidth: z.number().nullable(),
  material: z.string().nullable(),
  notes: z.string().nullable(),
  confidence: z.strictObject(confidenceShape),
})
const rawExtraction = z.strictObject({
  groups: z.array(z.strictObject({ name: z.string().nullable(), items: z.array(rawPart) })),
})
const { $schema: _draft, ...imageJsonSchema } = z.toJSONSchema(rawExtraction, { unrepresentable: 'throw' })
export { imageJsonSchema }

const score = z.number().min(0).max(1).nullable()
const edgeCount = z.number().int().min(0).max(2).nullable()
const validatedPart = rawPart.extend({
  partName: z.string().max(120).nullable(),
  length: z.number().positive().max(100_000).nullable(),
  width: z.number().positive().max(100_000).nullable(),
  quantity: z.number().int().positive().max(100_000).nullable(),
  pvcOnLength: edgeCount,
  pvcOnWidth: edgeCount,
  material: z.string().max(100).nullable(),
  notes: z.string().max(320).nullable(),
  confidence: z.strictObject({
    length: score, width: score, quantity: score, pvcOnLength: score, pvcOnWidth: score, material: score,
  }),
})
export const imageExtractionSchema = z.strictObject({
  groups: z.array(z.strictObject({
    name: z.string().max(120).nullable(),
    items: z.array(validatedPart).min(1).max(150),
  })).max(48),
}).refine(page => page.groups.reduce((count, group) => count + group.items.length, 0) <= 150)
export const extractionResponseSchema = z.strictObject({
  pages: z.array(imageExtractionSchema).min(1).max(MAX_IMAGES),
})
export type ImageExtraction = z.infer<typeof imageExtractionSchema>

export function isImageType(type: string): type is typeof IMAGE_TYPES[number] {
  return IMAGE_TYPES.some(allowed => allowed === type)
}

export function matchesImageSignature(type: string, bytes: Uint8Array) {
  const signature = (offset: number, values: number[]) => values.every((value, index) => bytes[offset + index] === value)
  if (type === 'image/jpeg') return signature(0, [255, 216, 255])
  if (type === 'image/png') return signature(0, [137, 80, 78, 71, 13, 10, 26, 10])
  if (type === 'image/webp') return signature(0, [82, 73, 70, 70]) && signature(8, [87, 69, 66, 80])
  return false
}
