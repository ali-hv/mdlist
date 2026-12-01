import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp, Layers3, X } from 'lucide-react'
import { persian } from '../services/locale'

export function Header({ step, home, guide, busy }: { step: number; home: () => void; guide: () => void; busy: boolean }) {
  return <header className="site-header">
    <div className="header-inner">
      <button className="brand" onClick={home} disabled={busy} aria-label="فرتاک، میز کار">
        <span className="brand-mark"><Layers3 size={23} strokeWidth={2} /></span>
        <span className="brand-text"><strong>فرتاک</strong><small>سامانه فاکتور کارگاهی</small></span>
      </button>
      <nav className="top-nav" aria-label="منوی اصلی">
        <button className="active" onClick={home} disabled={busy} aria-current={step === 0 ? 'page' : undefined}>میز کار</button>
      </nav>
      <button className="button button-outline header-help" onClick={guide}><CircleHelp size={17} /><span>راهنما</span></button>
    </div>
  </header>
}

const steps = ['مشخصات سفارش', 'بارگذاری عکس', 'بازبینی قطعات', 'پیش‌نمایش فاکتور']

export function StepRail({ step, go, busy }: { step: number; go: (step: number) => void; busy: boolean }) {
  return <nav className="stepper" aria-label="مراحل فاکتور">
    <ol>{steps.map((label, index) => {
      const number = index + 1
      return <li key={label} className={number === step ? 'current' : number < step ? 'complete' : ''}>
        <button disabled={busy || number >= step} onClick={() => go(number)} aria-current={number === step ? 'step' : undefined}>
          <span className="step-number">{number < step ? <Check size={15} /> : persian(number)}</span><span>{label}</span>
        </button>
      </li>
    })}</ol>
  </nav>
}

export function PageTitle({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-heading"><div><h1 data-page-heading tabIndex={-1}>{title}</h1><p>{description}</p></div>{children}</div>
}

export function StepActions({ back, children, disabled }: { back: () => void; children: ReactNode; disabled?: boolean }) {
  return <div className="step-actions">
    <button className="button button-outline" type="button" onClick={back} disabled={disabled}><ArrowRight size={17} />مرحله قبل</button>
    <div className="step-next">{children}</div>
  </div>
}

export function NextButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className="button button-primary" {...props}>{children}<ArrowLeft size={18} /></button>
}

export function Dialog({ title, close, children, wide = false }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={wide ? 'modal modal-wide' : 'modal'} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="modal-inner">
      <div className="modal-title"><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="بستن" onClick={close}><X size={20} /></button></div>
      {children}
    </div>
  </dialog>
}
