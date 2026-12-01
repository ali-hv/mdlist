import { imageExtractionSchema, imageJsonSchema } from '../../shared/extraction'
import { extractionInstructions } from './prompts'

export class ProviderError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

type ResponseContent = { type?: string; text?: string }
type OpenAIResponse = { status?: string; output?: { type?: string; content?: ResponseContent[] }[] }

export function parseExtractionResponse(raw: unknown) {
  const envelope = raw as OpenAIResponse | null
  if (envelope?.status !== 'completed' || !Array.isArray(envelope.output)) {
    throw new ProviderError(502, 'incomplete', 'خواندن کامل نشد. عکس واضح‌تری را دوباره امتحان کنید.')
  }
  const parts = envelope.output.flatMap(entry =>
    entry?.type === 'message' && Array.isArray(entry.content) ? entry.content : [])
  const text = parts.filter(part => part?.type === 'output_text' && typeof part.text === 'string')
    .map(part => part.text).join('')
  const invalid = () => new ProviderError(502, 'invalid_output', 'پاسخ خواندن عکس معتبر نبود. دوباره امتحان کنید یا اطلاعات را دستی وارد کنید.')
  if (!text || parts.some(part => part?.type === 'refusal')) {
    console.warn('Vision extraction output unavailable', { refusal: parts.some(part => part?.type === 'refusal') })
    throw invalid()
  }
  let decoded: unknown
  try {
    decoded = JSON.parse(text)
  } catch {
    console.warn('Vision extraction output is not JSON', { fenced: text.trimStart().startsWith('\x60\x60\x60') })
    throw invalid()
  }
  const validated = imageExtractionSchema.safeParse(decoded)
  if (!validated.success) {
    console.warn('Vision extraction output did not match the schema', validated.error.issues.slice(0, 8).map(({ code, path }) => ({ code, path })))
    throw invalid()
  }
  return validated.data
}

function asDataUrl(file: File, bytes: ArrayBuffer) {
  const buffer = new Uint8Array(bytes)
  const chunks: string[] = []
  for (let offset = 0; offset < buffer.length; offset += 0x4000) {
    chunks.push(String.fromCharCode(...buffer.subarray(offset, offset + 0x4000)))
  }
  return `data:${file.type};base64,${btoa(chunks.join(''))}`
}

export function responsesEndpoint(baseUrl: string) {
  try {
    const url = new URL(baseUrl)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null
    url.pathname = url.pathname.replace(/\/+$/, '') + '/responses'
    return url
  } catch {
    return null
  }
}

type Provider = { endpoint: URL; key: string; model: string }

async function providerFailure(response: Response) {
  if (response.status >= 300 && response.status < 400) {
    return new ProviderError(502, 'provider_redirect', 'نشانی سرویس خواندن عکس به مسیر دیگری هدایت می‌شود.')
  }
  const body = await response.json().catch(() => null) as { error?: { code?: string; message?: string } } | null
  const detail = [body?.error?.code, body?.error?.message]
    .filter((value): value is string => typeof value === 'string').join(' ')
  if (response.status === 402 || /insufficient_quota|insufficient (?:credits?|balance)|payment required/i.test(detail)) {
    return new ProviderError(503, 'provider_quota', 'اعتبار حساب سرویس خواندن عکس کافی نیست.')
  }
  if (response.status === 401 || response.status === 403) {
    return new ProviderError(502, 'provider_access', 'کلید یا دسترسی حساب به سرویس خواندن عکس تأیید نشد.')
  }
  if (response.status === 429) {
    return new ProviderError(503, 'provider_limit', 'ظرفیت سرویس خواندن عکس موقتاً پر است. کمی بعد دوباره تلاش کنید.')
  }
  if (response.status === 404 || /model_not_found|unsupported_model/i.test(detail)) {
    return new ProviderError(502, 'provider_model', 'مدل یا مسیر سرویس خواندن عکس در دسترس نیست.')
  }
  if (response.status === 400 || response.status === 422) {
    const reason = /json.schema|structured.output|text\.format/i.test(detail) ? 'schema'
      : /input_image|image_url|image input|multimodal/i.test(detail) ? 'image' : 'request'
    return new ProviderError(502, `provider_${reason}`, 'سرویس خواندن عکس قالب درخواست را نپذیرفت.')
  }
  return new ProviderError(502, 'provider_unavailable', 'سرویس خواندن عکس موقتاً پاسخ معتبر نداد. دوباره امتحان کنید.')
}

export async function extractImage(file: File, { endpoint, key, model }: Provider, signal: AbortSignal) {
  try {
    const response = await fetch(endpoint.href, {
      method: 'POST',
      redirect: 'manual',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: 14000,
        instructions: extractionInstructions,
        input: [{ role: 'user', content: [
          { type: 'input_text', text: 'Transcribe the cutting-list entries from this page in source order.' },
          { type: 'input_image', image_url: asDataUrl(file, await file.arrayBuffer()), detail: 'high' },
        ] }],
        text: { format: { type: 'json_schema', name: 'woodworking_cut_list_v2', strict: true, schema: imageJsonSchema } },
      }),
    })
    if (!response.ok) throw await providerFailure(response)
    return parseExtractionResponse(await response.json())
  } catch (error) {
    if (error instanceof ProviderError) throw error
    if (signal.aborted) throw new ProviderError(504, 'timeout', 'زمان خواندن عکس به پایان رسید. عکس‌های کمتری را دوباره امتحان کنید.')
    throw new ProviderError(502, 'provider_connection', 'ارتباط با سرویس خواندن عکس برقرار نشد. دوباره امتحان کنید.')
  }
}
