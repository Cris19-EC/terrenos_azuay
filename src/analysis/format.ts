const numbers = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 })
const integers = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 0 })
const decimals = new Intl.NumberFormat('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const significant = new Intl.NumberFormat('es-EC', { maximumSignificantDigits: 5 })
export const nameOrder = new Intl.Collator('es-EC', { numeric: true, sensitivity: 'base' })

export const number = (value: number | null | undefined) => value == null ? '—' : numbers.format(value)
export const integer = (value: number) => integers.format(value)
export const usd = (value: number | null | undefined) => value == null ? '—' : 'USD ' + numbers.format(value)
export const unit = (value: number | null | undefined) => value == null ? '—' : 'USD ' + decimals.format(value) + '/m²'
export const meters = (value: number | null | undefined) => value == null ? '—' : number(value) + ' m²'
export const percent = (value: number | null) => value == null ? '—' : number(value * 100) + ' %'
export const compact = (value: number) => value >= 1e6 ? number(value / 1e6) + ' M' : value >= 1e3 ? number(value / 1e3) + ' mil' : number(value)
export const statistic = (value: number) => value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 1e9)
  ? value.toExponential(3).replace('.', ',') : significant.format(value)
