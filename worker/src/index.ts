import { EXTRACTION_API_VERSION, isImageType, matchesImageSignature, MAX_IMAGE_BYTES, MAX_IMAGES, MAX_REQUEST_BYTES, type ImageExtraction } from '../../shared/extraction'
import { extractImage, ProviderError, responsesEndpoint } from './extraction'

type Env = {
  FRONTEND_ORIGIN: string
  OPENAI_API_KEY?: string
  OPENAI_BASE_URL: string
  OPENAI_MODEL: string
  TURNSTILE_SECRET_KEY?: string
  EXTRACTION_LIMITER: { limit(input: { key: string }): Promise<{ success: boolean }> }
}

class RequestError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

async function readImages(request: Request) {
  const tooLarge = () => new RequestError(413, 'size', 'حجم مجموع عکس‌ها از حد مجاز ۱۶ مگابایت بیشتر است.')
  if (Number(request.headers.get('Content-Length')) > MAX_REQUEST_BYTES) throw tooLarge()
  const contentType = request.headers.get('Content-Type') ?? ''
  if (!/^multipart\/form-data\s*;/i.test(contentType) || !request.body) {
    throw new RequestError(415, 'format', 'عکس‌ها را به‌صورت فایل ارسال کنید.')
  }
  const reader = request.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel()
        throw tooLarge()
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  let form: FormData
  try {
    form = await new Response(new Blob(chunks), { headers: { 'Content-Type': contentType } }).formData()
  } catch {
    throw new RequestError(400, 'bad_form', 'فایل‌های ارسال‌شده قابل خواندن نیستند.')
  }
  const files = form.getAll('images')
  if (files.length < 1 || files.length > MAX_IMAGES || Array.from(form.keys()).some(key => key !== 'images')) {
    throw new RequestError(400, 'count', 'در هر مرحله یک تا چهار عکس ارسال کنید.')
  }

  return Promise.all(files.map(async file => {
    if (!(file instanceof File) || !file.size || !isImageType(file.type) ||
        !matchesImageSignature(file.type, new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
      throw new RequestError(415, 'file_type', 'فقط عکس‌های JPEG، PNG یا WebP پذیرفته می‌شوند.')
    }
    if (file.size > MAX_IMAGE_BYTES) throw new RequestError(413, 'file_size', 'حجم هر عکس باید حداکثر ۸ مگابایت باشد.')
    return file
  }))
}

async function checkTurnstile(request: Request, secret: string, frontendOrigin: string, ip?: string) {
  const token = request.headers.get('X-Turnstile-Token')
  const rejected = () => new RequestError(403, 'challenge', 'تأیید امنیتی انجام نشد. دوباره تلاش کنید.')
  if (!token || token.length > 2048) throw rejected()
  const body = new URLSearchParams({ secret, response: token })
  if (ip) body.set('remoteip', ip)
  try {
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body, signal: AbortSignal.timeout(8000),
    })
    if (!verification.ok) throw new Error('Siteverify unavailable')
    const data = await verification.json() as { success?: boolean; hostname?: string; action?: string }
    if (!data.success || data.hostname !== new URL(frontendOrigin).hostname || data.action !== 'extract') throw rejected()
  } catch (error) {
    if (error instanceof RequestError) throw error
    throw new RequestError(503, 'challenge_unavailable', 'سرویس تأیید امنیتی موقتاً در دسترس نیست.')
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const origin = request.headers.get('Origin')
    const allowed = !!origin && origin === env.FRONTEND_ORIGIN
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff' })
    if (allowed) headers.set('Access-Control-Allow-Origin', origin)
    const json = (body: unknown, status: number) => Response.json(body, { status, headers })
    const error = (status: number, code: string, message: string) => json({ error: { code, message } }, status)

    if (url.pathname !== '/api/extract') return error(404, 'route', 'این مسیر وجود ندارد.')
    if (!allowed) return error(403, 'origin', 'مبدأ درخواست مجاز نیست.')
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
      headers.set('Access-Control-Allow-Headers', 'Content-Type, X-Turnstile-Token')
      headers.set('Access-Control-Max-Age', '600')
      return new Response(null, { status: 204, headers })
    }
    if (request.method !== 'POST') {
      headers.set('Allow', 'POST, OPTIONS')
      return error(405, 'method', 'روش ارسال درخواست مجاز نیست.')
    }
    try {
      const ip = request.headers.get('CF-Connecting-IP') ?? undefined
      const key = env.OPENAI_API_KEY?.trim()
      const model = env.OPENAI_MODEL?.trim()
      const endpoint = responsesEndpoint(env.OPENAI_BASE_URL)
      if (!key || !model || !endpoint || !env.EXTRACTION_LIMITER) {
        return error(503, 'configuration', 'سرویس خواندن عکس هنوز پیکربندی نشده است. ورود دستی در دسترس است.')
      }
      if (!(await env.EXTRACTION_LIMITER.limit({ key: ip ?? 'local' })).success) {
        headers.set('Retry-After', '60')
        return error(429, 'rate_limit', 'تعداد درخواست‌ها زیاد است. یک دقیقه دیگر تلاش کنید.')
      }
      if (env.TURNSTILE_SECRET_KEY) await checkTurnstile(request, env.TURNSTILE_SECRET_KEY, origin, ip)
      const files = await readImages(request)
      const stop = new AbortController()
      const signal = AbortSignal.any([request.signal, stop.signal, AbortSignal.timeout(100_000)])
      try {
        const pages = await Promise.all(files.map(file => extractImage(file, { endpoint, key, model }, signal)))
        return json({ pages: url.searchParams.get('v') === EXTRACTION_API_VERSION ? pages : pages.map(legacyPage) }, 200)
      } finally {
        stop.abort()
      }
    } catch (failure) {
      if (failure instanceof RequestError || failure instanceof ProviderError) return error(failure.status, failure.code, failure.message)
      return error(503, 'unavailable', 'سرویس موقتاً در دسترس نیست. دوباره تلاش کنید.')
    }
  },
}

// A tab opened before the release still expects pvcMaterial to describe the edge band itself.
function legacyPage(page: ImageExtraction) {
  return { groups: page.groups.map(group => ({ ...group, items: group.items.map(({
    material: _woodStock, confidence: { material: _materialScore, ...confidence }, ...item
  }) => ({ ...item, pvcMaterial: null, confidence: { ...confidence, pvcMaterial: null } })) })) }
}
