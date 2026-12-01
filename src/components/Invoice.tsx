import { displayDecimal, persian } from '../services/locale'
import type { Order } from '../services/order'
import { INVOICE_ROW_HEIGHT_MM, type InvoicePage } from '../services/invoice'

function Header({ order }: { order: Order }) {
  const dense = [order.company, order.project, order.customer, order.sheetSpecs, order.pvcSpecs].some(value => value.length > 42)
  return <>
    <div className={`invoice-brand ${dense ? 'invoice-brand-dense' : ''}`}><span>شماره <bdi>{persian(order.invoiceNumber || '—')}</bdi></span><h2>{order.company}</h2><span /></div>
    <div className={`invoice-topline ${dense ? 'invoice-header-dense' : ''}`}>
      <span>نام پروژه <bdi>{order.project}</bdi></span>
      <span>تلفن <bdi dir="ltr">{persian(order.phone)}</bdi></span>
      <span>تاریخ سفارش <bdi dir="ltr">{persian(order.orderDate)}</bdi></span>
      <span>تاریخ تحویل <bdi dir="ltr">{persian(order.deliveryDate)}</bdi></span>
    </div>
    <div className={`invoice-metadata ${dense ? 'invoice-header-dense' : ''}`}>
      <div>
        <p><strong>سفارش‌دهنده</strong><bdi>{order.customer}</bdi></p>
        <p><strong>مشخصات PVC</strong><bdi>{persian(order.pvcSpecs)}</bdi></p>
      </div>
      <div>
        <p><strong>مشخصات ورق</strong><bdi>{persian(order.sheetSpecs)}</bdi></p>
        <p><strong>ابعاد ورق</strong><bdi dir="ltr">{persian(order.sheetDimensions)}</bdi></p>
        <p className="grain-options">
          <span><i>{order.grain === 'grain' ? '✓' : ''}</i> راه‌دار</span><span><i>{order.grain === 'plain' ? '✓' : ''}</i> بدون راه</span>
        </p>
      </div>
      <div className="invoice-sheet-count"><p><strong>تعداد ورق</strong><bdi>{persian(order.sheetCount)}</bdi></p></div>
    </div>
  </>
}

type Column = InvoicePage['columns'][number]
function PartsTable({ column }: { column: Column }) {
  return <table className="invoice-table" aria-label="قطعات برش">
    <colgroup><col className="iv-number" /><col className="iv-dimension" /><col className="iv-dimension" /><col className="iv-qty" /><col className="iv-pvc" /><col /></colgroup>
    <thead><tr><th scope="col">ش</th><th scope="col">طول</th><th scope="col">عرض</th><th scope="col">تعداد</th><th scope="col">شرح PVC</th><th scope="col">توضیحات</th></tr></thead>
    <tbody>
      {column.rows.map(row => {
        const edges = [row.pvcOnLength ? `${persian(row.pvcOnLength)}ط` : '', row.pvcOnWidth ? `${persian(row.pvcOnWidth)}ع` : ''].filter(Boolean).join(' + ')
        return <tr key={row.number} className="populated-row" style={{ height: `${row.units * INVOICE_ROW_HEIGHT_MM}mm` }}>
          <td>{persian(row.number)}</td>
          <td className={row.finalLength.length > 10 ? 'iv-small' : undefined}><bdi dir="ltr">{displayDecimal(row.finalLength)}</bdi></td>
          <td className={row.finalWidth.length > 10 ? 'iv-small' : undefined}><bdi dir="ltr">{displayDecimal(row.finalWidth)}</bdi></td>
          <td>{persian(row.quantity)}</td>
          <td className="invoice-pvc" dir="rtl">{edges || '—'}</td>
          <td className="invoice-detail" dir="rtl">{row.details.map((line, index) => <div key={index} dir="auto">{line}</div>)}</td>
        </tr>
      })}
      {Array.from({ length: column.empty }, (_, index) => <tr aria-hidden="true" key={index}>
        <td /><td /><td /><td /><td /><td />
      </tr>)}
    </tbody>
  </table>
}

export function Invoice({ order, pages }: { order: Order; pages: InvoicePage[] }) {
  return <div className="invoice-document">
    {pages.map(({ columns }, index) => <article className="invoice-paper" key={index} aria-label={`برگه ${persian(index + 1)}`}>
      <Header order={order} />
      <div className="invoice-columns"><PartsTable column={columns[0]} /><PartsTable column={columns[1]} /></div>
      <div className="invoice-footer"><span>امضای سفارش‌دهنده</span><small>برگه {persian(index + 1)} از {persian(pages.length)}</small></div>
    </article>)}
  </div>
}
