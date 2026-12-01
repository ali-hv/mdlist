import { ContactRound, Layers3, Settings2 } from 'lucide-react'
import { NextButton, PageTitle } from '../components/UI'
import type { Order } from '../services/order'
import { asciiDigits, decimalInput, persian, validJalali } from '../services/locale'
import { useState } from 'react'

const fields = [
  { title: 'اطلاعات مشتری و پروژه', icon: ContactRound, inputs: [
    { name: 'customer', label: 'نام سفارش‌دهنده', placeholder: 'نام و نام خانوادگی' },
    { name: 'project', label: 'نام پروژه', placeholder: 'مثلاً کابینت آشپزخانه' },
    { name: 'phone', label: 'شماره تماس', placeholder: '۰۹۱۲۱۲۳۴۵۶۷', ltr: true, mode: 'tel' },
    { name: 'orderDate', label: 'تاریخ سفارش (شمسی)', placeholder: '۱۴۰۵/۰۸/۱۵', ltr: true },
    { name: 'deliveryDate', label: 'تاریخ تحویل (شمسی)', placeholder: '۱۴۰۵/۰۸/۲۵', ltr: true },
  ] },
  { title: 'مشخصات ورق و PVC', icon: Layers3, inputs: [
    { name: 'sheetSpecs', label: 'مشخصات ورق', placeholder: 'جنس، رنگ یا کد ورق' },
    { name: 'sheetDimensions', label: 'ابعاد ورق (سانتی‌متر)', placeholder: '۳۶۶ × ۱۸۳', ltr: true },
    { name: 'sheetCount', label: 'تعداد ورق', placeholder: 'تعداد', ltr: true, mode: 'numeric' },
    { name: 'grain', label: 'جهت طرح ورق' },
    { name: 'pvcSpecs', label: 'مشخصات PVC', placeholder: 'رنگ، کد یا توضیحات نوار' },
  ] },
  { title: 'سربرگ فاکتور', icon: Settings2, inputs: [
    { name: 'company', label: 'عنوان سربرگ', placeholder: 'نام کارگاه یا شرکت' },
    { name: 'invoiceNumber', label: 'شماره فاکتور', placeholder: 'شمارهٔ دلخواه', ltr: true },
  ] },
] as const

function validate(key: keyof Order, input: string) {
  const value = asciiDigits(input.trim())
  if (!value) return ''
  if ((key === 'orderDate' || key === 'deliveryDate') && !validJalali(value)) return 'تاریخ معتبر شمسی به‌شکل سال/ماه/روز وارد کنید.'
  if (key === 'phone' && (!/^\+?[\d() -]+$/.test(value) || !/^\d{7,15}$/.test(value.replace(/\D/g, '')))) return 'شماره تماس معتبر وارد کنید.'
  if (key === 'sheetCount' && (!/^\d{1,6}$/.test(value) || Number(value) < 1)) return 'تعداد ورق باید عدد صحیح مثبت باشد.'
  if (key === 'sheetDimensions') {
    const dimensions = decimalInput(value).split(/\s*[×xX*]\s*/)
    const valid = dimensions.length === 2 && dimensions.every(dimension =>
      /^\d{1,6}(?:\.\d{1,8})?$/.test(dimension) && Number(dimension) > 0 && Number(dimension) <= 100_000)
    if (!valid) return 'طول و عرض ورق را مانند ۳۶۶ × ۱۸۳ وارد کنید.'
  }
  return ''
}

export function OrderForm({ order, change, next }: { order: Order; change: (order: Order) => void; next: () => void }) {
  const [checked, setChecked] = useState(false)
  return <>
    <PageTitle title="مشخصات سفارش" description="اطلاعاتی را که می‌خواهید در سربرگ فاکتور چاپ شود وارد کنید. تکمیل همهٔ فیلدها اختیاری است." />
    <form className="order-form" noValidate onSubmit={event => {
      event.preventDefault()
      setChecked(true)
      const invalid = Object.entries(order).find(([key, value]) => validate(key as keyof Order, value))
      if (invalid) { document.getElementById(`order-${invalid[0]}`)?.focus(); return }
      next()
    }}>
      {fields.map(({ title, icon: Icon, inputs }) => <section className="panel form-panel" key={title}>
        <h2><span className="feature-icon compact"><Icon size={19} /></span>{title}</h2>
        <div className="form-grid">
          {inputs.map(field => {
            const { name, label } = field
            const error = checked ? validate(name, order[name]) : ''
            const id = `order-${name}`
            return <label key={name} htmlFor={id}>
              <span>{label}</span>
              {name === 'grain' ? <select id={id} value={order.grain} onChange={event => change({ ...order, grain: event.target.value as Order['grain'] })}>
                <option value="">تعیین نشده</option><option value="grain">راه‌دار</option><option value="plain">بدون راه</option>
              </select> : <input id={id} value={order[name]} placeholder={field.placeholder} maxLength={
                name === 'sheetSpecs' || name === 'pvcSpecs' ? 140 : name === 'phone' || name === 'invoiceNumber' ? 35 : 85}
                dir={'ltr' in field ? 'ltr' : 'auto'} inputMode={'mode' in field ? field.mode : undefined}
                className={'ltr' in field ? 'technical' : undefined}
                aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
                onChange={event => change({ ...order, [name]: 'ltr' in field ? persian(asciiDigits(event.target.value)) : event.target.value })} />}
              {error && <small className="field-error" id={`${id}-error`}>{error}</small>}
            </label>
          })}
        </div>
      </section>)}
      <div className="step-actions form-actions"><NextButton type="submit">ادامه به بارگذاری عکس</NextButton></div>
    </form>
  </>
}
