import { expect, test, type Page } from '@playwright/test'
import { extractionFixture, uploadFixture } from './fixtures'

async function openUpload(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'ایجاد فاکتور جدید' }).click()
  await page.getByLabel('نام سفارش‌دهنده').fill('نگین احمدی')
  await page.getByLabel('نام پروژه').fill('کمد ورودی')
  await page.getByLabel('شماره تماس').fill('09120000000')
  await page.getByRole('button', { name: 'ادامه به بارگذاری عکس' }).click()
}

test('photo upload, failed request, retry, uncertainty editing and final invoice', async ({ page }) => {
  let attempts = 0
  await page.route(/\/api\/extract\?v=2$/, async route => {
    attempts++
    expect(route.request().postData() ?? '').toContain('name="images"')
    if (attempts === 1) await route.fulfill({ status: 502, json: { error: { message: 'خواندن عکس انجام نشد.' } } })
    else await route.fulfill({ json: { pages: [extractionFixture] } })
  })
  await openUpload(page)
  await page.locator('input[type=file]').setInputFiles(uploadFixture)
  await page.getByRole('button', { name: 'دیدن عکس ۱' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  const extract = page.getByRole('button', { name: 'استخراج اطلاعات با هوش مصنوعی' })
  await extract.click()
  await expect(page.getByRole('alert')).toHaveText('خواندن عکس انجام نشد.')
  await extract.click()
  await expect(page.getByRole('heading', { name: 'بازبینی قطعات' })).toBeVisible()
  const length = page.getByRole('textbox', { name: 'طول اولیه، ردیف ۱' })
  await expect(length).toHaveClass(/uncertain/)
  await page.getByRole('button', { name: 'عکس‌های اصلی' }).click()
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible()
  await page.keyboard.press('Escape')
  await length.fill('۱۵۸٫۵')
  await expect(page.getByText('۱۵۸٫۵ × ۶۸٫۳')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'جنس، ردیف ۱' })).toHaveValue('سفید')
  await expect(page.getByRole('textbox', { name: 'توضیحات، ردیف ۱' })).toHaveValue('لبهٔ روبه‌رو')
  await expect(page.getByRole('region', { name: 'سفید' }).locator('.review-metrics')).toContainText('۳۲۵ سانتی‌متر')
  await page.getByRole('button', { name: 'پیش‌نمایش فاکتور', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('برای ادامه، اطلاعات قطعات را تأیید کنید.')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'پیش‌نمایش فاکتور', exact: true }).click()
  await expect(page.getByText('نگین احمدی')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'جمع PVC به تفکیک جنس' })).toHaveCount(0)
  const firstInvoiceRow = page.locator('.invoice-table .populated-row').first()
  await expect(firstInvoiceRow.locator('.invoice-detail')).toHaveText('لبهٔ روبه‌رو')
  await expect(firstInvoiceRow.locator('.invoice-pvc')).toHaveText('۱ط')
  await expect(firstInvoiceRow.locator('.invoice-detail')).toHaveCSS('border-left-style', 'solid')
  await expect(page.locator('.invoice-table')).toHaveCount(2)
  await page.evaluate(() => { window.print = () => { document.body.dataset.printCalled = 'true' } })
  await page.getByRole('button', { name: 'چاپ و ذخیرهٔ PDF' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-print-called', 'true')
})

test('shows large PVC totals in meters and reveals exact centimeters on hover and click', async ({ page }) => {
  await openUpload(page)
  await page.getByRole('button', { name: 'ورود دستی قطعات' }).click()
  await page.getByRole('textbox', { name: 'طول اولیه، ردیف ۱' }).fill('۴۱۳۷٫۳')
  await page.getByRole('textbox', { name: 'عرض اولیه، ردیف ۱' }).fill('۵۰')
  await page.getByRole('textbox', { name: 'PVC روی طول، ردیف ۱' }).fill('۱')
  await page.getByRole('textbox', { name: 'جنس، ردیف ۱' }).fill('۳ میل')
  await page.getByRole('textbox', { name: 'جنس، ردیف ۱' }).press('Tab')
  const material = page.getByRole('region', { name: '۳ میل' })
  const meters = material.getByRole('button', { name: '۴۱٫۴۱۳ متر' })
  await expect(meters).toBeVisible()
  const tooltip = material.getByRole('tooltip', { includeHidden: true })
  await expect(tooltip).toBeHidden()
  await meters.hover()
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toHaveText('۴٬۱۴۱٫۳ سانتی‌متر')
  await meters.click()
  await material.getByRole('heading').hover()
  await expect(tooltip).toBeVisible()
  await meters.click()
  await material.getByRole('heading').hover()
  await expect(tooltip).toBeHidden()
})

