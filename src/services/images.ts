import { isImageType, matchesImageSignature, MAX_IMAGE_BYTES, MAX_REQUEST_BYTES } from '../../shared/extraction'

export async function validateImage(file: File) {
  if (!file.size || !isImageType(file.type) ||
      !matchesImageSignature(file.type, new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    throw new Error('فقط عکس‌های سالم JPEG، PNG و WebP قابل بارگذاری هستند.')
  }
  if (file.size > MAX_IMAGE_BYTES) throw new Error('حجم هر عکس باید حداکثر ۸ مگابایت باشد.')
  // Probe actual decoding as well as the signature so damaged files fail before upload.
  try {
    const image = await createImageBitmap(file)
    image.close()
  } catch {
    throw new Error('این عکس باز نمی‌شود. نسخهٔ دیگری را بارگذاری کنید.')
  }
}

export async function prepareImage(file: File) {
  const image = await createImageBitmap(file)
  try {
    const largest = Math.max(image.width, image.height)
    if (largest <= 3200 && file.size <= 3 * 1024 * 1024) return file
    const scale = Math.min(1, 3200 / largest)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) return file
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    return blob && blob.size < file.size
      ? new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: blob.type })
      : file
  } finally {
    image.close()
  }
}

export async function prepareImages(originals: File[]) {
  const files: File[] = []
  for (const original of originals) files.push(await prepareImage(original))
  const body = new FormData()
  if (files.reduce((total, file) => total + file.size, 0) > MAX_REQUEST_BYTES - 16384) {
    throw new Error('حجم مجموع عکس‌ها زیاد است. عکس‌های کمتری را در هر نوبت بفرستید.')
  }
  for (const file of files) body.append('images', file)
  return body
}
