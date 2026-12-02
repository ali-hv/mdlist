import { useId, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, ArrowDown, ArrowUp, Calculator, Copy, ImageIcon, Layers3, Plus, Ruler, Trash2 } from 'lucide-react'
import type { ConfidenceField } from '../../shared/extraction'
import { Dialog, NextButton, PageTitle, StepActions } from '../components/UI'
import { pvcLengthInMeters, type calculateOrder, type OrderTotals } from '../services/calculations'
import { displayDecimal, materialLabel, persian } from '../services/locale'
import { newGroup, newItem, type Group, type Item, type ItemValues, type SourceImage } from '../services/order'

type Confirm = (title: string, text: string, action: () => void, label?: string) => void

const columns: { name: keyof ItemValues; title: string; numeric?: 'decimal' | 'numeric'; limit?: number }[] = [
  { name: 'partName', title: 'نام قطعه', limit: 120 },
  { name: 'width', title: 'عرض اولیه', numeric: 'decimal' },
  { name: 'length', title: 'طول اولیه', numeric: 'decimal' },
  { name: 'quantity', title: 'تعداد', numeric: 'numeric' },
  { name: 'pvcOnLength', title: 'PVC روی طول', numeric: 'numeric' },
  { name: 'pvcOnWidth', title: 'PVC روی عرض', numeric: 'numeric' },
  { name: 'material', title: 'جنس', limit: 100 },
  { name: 'notes', title: 'توضیحات', limit: 320 },
]

function move<T>(items: T[], index: number, offset: number) {
  const updated = [...items]
  const [item] = updated.splice(index, 1)
  updated.splice(index + offset, 0, item)
  return updated
}

