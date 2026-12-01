import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Printer } from 'lucide-react'
import { Invoice } from '../components/Invoice'
import { PageTitle } from '../components/UI'
import type { calculateOrder } from '../services/calculations'
import { paginateInvoice } from '../services/invoice'
import { persian } from '../services/locale'
import type { Order } from '../services/order'

export function Preview({ order, calculation, back }: { order: Order; calculation: ReturnType<typeof calculateOrder>; back: () => void }) {
  const pages = useMemo(() => paginateInvoice(calculation.rows), [calculation.rows])
  const viewport = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const frame = viewport.current
    if (!frame) return
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / (210 * 96 / 25.4))))
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])
  async function print() {
    await document.fonts.ready
    window.print()
  }
  return <>
    <PageTitle title="پیش‌نمایش فاکتور" description="فاکتور را روی کاغذ A4 چاپ کنید یا در پنجرهٔ چاپ، ذخیره به‌صورت PDF را انتخاب کنید.">
      <button className="button button-primary" onClick={() => void print()}><Printer size={19} />چاپ و ذخیرهٔ PDF</button>
    </PageTitle>
    <div className="preview-shell">
      <div className="preview-toolbar"><button className="button button-quiet" onClick={back}><ArrowRight size={17} />بازگشت به بازبینی</button><span>{persian(pages.length)} برگه <bdi>A4</bdi></span></div>
      <div ref={viewport} className="preview-viewport"><div className="invoice-scale" style={{ zoom: scale }}><Invoice order={order} pages={pages} /></div></div>
    </div>
  </>
}
