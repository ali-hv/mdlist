import { EXTRACTION_API_VERSION, extractionResponseSchema, type ImageExtraction } from '../../shared/extraction'
import { prepareImages } from './images'

export async function extractPhotos(files: File[], token: string, onProgress: (value: number) => void) {
  const body = await prepareImages(files)
  const api = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8787' : '')).replace(/\/+$/, '')
  return new Promise<ImageExtraction[]>((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', `${api}/api/extract?v=${EXTRACTION_API_VERSION}`)
    request.responseType = 'json'
    request.timeout = 120_000
    if (token) request.setRequestHeader('X-Turnstile-Token', token)
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100))
    }
    request.upload.onload = () => onProgress(100)
    request.onload = () => {
      if (request.status < 200 || request.status >= 300) {
        const message = request.response?.error?.message
        reject(new Error(typeof message === 'string' ? message : 'خواندن عکس انجام نشد. اتصال به سرویس را بررسی کنید.'))
        return
      }
      const parsed = extractionResponseSchema.safeParse(request.response)
      if (!parsed.success || parsed.data.pages.length !== files.length) {
        reject(new Error('پاسخ سرویس کامل یا قابل خواندن نبود. دوباره امتحان کنید.'))
        return
      }
      resolve(parsed.data.pages)
    }
    request.onerror = () => reject(new Error('ارتباط با سرویس برقرار نشد. اتصال اینترنت را بررسی کنید.'))
    request.ontimeout = () => reject(new Error('زمان انتظار به پایان رسید. دوباره تلاش کنید.'))
    request.send(body)
  })
}