test('manual entry works on mobile and supports reorder and delete confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openUpload(page)
  await page.getByRole('button', { name: 'ورود دستی قطعات' }).click()
  await page.getByRole('textbox', { name: 'نام قطعه، ردیف ۱' }).fill('بدنه')
  await page.getByRole('textbox', { name: 'طول اولیه، ردیف ۱' }).fill('۱۲۲')
  await page.getByRole('textbox', { name: 'عرض اولیه، ردیف ۱' }).fill('۵۰')
  await page.getByRole('button', { name: 'تکثیر ردیف ۱' }).click()
  await page.getByRole('textbox', { name: 'نام قطعه، ردیف ۲' }).fill('طبقه')
  await page.getByRole('button', { name: 'انتقال ردیف ۲ به بالا' }).click()
  await expect(page.getByRole('textbox', { name: 'نام قطعه، ردیف ۱' })).toHaveValue('طبقه')
  await page.getByRole('button', { name: 'حذف ردیف ۲' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'حذف ردیف', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'نام قطعه، ردیف ۲' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'پیش‌نمایش فاکتور', exact: true }).click()
  await expect(page.locator('.invoice-paper')).toHaveCount(1)
})

test('prints 55 extracted rows on exactly two A4 sheets', async ({ page }, testInfo) => {
  const data = structuredClone(extractionFixture)
  const first = { ...data.groups[0].items[0], notes: '', confidence: { ...data.groups[0].items[0].confidence, length: .98 } }
  data.groups[0].items = Array.from({ length: 55 }, (_, index) => ({ ...first, partName: `قطعه ${index + 1}` }))
  await page.route(/\/api\/extract\?v=2$/, route => route.fulfill({ json: { pages: [data] } }))
  await openUpload(page)
  await page.locator('input[type=file]').setInputFiles(uploadFixture)
  await page.getByRole('button', { name: 'استخراج اطلاعات با هوش مصنوعی' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'پیش‌نمایش فاکتور', exact: true }).click()
  const sheets = page.locator('.invoice-paper')
  await expect(sheets).toHaveCount(2)
  await expect(sheets.nth(0).locator('.populated-row')).toHaveCount(52)
  await expect(sheets.nth(1).locator('.populated-row').first().locator('td').first()).toHaveText('۵۳')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button', { name: 'چاپ و ذخیرهٔ PDF' })).toBeHidden()
  const pdf = await page.pdf({ path: testInfo.outputPath('invoice-a4.pdf'), preferCSSPageSize: true })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2)
  expect(pdf.toString('latin1')).toMatch(/\/MediaBox\s*\[0 0 59[45]\.[\d]+ 84[12]\.[\d]+\]/)
})

