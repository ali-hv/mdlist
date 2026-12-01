import { afterEach, describe, expect, it, vi } from 'vitest'
import { extractionResponseSchema, imageJsonSchema, imageExtractionSchema } from '../shared/extraction'
import { extractedGroups } from '../src/services/order'
import { parseExtractionResponse, responsesEndpoint } from '../worker/src/extraction'
import worker from '../worker/src/index'
import { extractionFixture, uploadFixture } from './fixtures'

const envelope = (value: unknown) => ({ status: 'completed', output: [
  { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] },
] })
const origin = 'http://localhost:5173'
const url = 'http://localhost:8787/api/extract?v=2'
const key = 'unit-test-key'
const environment = () => ({
  FRONTEND_ORIGIN: origin, OPENAI_API_KEY: key, OPENAI_BASE_URL: 'https://vision.example/gateway/v1/',
  OPENAI_MODEL: 'vision-test-model',
  EXTRACTION_LIMITER: { limit: vi.fn().mockResolvedValue({ success: true }) },
})
function multipart(files: File[], endpoint = url) {
  const body = new FormData()
  files.forEach(file => body.append('images', file))
  return new Request(endpoint, { method: 'POST', headers: { Origin: origin }, body })
}
afterEach(() => vi.unstubAllGlobals())

describe('structured extraction', () => {
  it('accepts null fields and highlights uncertainty without inventing values', () => {
    const result = structuredClone(extractionFixture) as ReturnType<typeof imageExtractionSchema.parse>
    result.groups[0].items[0].width = null
    result.groups[0].items[0].quantity = null
    result.groups[0].items[0].length = 1e-8
    const page = parseExtractionResponse(envelope(result))
    const [group] = extractedGroups([page], ['original-photo'])
    expect(group.sourceId).toBe('original-photo')
    expect(group.items[0]).toMatchObject({ width: '', length: '۰٫۰۰۰۰۰۰۰۱', quantity: '', uncertain: ['length', 'width', 'quantity'] })
    expect(imageJsonSchema).toMatchObject({ type: 'object', additionalProperties: false })
  })

  it('rejects malformed output, strings for numbers and invalid edge counts', () => {
    const invalid = structuredClone(extractionFixture)
    invalid.groups[0].items[0].pvcOnLength = 3
    expect(extractionResponseSchema.safeParse({ pages: [invalid] }).success).toBe(false)
    expect(() => parseExtractionResponse(envelope(invalid))).toThrow()
    expect(() => parseExtractionResponse(envelope({ groups: [{ name: null, items: [{ length: '10' }] }] }))).toThrow()
    expect(() => parseExtractionResponse({ status: 'incomplete' })).toThrow()
    expect(() => parseExtractionResponse({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] })).toThrow()
  })

  it('keeps board materials and handwritten notes on every source row, including rows without PVC', () => {
    const materials = ['سفید', 'سفید', 'سفید', 'آبی', 'سفید', '۳ میل']
    const row = extractionFixture.groups[0].items[0]
    const page = parseExtractionResponse(envelope({ groups: [{ name: null, items: materials.map((material, index) => ({
      ...row, material, pvcOnLength: index === 3 || index === 5 ? 0 : 1, notes: index === 0 ? 'ش ۱ط' : null,
    })) }] }))
    const [group] = extractedGroups([page], ['original-photo'])
    expect(group.items.map(item => item.material)).toEqual(materials)
    expect(group.items.map(item => item.notes)).toEqual(['ش ۱ط', '', '', '', '', ''])
  })

  it('builds the Responses endpoint from a plain HTTPS API base', () => {
    expect(responsesEndpoint('https://api.openai.com/v1')?.href).toBe('https://api.openai.com/v1/responses')
    expect(responsesEndpoint('https://user:password@vision.example/v1')).toBeNull()
    expect(responsesEndpoint('https://vision.example/v1?route=main')).toBeNull()
    expect(responsesEndpoint('http://vision.example/v1')).toBeNull()
  })
})

