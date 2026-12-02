const persianDigits = '۰۱۲۳۴۵۶۷۸۹'
const arabicDigits = '٠١٢٣٤٥٦٧٨٩'

export function asciiDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, digit => String(Math.max(persianDigits.indexOf(digit), arabicDigits.indexOf(digit))))
}

export function persian(value: string | number) {
  return String(value).replace(/[0-9]/g, digit => persianDigits[Number(digit)])
}

export function decimalInput(value: string) {
  return asciiDigits(value.trim()).replace(/[٫,،]/g, '.')
}

export function displayDecimal(value: string | number, grouping = false) {
  let [integer, fraction] = String(value).split('.')
  if (grouping) integer = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
  return persian(fraction ? `${integer}٫${fraction}` : integer)
}

export function todayJalali(long = false) {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    timeZone: 'Asia/Tehran', year: 'numeric',
    month: long ? 'long' : '2-digit',
    day: long ? 'numeric' : '2-digit',
    ...(long ? { weekday: 'long' } : {}),
  }).format(new Date())
}

const persianCalendar = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC',
})

export function validJalali(value: string) {
  const match = /^(1\d{3})\/(\d{1,2})\/(\d{1,2})$/.exec(asciiDigits(value.trim()))
  if (!match) return false
  const [year, month, day] = match.slice(1).map(Number)
  if (month < 1 || month > 12 || day < 1 || day > (month <= 6 ? 31 : 30)) return false
  if (month !== 12 || day !== 30) return true
  for (let march = 19; march <= 22; march++) {
    const parts = persianCalendar.formatToParts(new Date(Date.UTC(year + 622, 2, march)))
    if (Number(parts.find(part => part.type === 'year')?.value) === year &&
        Number(parts.find(part => part.type === 'month')?.value) === 12 &&
        Number(parts.find(part => part.type === 'day')?.value) === 30) return true
  }
  return false
}

export function materialLabel(material: string) {
  return persian(material) || 'جنس نامشخص'
}
