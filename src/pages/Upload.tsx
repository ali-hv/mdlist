import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { AlertCircle, FileImage, ImageUp, PenLine, Plus, ScanLine, Sparkles, Trash2 } from 'lucide-react'
import { IMAGE_TYPES, MAX_IMAGES } from '../../shared/extraction'
import { Dialog, PageTitle, StepActions } from '../components/UI'
import { Turnstile, turnstileKey } from '../components/Turnstile'
import { validateImage } from '../services/images'
import { displayDecimal, persian } from '../services/locale'
import type { SourceImage } from '../services/order'

export function Upload({ images, add, remove, back, manual, read, busy, progress, error, challengeReset, setToken, token }:
  { images: SourceImage[]; add: (files: File[], replaceId?: string) => void; remove: (id: string) => void
    back: () => void; manual: () => void; read: () => void; busy: boolean; progress: number; error: string
    challengeReset: number; setToken: (value: string) => void; token: string }) {
  const picker = useRef<HTMLInputElement>(null)
  const replacement = useRef<string | undefined>(undefined)
  const validation = useRef<AbortController | null>(null)
  const [dragging, setDragging] = useState(false)
  const [validating, setValidating] = useState(false)
  const [fileError, setFileError] = useState('')
  const [challengeError, setChallengeError] = useState('')
  const [localReset, setLocalReset] = useState(0)
  const [preview, setPreview] = useState<SourceImage | null>(null)
  const locked = busy || validating

  useEffect(() => () => validation.current?.abort(), [])

  function choose(replaceId?: string) {
    replacement.current = replaceId
    if (picker.current) {
      picker.current.multiple = !replaceId
      picker.current.click()
    }
  }

  async function accept(files: File[], replaceId?: string) {
    if (locked || validation.current || !files.length) return
    const controller = new AbortController()
    validation.current = controller
    const available = MAX_IMAGES - images.length
    const accepted: File[] = []
    const messages = new Set<string>()
    setValidating(true)
    setFileError('')
    try {
      for (const file of files.slice(0, replaceId ? 1 : available)) {
        try { await validateImage(file); accepted.push(file) }
        catch (failure) { if (failure instanceof Error) messages.add(failure.message) }
        if (controller.signal.aborted) return
      }
      if (!replaceId && files.length > available) messages.add('در هر نوبت حداکثر ۴ عکس قابل بارگذاری است.')
      if (accepted.length) add(accepted, replaceId)
      setFileError([...messages].join(' '))
    } finally {
      validation.current = null
      if (!controller.signal.aborted) setValidating(false)
    }
  }

  function handlePicker(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    void accept(files, replacement.current)
  }

  return <>
    <PageTitle title="بارگذاری عکس لیست برش" description="از لیست دست‌نویس، اطلاعات قطعات را استخراج کنید یا قطعات را مستقیماً وارد کنید." />
    <div className="upload-layout">
      <section className="panel upload-panel" aria-label="انتخاب عکس‌ها">
        <input ref={picker} type="file" accept={IMAGE_TYPES.join(',')} onChange={handlePicker} hidden />
        <div className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={event => { event.preventDefault(); if (!locked) setDragging(true) }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false) }}
          onDrop={event => { event.preventDefault(); setDragging(false); void accept(Array.from(event.dataTransfer.files)) }}>
          <span className="drop-icon"><ImageUp size={29} strokeWidth={1.65} /></span>
          <strong>عکس‌ها را اینجا رها کنید</strong>
          <span>JPEG، PNG یا WebP · حداکثر ۸ مگابایت برای هر عکس</span>
          <button type="button" className="button button-outline" onClick={() => choose()} disabled={locked || images.length === MAX_IMAGES}><Plus size={17} />انتخاب عکس</button>
          {images.length > 0 && <small>{persian(images.length)} از {persian(MAX_IMAGES)} عکس</small>}
        </div>
        {validating && <p role="status" className="muted">در حال بررسی فایل‌ها…</p>}
        {fileError && <p className="inline-alert" role="alert"><AlertCircle size={17} />{fileError}</p>}
        {images.length > 0 && <ul className="source-list">{images.map((image, index) => <li key={image.id}>
          <button className="source-thumb" onClick={() => setPreview(image)} aria-label={`دیدن عکس ${persian(index + 1)}`}><img src={image.url} alt="" /></button>
          <div className="source-name"><strong title={image.file.name} dir="auto">{image.file.name}</strong><small>{displayDecimal((image.file.size / (1024 * 1024)).toFixed(2))} مگابایت</small></div>
          <button className="button button-quiet" onClick={() => choose(image.id)} disabled={locked}>جایگزینی</button>
          <button className="icon-button danger-icon" aria-label={`حذف عکس ${persian(index + 1)}`} onClick={() => remove(image.id)} disabled={locked}><Trash2 size={17} /></button>
        </li>)}</ul>}
        {turnstileKey && images.length > 0 && !busy && <Turnstile key={`${challengeReset}-${localReset}`} token={setToken} error={setChallengeError} />}
        {challengeError && !busy && <p className="inline-alert" role="alert">{challengeError}
          <button className="button button-quiet" onClick={() => { setChallengeError(''); setToken(''); setLocalReset(value => value + 1) }}>تلاش مجدد</button></p>}
        {error && <p className="inline-alert" role="alert"><AlertCircle size={17} />{error}</p>}
        {busy && <div className="extraction-progress" role="status" aria-live="polite">
          <div><span className="spinner" /><strong>{progress < 0 ? 'آماده‌سازی عکس‌ها…' : progress < 100 ? `ارسال عکس‌ها… ${persian(progress)}٪` : 'در حال خواندن دست‌نوشته…'}</strong></div>
          {progress >= 0 && progress < 100 ? <progress max={100} value={progress} /> : <div className="skeleton-stack"><i /><i /><i /></div>}
        </div>}
      </section>
      <aside className="panel upload-tips">
        <span className="feature-icon"><ScanLine size={22} /></span>
        <h2>برای خواندن دقیق‌تر</h2>
        <ul><li>از برگه در نور یکنواخت و از روبه‌رو عکس بگیرید.</li><li>مطمئن شوید همهٔ ردیف‌ها و عنوان ستون‌ها در تصویر دیده می‌شوند.</li><li>عکس‌ها را به ترتیب برگه‌های لیست برش اضافه کنید.</li></ul>
        <div className="privacy-note"><FileImage size={18} /><span>با انتخاب استخراج، عکس‌ها برای خواندن دست‌خط به سرویس OpenAI ارسال می‌شوند.</span></div>
      </aside>
    </div>
    <StepActions back={back} disabled={locked}>
      <button className="button button-outline" onClick={manual} disabled={locked}><PenLine size={17} />ورود دستی قطعات</button>
      <button className="button button-primary" onClick={read} disabled={locked || !images.length || (!!turnstileKey && !token)}><Sparkles size={18} />استخراج اطلاعات با هوش مصنوعی</button>
    </StepActions>
    {preview && <Dialog title="پیش‌نمایش عکس اصلی" close={() => setPreview(null)} wide><img className="reference-full" src={preview.url} alt="لیست برش بارگذاری‌شده" /></Dialog>}
  </>
}