test('keeps maximum-length notes and headers inside printable A4 bounds', async ({ page }) => {
  const data = structuredClone(extractionFixture)
  data.groups[0].name = 'W'.repeat(120)
  const row = data.groups[0].items[0]
  data.groups[0].items = Array.from({ length: 10 }, () => ({
    ...row, partName: 'W'.repeat(120), notes: 'W'.repeat(320), material: 'W'.repeat(100),
  }))
  await page.route(/\/api\/extract\?v=2$/, route => route.fulfill({ json: { pages: [data] } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'ایجاد فاکتور جدید' }).click()
  await page.getByLabel('عنوان سربرگ').fill('W'.repeat(85))
  await page.getByLabel('نام پروژه').fill('W'.repeat(85))
  await page.getByLabel('نام سفارش‌دهنده').fill('W'.repeat(85))
  await page.getByLabel('مشخصات ورق').fill('W'.repeat(140))
  await page.getByLabel('مشخصات PVC').fill('W'.repeat(140))
  await page.getByLabel('شماره فاکتور').fill('W'.repeat(35))
  await page.getByRole('button', { name: 'ادامه به بارگذاری عکس' }).click()
  await page.locator('input[type=file]').setInputFiles(uploadFixture)
  await page.getByRole('button', { name: 'استخراج اطلاعات با هوش مصنوعی' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'پیش‌نمایش فاکتور', exact: true }).click()
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => document.fonts.ready)
  const metrics = await page.locator('.invoice-paper').evaluateAll(papers => papers.map(paper => {
    const pageBox = paper.getBoundingClientRect()
    const footer = paper.querySelector('.invoice-footer')!.getBoundingClientRect()
    const overflows = Array.from(paper.querySelectorAll('.invoice-detail, .invoice-pvc')).some(cell =>
      cell.scrollWidth > cell.clientWidth + 1)
    return { bottomClearance: pageBox.bottom - footer.bottom, overflows }
  }))
  expect(metrics.length).toBeGreaterThan(2)
  for (const metric of metrics) {
    expect(metric.bottomClearance).toBeGreaterThan(12)
    expect(metric.overflows).toBe(false)
  }
  expect((await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(metrics.length)
})


test('groups review and printable invoices by material across source groups', async ({ page }) => {
  const row = extractionFixture.groups[0].items[0]
  const data = { groups: [
    { name: 'گروه اول', items: [
      { ...row, notes: 'سفید اول' },
      { ...row, material: 'آبی', length: 170, quantity: 1, notes: 'آبی اول' },
    ] },
    { name: 'گروه دوم', items: [
      { ...row, material: ' سفيد ', quantity: 1, pvcOnLength: 0, notes: 'سفید دوم' },
      { ...row, material: 'آبی', length: null, quantity: 3, pvcOnLength: 0, notes: 'قطعهٔ منتقل‌شده' },
    ] },
  ] }
  await page.route(/\/api\/extract\?v=2$/, route => route.fulfill({ json: { pages: [data] } }))
  await openUpload(page)
  await page.locator('input[type=file]').setInputFiles(uploadFixture)
  await page.getByRole('button', { name: 'استخراج اطلاعات با هوش مصنوعی' }).click()
  const overall = page.getByRole('region', { name: 'جمع کل سفارش' })
  const white = page.getByRole('region', { name: 'سفید' })
  const blue = page.getByRole('region', { name: 'آبی' })
  await expect(page.locator('.edit-table')).toHaveCount(2)
  await expect(white.locator('tbody tr')).toHaveCount(2)
  await expect(blue.locator('tbody tr')).toHaveCount(2)
  await expect(overall.locator('.metric strong')).toHaveText(['۴', '۴', '۴۹۸٫۸ سانتی‌متر'])
  await expect(white.locator('.metric strong')).toHaveText(['۲', '۳', '۳۲۴٫۸ سانتی‌متر'])
  await expect(blue.locator('.metric strong')).toHaveText(['۲', '۱', '۱۷۴ سانتی‌متر'])

  await blue.getByRole('textbox', { name: 'طول اولیه، ردیف ۴' }).fill('۱۰۰')
  const material = blue.getByRole('textbox', { name: 'جنس، ردیف ۴' })
  await material.fill('سفید')
  await material.press('Tab')
  await expect(white.locator('tbody tr')).toHaveCount(3)
  await expect(blue.locator('tbody tr')).toHaveCount(1)
  await expect(overall.locator('.metric strong')).toHaveText(['۴', '۷', '۴۹۸٫۸ سانتی‌متر'])
  await expect(white.locator('.metric strong')).toHaveText(['۳', '۶', '۳۲۴٫۸ سانتی‌متر'])

  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'پیش‌نمایش فاکتور', exact: true }).click()
  const papers = page.locator('.invoice-paper')
  await expect(papers).toHaveCount(2)
  await expect(papers.nth(0).locator('.populated-row .invoice-detail')).toHaveText(['سفید اول', 'سفید دوم', 'قطعهٔ منتقل‌شده'])
  await expect(papers.nth(1).locator('.populated-row .invoice-detail')).toHaveText(['آبی اول'])
  await expect(papers.nth(1).locator('.populated-row td').first()).toHaveText('۱')
  await expect(papers.nth(1).locator('.invoice-footer')).toContainText('برگه ۱ از ۱')
  await page.getByRole('combobox', { name: 'جنس', exact: true }).selectOption({ label: 'آبی' })
  await expect(papers).toHaveCount(1)
  await expect(papers.first()).toHaveAccessibleName('آبی، برگه ۱')
  await page.emulateMedia({ media: 'print' })
  expect((await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})