describe('the Worker extraction endpoint', () => {
  it('restricts CORS and handles preflight', async () => {
    const unknown = await worker.fetch(new Request(url, { headers: { Origin: 'https://unknown.example' }, method: 'OPTIONS' }), environment())
    expect(unknown.status).toBe(403)
    expect(unknown.headers.get('Access-Control-Allow-Origin')).toBeNull()
    const valid = await worker.fetch(new Request(url, { headers: { Origin: origin }, method: 'OPTIONS' }), environment())
    expect(valid.status).toBe(204)
    expect(valid.headers.get('Access-Control-Allow-Origin')).toBe(origin)
  })

  it('validates signatures, limits payloads and returns an actionable missing-secret error', async () => {
    const spoofed = await worker.fetch(multipart([new File(['not a JPEG'], 'spoof.jpg', { type: 'image/jpeg' })]), environment())
    expect(spoofed.status).toBe(415)
    const huge = await worker.fetch(new Request(url, { method: 'POST', headers: { Origin: origin, 'Content-Length': '20000000' } }), environment())
    expect(huge.status).toBe(413)
    const unconfigured = await worker.fetch(multipart([]), { ...environment(), OPENAI_API_KEY: undefined })
    expect(unconfigured.status).toBe(503)
    expect(await unconfigured.json()).toMatchObject({ error: { code: 'configuration' } })
  })

  it('uses the configured model, sends image only to Responses and returns validated pages in upload order', async () => {
    const anotherPage = structuredClone(extractionFixture)
    anotherPage.groups[0].name = 'دوم'
    const upstream = vi.fn().mockResolvedValueOnce(Response.json(envelope(extractionFixture)))
      .mockResolvedValueOnce(Response.json(envelope(anotherPage)))
    vi.stubGlobal('fetch', upstream)
    const response = await worker.fetch(multipart([
      new File([uploadFixture.buffer], 'first.png', { type: uploadFixture.mimeType }),
      new File([uploadFixture.buffer], 'second.png', { type: uploadFixture.mimeType }),
    ]), environment())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ pages: [extractionFixture, anotherPage] })
    const [endpoint, submitted] = upstream.mock.calls[0]
    expect(endpoint).toBe('https://vision.example/gateway/v1/responses')
    expect(submitted.redirect).toBe('manual')
    expect(submitted.headers.Authorization).toBe(`Bearer ${key}`)
    const body = JSON.parse(submitted.body)
    expect(body).toMatchObject({ model: 'vision-test-model', store: false, text: { format: { strict: true, type: 'json_schema' } } })
    expect(body.input[0].content[1].image_url).toMatch(/^data:image\/png;base64,/)
  })

  it('fails closed on rate limiting and missing Turnstile tokens', async () => {
    const env = environment()
    env.EXTRACTION_LIMITER.limit.mockResolvedValueOnce({ success: false })
    const limited = await worker.fetch(multipart([]), env)
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    const denied = await worker.fetch(multipart([]), { ...env, TURNSTILE_SECRET_KEY: 'test-turnstile-secret' })
    expect(denied.status).toBe(403)
    expect(await denied.json()).toMatchObject({ error: { code: 'challenge' } })
  })

  it('keeps the response contract readable for old tabs without labeling board stock as PVC', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(envelope(extractionFixture))))
    const response = await worker.fetch(multipart([
      new File([uploadFixture.buffer], 'example.png', { type: uploadFixture.mimeType }),
    ], url.split('?')[0]), environment())
    const row = (await response.json()).pages[0].groups[0].items[0]
    expect(row).toMatchObject({ pvcMaterial: null, confidence: { pvcMaterial: null }, notes: 'لبهٔ روبه‌رو' })
    expect(row).not.toHaveProperty('material')
  })

  it('reports provider billing errors without exposing upstream error text', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: { message: 'private upstream detail' } }, { status: 402 })))
    const response = await worker.fetch(multipart([new File([uploadFixture.buffer], 'example.png', { type: uploadFixture.mimeType })]), environment())
    expect(response.status).toBe(503)
    const payload = await response.json()
    expect(payload).toMatchObject({ error: { code: 'provider_quota' } })
    expect(JSON.stringify(payload)).not.toContain('private upstream detail')
  })

  it('rejects a provider redirect without forwarding the upload or credential', async () => {
    const upstream = vi.fn().mockResolvedValue(Response.redirect('https://elsewhere.example/v1/responses', 307))
    vi.stubGlobal('fetch', upstream)
    const response = await worker.fetch(multipart([new File([uploadFixture.buffer], 'example.png', { type: uploadFixture.mimeType })]), environment())
    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({ error: { code: 'provider_redirect' } })
    expect(upstream).toHaveBeenCalledTimes(1)
  })
})