export function Review({ groups, change, calculation, images, back, next, confirm, toast }:
  { groups: Group[]; change: (groups: Group[]) => void; calculation: ReturnType<typeof calculateOrder>; images: SourceImage[]
    back: () => void; next: () => void; confirm: Confirm; toast: (value: string) => void }) {
  const [approved, setApproved] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [source, setSource] = useState<SourceImage | null>(null)
  const [focused, setFocused] = useState<{ id: string; name: keyof ItemValues } | null>(null)
  const referenceSelect = useRef<HTMLSelectElement>(null)
  const { rowCount } = calculation.totals
  const flags = groups.reduce((total, group) => total + group.items.reduce((sum, item) => sum + item.uncertain.length, 0), 0)
  let position = 0

  function update(newGroups: Group[]) {
    setApproved(false)
    change(newGroups)
  }

  function updateGroup(group: Group, changes: Partial<Group>) {
    update(groups.map(entry => entry.id === group.id ? { ...entry, ...changes } : entry))
  }

  function editItem(group: Group, item: Item, key: keyof ItemValues, value: string) {
    updateGroup(group, { items: group.items.map(entry => entry.id === item.id
      ? { ...entry, [key]: value, uncertain: entry.uncertain.filter(field => field !== key) }
      : entry) })
  }

  function focusNew(id: string) {
    requestAnimationFrame(() => document.getElementById(id)?.focus())
  }

  function addRow(group?: Group, material = '') {
    const item = { ...newItem(), material }
    if (group) updateGroup(group, { items: [...group.items, item] })
    else update([...groups, { ...newGroup(), items: [item] }])
    focusNew(`${item.id}-partName`)
  }

  function addGroup() {
    const group = newGroup()
    update([...groups, group])
    focusNew(`group-${group.id}`)
  }

  function duplicate(group: Group, index: number) {
    const item = { ...group.items[index], id: crypto.randomUUID() }
    const items = [...group.items]
    items.splice(index + 1, 0, item)
    updateGroup(group, { items })
    focusNew(`${item.id}-partName`)
    toast('یک نسخه از ردیف اضافه شد.')
  }

  function validate() {
    setSubmitted(true)
    if (!rowCount) { document.getElementById('add-row')?.focus(); return }
    const first = calculation.errors.entries().next().value
    if (first) {
      focusNew(`${first[0]}-${Object.keys(first[1])[0]}`)
      return
    }
    if (approved) next()
    else document.getElementById('approve-rows')?.focus()
  }

  return <>
    <PageTitle title="بازبینی قطعات" description="درستی ابعاد اولیه، تعداد و جهت لبه‌چسبانی را بررسی کنید. همهٔ ابعاد بر حسب سانتی‌متر هستند.">
      {images.length > 0 && <button className="button button-outline" onClick={() => setSource(images[0])}><ImageIcon size={18} />عکس‌های اصلی</button>}
    </PageTitle>
    <section aria-labelledby="order-totals">
      <h2 className="review-summary-title" id="order-totals">جمع کل سفارش</h2>
      <ReviewMetrics totals={calculation.totals} />
    </section>
    {flags > 0 && <div className="review-notice"><AlertCircle size={18} /><span>{persian(flags)} مقدار نامطمئن با رنگ کهربایی مشخص شده است. آن‌ها را با عکس اصلی تطبیق دهید.</span></div>}
    {groups.length > 0 && <p className="table-scroll-hint">برای دیدن همهٔ ستون‌ها، جدول را افقی پیمایش کنید.</p>}
    {calculation.materials.map(({ material, items, totals }) => {
      const label = materialLabel(material)
      const last = items[items.length - 1]
      const focusedError = focused && items.some(({ item }) => item.id === focused.id)
        ? calculation.errors.get(focused.id)?.[focused.name] : undefined
      return <section className="panel group-panel" key={material} aria-label={label}>
        <div className="group-header">
          <span className="feature-icon compact"><Layers3 size={18} /></span>
          <h2 className="material-heading">{label}</h2>
        </div>
        <ReviewMetrics totals={totals} />
        <div className="table-scroll" tabIndex={0} aria-label="جدول قابل پیمایش قطعات">
          <table className="edit-table" aria-label={label}>
            <thead><tr><th scope="col">ردیف</th>{columns.map(column => <th scope="col" key={column.name}>{column.title}</th>)}<th scope="col">طول × عرض برش</th><th scope="col">عملیات</th></tr></thead>
            <tbody>{items.map(({ group, item, index, result: row }, materialIndex) => {
              const rowNumber = persian(++position)
              const errors = calculation.errors.get(item.id)
              const previous = items[materialIndex - 1]
              const following = items[materialIndex + 1]
              function reorder(targetIndex: number) {
                const updated = [...group.items]
                updated[index] = updated[targetIndex]
                updated[targetIndex] = item
                updateGroup(group, { items: updated })
              }
              return <tr key={item.id}>
                <th scope="row">{rowNumber}</th>
                {columns.map(({ name, title, numeric, limit }) => {
                  const flagged = item.uncertain.includes(name as ConfidenceField)
                  const error = errors?.[name]
                  const id = `${item.id}-${name}`
                  const label = `${title}، ردیف ${rowNumber}`
                  const field = {
                    id, value: item[name], 'aria-label': label,
                    'aria-invalid': !!error && (submitted || !!item[name] || flagged),
                    'aria-describedby': error || flagged ? `${id}-hint` : undefined,
                    title: error || (flagged ? 'مقدار نیازمند بازبینی' : item[name]),
                    maxLength: limit ?? 16,
                    className: `${flagged ? 'uncertain ' : ''}${numeric ? 'technical' : ''}`,
                    onFocus: () => setFocused({ id: item.id, name }),
                    onBlur: () => setFocused(null),
                  }
                  return <td className={`cell-${name}`} key={name}>
                    {name === 'material' ? <input {...field} value={undefined} defaultValue={item.material} dir="auto"
                      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur() }}
                      onBlur={event => {
                        field.onBlur()
                        if (event.currentTarget.value !== item.material) editItem(group, item, name, event.currentTarget.value)
                      }} /> : name === 'notes' ? <textarea {...field} rows={1} dir="auto" onChange={event => editItem(group, item, name, event.target.value)} />
                      : <input {...field} dir={numeric ? 'ltr' : 'auto'} inputMode={numeric} onChange={event => editItem(group, item, name, event.target.value)} />}
                    {(error || flagged) && <span className="sr-only" id={`${id}-hint`}>{error || 'مقدار نیازمند بازبینی'}</span>}
                  </td>
                })}
                <td className="calculation-cell">{row ? <bdi dir="ltr">{displayDecimal(row.finalLength)} × {displayDecimal(row.finalWidth)}</bdi> : '—'}</td>
                <td><div className="row-actions">
                  <button className="icon-button" title="تکثیر ردیف" aria-label={`تکثیر ردیف ${rowNumber}`} onClick={() => duplicate(group, index)}><Copy size={15} /></button>
                  <button className="icon-button" title="انتقال به بالا" aria-label={`انتقال ردیف ${rowNumber} به بالا`} disabled={previous?.group.id !== group.id} onClick={() => reorder(previous.index)}><ArrowUp size={15} /></button>
                  <button className="icon-button" title="انتقال به پایین" aria-label={`انتقال ردیف ${rowNumber} به پایین`} disabled={following?.group.id !== group.id} onClick={() => reorder(following.index)}><ArrowDown size={15} /></button>
                  <button className="icon-button danger-icon" title="حذف ردیف" aria-label={`حذف ردیف ${rowNumber}`} onClick={() => confirm('حذف ردیف', 'این قطعه از سفارش جاری حذف می‌شود.', () => updateGroup(group, { items: group.items.filter(entry => entry.id !== item.id) }), 'حذف ردیف')}><Trash2 size={15} /></button>
                </div></td>
              </tr>
            })}</tbody>
          </table>
        </div>
        <div className="group-footer"><button className="button button-quiet" onClick={() => addRow(last.group, last.item.material)}><Plus size={17} />افزودن ردیف</button></div>
        {focusedError && <p className="field-error cell-feedback">{focusedError}</p>}
      </section>
    })}
    <button id="add-row" className="button button-outline add-group" onClick={() => addRow(groups[groups.length - 1])}><Plus size={18} />افزودن ردیف با جنس جدید</button>
    <details className="panel source-groups">
      <summary>گروه‌های قطعات</summary>
      {groups.map((group, groupIndex) => {
        const groupSource = images.find(image => image.id === group.sourceId)
        return <div className="group-header" key={group.id}>
          <span className="feature-icon compact"><Layers3 size={18} /></span>
          <input className="group-name" id={`group-${group.id}`} aria-label={`نام گروه ${persian(groupIndex + 1)}`}
            placeholder={`گروه ${persian(groupIndex + 1)} (اختیاری)`} value={group.name} maxLength={120}
            onChange={event => updateGroup(group, { name: event.target.value })} />
          <div className="group-actions">
            <button className="icon-button" aria-label="افزودن ردیف به گروه" title="افزودن ردیف به گروه" onClick={() => addRow(group)}><Plus size={18} /></button>
            {groupSource && <button className="icon-button" aria-label="مشاهدهٔ عکس این گروه" title="عکس این گروه" onClick={() => setSource(groupSource)}><ImageIcon size={18} /></button>}
            <button className="icon-button" aria-label="گروه به بالا" title="گروه به بالا" disabled={groupIndex === 0} onClick={() => update(move(groups, groupIndex, -1))}><ArrowUp size={17} /></button>
            <button className="icon-button" aria-label="گروه به پایین" title="گروه به پایین" disabled={groupIndex === groups.length - 1} onClick={() => update(move(groups, groupIndex, 1))}><ArrowDown size={17} /></button>
            <button className="icon-button danger-icon" aria-label="حذف گروه" title="حذف گروه" onClick={() => confirm('حذف گروه', 'این گروه و همهٔ قطعات آن از سفارش جاری حذف می‌شوند.', () => update(groups.filter(entry => entry.id !== group.id)), 'حذف گروه')}><Trash2 size={17} /></button>
          </div>
        </div>
      })}
      <div className="group-footer"><button className="button button-quiet" onClick={addGroup}><Plus size={17} />افزودن گروه</button></div>
    </details>
    <div className="confirmation-panel">
      {(submitted || flags > 0) && calculation.errors.size > 0 && <p className="inline-alert" role={submitted ? 'alert' : undefined}><AlertCircle size={17} />{persian(calculation.errors.size)} ردیف مقدار ناقص یا نامعتبر دارد. برای جزئیات، خانهٔ مشخص‌شده را انتخاب کنید.</p>}
      {submitted && !rowCount && <p className="inline-alert" role="alert">برای ساخت فاکتور دست‌کم یک ردیف وارد کنید.</p>}
      <label className="approve-label"><input type="checkbox" id="approve-rows" checked={approved} onChange={event => setApproved(event.target.checked)} />اطلاعات قطعات و مقادیر استخراج‌شده را بررسی و تأیید می‌کنم.</label>
      {submitted && rowCount > 0 && !calculation.errors.size && !approved && <p className="field-error" role="alert">برای ادامه، اطلاعات قطعات را تأیید کنید.</p>}
    </div>
    <StepActions back={back}><NextButton onClick={validate}>پیش‌نمایش فاکتور</NextButton></StepActions>
    {source && <Dialog title="عکس اصلی لیست برش" close={() => setSource(null)} wide>
      {images.length > 1 && <label className="reference-select">انتخاب عکس
        <select ref={referenceSelect} value={source.id} onChange={event => setSource(images.find(image => image.id === event.target.value) ?? source)}>
          {images.map(image => <option key={image.id} value={image.id}>{image.file.name}</option>)}
        </select></label>}
      <img className="reference-full" src={source.url} alt="تصویر اصلی فهرست برش برای تطبیق با ردیف‌ها" />
    </Dialog>}
  </>
}

