import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { Dashboard } from './pages/Dashboard'
import { OrderForm } from './pages/OrderForm'
import { Upload } from './pages/Upload'
import { Review } from './pages/Review'
import { Preview } from './pages/Preview'
import { Dialog, Header, StepRail } from './components/UI'
import { extractPhotos } from './services/ai'
import { calculateOrder } from './services/calculations'
import { extractedGroups, newGroup, newOrder, type Group, type SourceImage } from './services/order'
import { persian } from './services/locale'

type PendingAction = { title: string; text: string; action: () => void; label: string }

export default function App() {
  const [step, setStep] = useState(0)
  const [lastStep, setLastStep] = useState(1)
  const [active, setActive] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [order, setOrder] = useState(newOrder)
  const [groups, setGroups] = useState<Group[]>([])
  const [images, setImages] = useState<SourceImage[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(-1)
  const [readError, setReadError] = useState('')
  const [token, setToken] = useState('')
  const [challengeReset, setChallengeReset] = useState(0)
  const [guide, setGuide] = useState(false)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const originals = useRef(new Map<string, SourceImage>())
  const calculation = useMemo(() => calculateOrder(groups), [groups])
  const referencedImageIds = useMemo(() => new Set([
    ...images.map(image => image.id), ...groups.map(group => group.sourceId),
  ]), [images, groups])

  useEffect(() => {
    if (!dirty) return
    const prevent = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [dirty])
  useEffect(() => {
    for (const [id, image] of originals.current) {
      if (referencedImageIds.has(id)) continue
      URL.revokeObjectURL(image.url)
      originals.current.delete(id)
    }
  }, [referencedImageIds])
  useEffect(() => () => {
    for (const image of originals.current.values()) URL.revokeObjectURL(image.url)
    clearTimeout(noticeTimer.current)
  }, [])

  function go(next: number) {
    setStep(next)
    if (step === 2 && next !== 2) setToken('')
    if (next) setLastStep(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-page-heading]')?.focus({ preventScroll: true }))
  }
  function confirm(title: string, text: string, action: () => void, label = 'ادامه') {
    setPending({ title, text, action, label })
  }
  function toast(value: string) {
    setNotice(value)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 4000)
  }
  function start() {
    function reset() {
      setOrder(newOrder())
      setGroups([])
      setImages([])
      setReadError('')
      setDirty(false)
      setActive(true)
      go(1)
    }
    if (dirty) confirm('ایجاد سفارش جدید', 'اطلاعات سفارش جاری از این فضای کاری حذف می‌شود.', reset, 'ایجاد سفارش جدید')
    else reset()
  }
  function add(files: File[], replaceId?: string) {
    const additions = files.map(file => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }))
    for (const image of additions) originals.current.set(image.id, image)
    setImages(previous => replaceId ? previous.map(image => image.id === replaceId ? additions[0] : image) : [...previous, ...additions])
    setReadError('')
    setDirty(true)
  }
  function remove(id: string) {
    confirm('حذف عکس', 'این عکس از فهرست تصاویر ارسالی حذف می‌شود.', () => {
      setImages(previous => previous.filter(image => image.id !== id))
      setReadError('')
    }, 'حذف عکس')
  }
  function manual() {
    if (!groups.length) setGroups([newGroup()])
    go(3)
  }
  function read() {
    const ids = images.map(image => image.id)
    async function run() {
      setBusy(true)
      setProgress(-1)
      setReadError('')
      try {
        const pages = await extractPhotos(images.map(image => image.file), token, setProgress)
        const extracted = extractedGroups(pages, ids)
        if (!extracted.length) {
          setReadError('ردیف قابل خواندنی پیدا نشد. عکس واضح‌تری بارگذاری کنید یا ورود دستی را انتخاب کنید.')
          return
        }
        const updated = [...groups]
        for (const id of ids) {
          const replacements = extracted.filter(group => group.sourceId === id)
          if (!replacements.length) continue
          const first = updated.findIndex(group => group.sourceId === id)
          if (first === -1) updated.push(...replacements)
          else {
            for (let index = updated.length - 1; index >= first; index--) {
              if (updated[index].sourceId === id) updated.splice(index, 1)
            }
            updated.splice(first, 0, ...replacements)
          }
        }
        setGroups(updated)
        setDirty(true)
        const unreadable = pages.filter(page => !page.groups.length).length
        toast(unreadable ? `استخراج انجام شد. ${persian(unreadable)} عکس ردیف خوانا نداشت.` : 'اطلاعات استخراج شد و آمادهٔ بازبینی است.')
        go(3)
      } catch (failure) {
        setReadError(failure instanceof Error ? failure.message : 'خواندن عکس انجام نشد. دوباره تلاش کنید.')
      } finally {
        setBusy(false)
        setToken('')
        setChallengeReset(value => value + 1)
      }
    }
    if (groups.some(group => group.sourceId && ids.includes(group.sourceId))) {
      confirm('خواندن دوبارهٔ عکس', 'ردیف‌های قبلی عکس‌هایی که با موفقیت خوانده شوند، جایگزین خواهند شد.', () => void run(), 'استخراج دوباره')
    } else void run()
  }

  return <>
    <Header step={step} home={() => go(0)} guide={() => setGuide(true)} busy={busy} />
    {step === 0 ? <Dashboard order={order} draft={active} start={start} resume={() => go(lastStep)} /> :
      <main className={`container workspace ${step >= 3 ? 'workspace-wide' : ''}`}>
        <StepRail step={step} go={go} busy={busy} />
        {step === 1 && <OrderForm order={order} change={value => { setOrder(value); setDirty(true) }} next={() => go(2)} />}
        {step === 2 && <Upload images={images} add={add} remove={remove} back={() => go(1)} manual={manual} read={read} busy={busy} progress={progress} error={readError}
          challengeReset={challengeReset} setToken={setToken} token={token} />}
        {step === 3 && <Review groups={groups} change={value => { setGroups(value); setDirty(true) }} calculation={calculation}
          images={[...originals.current.values()].filter(image => referencedImageIds.has(image.id))}
          back={() => go(2)} next={() => go(4)} confirm={confirm} toast={toast} />}
        {step === 4 && <Preview order={order} calculation={calculation} back={() => go(3)} />}
      </main>}
    {notice && <div className="toast" role="status"><CheckCircle2 size={20} />{notice}<button className="icon-button" aria-label="بستن پیام" onClick={() => setNotice('')}><X size={16} /></button></div>}
    {guide && <Dialog title="راهنمای فرتاک" close={() => setGuide(false)}>
      <ol className="guide-list">
        <li>از میز کار فاکتور جدید بسازید و مشخصات سفارش را وارد کنید.</li>
        <li>عکس لیست برش را برای استخراج بارگذاری کنید یا ورود دستی را انتخاب کنید.</li>
        <li>در بازبینی، ابعاد را به سانتی‌متر و تعداد لبه‌ها را از صفر تا دو وارد کنید. جنس قطعه را از ستون جنس لیست برش بررسی کنید.</li>
        <li>ردیف‌ها را تأیید کنید و از پیش‌نمایش، چاپ یا ذخیرهٔ PDF را بزنید.</li>
      </ol>
      <p className="muted">پیش‌نویس تا زمانی در دسترس است که همین صفحه باز بماند.</p>
    </Dialog>}
    {pending && <Dialog title={pending.title} close={() => setPending(null)}>
      <p>{pending.text}</p>
      <div className="dialog-actions"><button className="button button-outline" autoFocus onClick={() => setPending(null)}>انصراف</button>
        <button className="button button-danger" onClick={() => { setPending(null); pending.action() }}>{pending.label}</button></div>
    </Dialog>}
  </>
}
