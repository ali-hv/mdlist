import { ArrowLeft, ClipboardList, FilePlus2, FileText, ImageUp, Plus, Printer, ScanLine, CalendarDays, Monitor } from 'lucide-react'
import { todayJalali } from '../services/locale'
import type { Order } from '../services/order'

const workflow = [
  { icon: ImageUp, title: 'بارگذاری تصویر', text: 'عکس لیست برش دست‌نویس را از دستگاه خود بارگذاری کنید.' },
  { icon: ClipboardList, title: 'بازبینی و محاسبه', text: 'ابعاد، تعداد و لبه‌های PVC را بررسی کنید. ابعاد برش خودکار محاسبه می‌شوند.' },
  { icon: Printer, title: 'چاپ و دریافت PDF', text: 'فاکتور فارسی را روی برگهٔ A4 چاپ کنید یا به‌صورت PDF ذخیره کنید.' },
]

export function Dashboard({ order, draft, start, resume }: { order: Order; draft: boolean; start: () => void; resume: () => void }) {
  return <main className="container dashboard">
    <div className="dashboard-intro">
      <div><h1 data-page-heading tabIndex={-1}>میز کار</h1><p>سفارش‌های برش و لبه‌چسبانی را برای کارگاه آماده کنید.</p></div>
      <div className="date-label"><CalendarDays size={18} />{todayJalali(true)}</div>
    </div>
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-copy">
        <div className="hero-kicker"><ScanLine size={17} /> فاکتور برش و PVC</div>
        <h2 id="hero-heading">از لیست برش<br />تا <em>فاکتور آمادهٔ چاپ</em></h2>
        <p>عکس دست‌نوشته را بارگذاری کنید، قطعات را بازبینی کنید و سفارش آمادهٔ برش را تحویل بگیرید.</p>
        <button className="button button-primary hero-button" onClick={start}><Plus size={20} />ایجاد فاکتور جدید<ArrowLeft size={18} className="hero-arrow" /></button>
      </div>
      <div className="hero-visual" aria-hidden="true">
        <span className="hero-ring ring-one" /><span className="hero-ring ring-two" /><span className="hero-ring ring-three" />
        <img src="/workshop-hero.webp" alt="" fetchPriority="high" />
      </div>
    </section>
    <section className="workflow-section" aria-labelledby="workflow-heading">
      <h2 id="workflow-heading" className="section-heading">مراحل آماده‌سازی فاکتور</h2>
      <div className="workflow-grid">
        {workflow.map(({ icon: Icon, title, text }) => <article className="workflow-card" key={title}>
          <span className="feature-icon"><Icon size={23} strokeWidth={1.75} /></span>
          <div><h3>{title}</h3><p>{text}</p></div>
        </article>)}
      </div>
    </section>
    <section className="draft-section" aria-labelledby="draft-heading">
      <h2 id="draft-heading" className="section-heading">سفارش جاری</h2>
      <div className="draft-panel">
        <span className="draft-icon">{draft ? <FileText size={24} /> : <FilePlus2 size={24} />}</span>
        <div><h3>{draft ? (order.project || order.customer || 'سفارش بدون عنوان') : 'هنوز سفارشی در جریان نیست'}</h3>
          <p>{draft ? 'برای ادامهٔ ویرایش به سفارش جاری برگردید.' : 'پیش‌نویس سفارش فعال شما در اینجا نمایش داده می‌شود.'}</p>
        </div>
        {draft && <button className="button button-outline" onClick={resume}>ادامهٔ سفارش<ArrowLeft size={17} /></button>}
      </div>
    </section>
    <footer className="dashboard-footer"><Monitor size={15} aria-hidden="true" />پیش‌نویس تا زمانی که این صفحه باز است در دسترس می‌ماند.</footer>
  </main>
}