function MaterialLength({ centimeters }: { centimeters: string }) {
  const hintId = useId()
  const [pinned, setPinned] = useState(false)
  const meters = pvcLengthInMeters(centimeters)
  const exact = <><bdi dir="ltr">{displayDecimal(centimeters, true)}</bdi> سانتی‌متر</>
  if (meters === null) return exact
  return <span className="material-length" data-pinned={pinned}>
    <button type="button" aria-describedby={hintId} aria-expanded={pinned} onClick={() => setPinned(value => !value)}
      onKeyDown={event => { if (event.key === 'Escape') setPinned(false) }}>
      <bdi dir="ltr">{displayDecimal(meters, true)}</bdi> متر
    </button>
    <span className="material-length-hint" id={hintId} role="tooltip">{exact}</span>
  </span>
}

function ReviewMetrics({ totals }: { totals: OrderTotals }) {
  return <div className="review-metrics">
    <Metric icon={<Layers3 size={19} />} label="ردیف قطعه" value={persian(totals.rowCount)} />
    <Metric icon={<Calculator size={19} />} label="تعداد قطعات معتبر" value={displayDecimal(totals.pieceCount, true)} />
    <Metric icon={<Ruler size={19} />} label="مجموع مقدار PVC" value={<MaterialLength centimeters={totals.totalPVC} />} />
  </div>
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: ReactNode }) {
  return <div className="metric"><span className="feature-icon compact">{icon}</span><span>{label}</span><strong>{value}</strong></div>
}
