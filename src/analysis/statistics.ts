import { rules } from '../config'
import type { Land } from '../types'

export function sorted(values: number[]) {
  return [...values].sort((a, b) => a - b)
}

export function quantile(ordered: number[], p: number): number | null {
  if (!ordered.length) return null
  const index = (ordered.length - 1) * p
  const before = Math.floor(index)
  const after = Math.ceil(index)
  return ordered[before] + (ordered[after] - ordered[before]) * (index - before)
}

export function describe(values: number[]) {
  const ordered = sorted(values)
  const q1 = quantile(ordered, 0.25)
  const median = quantile(ordered, 0.50)
  const q3 = quantile(ordered, 0.75)
  return {
    n: ordered.length, median, q1, q3,
    iqr: q1 === null || q3 === null ? null : q3 - q1,
    min: ordered[0] ?? null, max: ordered.at(-1) ?? null,
    mean: ordered.length ? ordered.reduce((total, value) => total + value / ordered.length, 0) : null,
  }
}

export function groupBy<T>(values: T[], key: (value: T) => string) {
  const groups = new Map<string, T[]>()
  for (const value of values) {
    const groupKey = key(value)
    const group = groups.get(groupKey) ?? []
    group.push(value)
    groups.set(groupKey, group)
  }
  return groups
}

const outlierGroup = (row: Land) => JSON.stringify([row.parish, row.zone])

export function findOutliers(records: Land[]) {
  const flagged = new Set<string>()
  const insufficient: { parish: string; zone: Land['zone']; n: number }[] = []
  const zeroSpread: { parish: string; zone: Land['zone']; n: number }[] = []
  for (const rows of groupBy(records, outlierGroup).values()) {
    const { q1, q3, iqr } = describe(rows.map(row => row.unitPrice))
    const group = { parish: rows[0].parish, zone: rows[0].zone, n: rows.length }
    if (rows.length < rules.minimumGroup || group.zone === 'Sin dato') {
      insufficient.push(group)
    } else if (iqr === 0) {
      zeroSpread.push(group)
    } else if (q1 !== null && q3 !== null && iqr !== null) {
      const low = q1 - rules.outlierMultiplier * iqr
      const high = q3 + rules.outlierMultiplier * iqr
      for (const row of rows) if (row.unitPrice < low || row.unitPrice > high) flagged.add(row.key)
    }
  }
  return { flagged, insufficient, zeroSpread }
}

export function proportions(rows: Land[]) {
  const definitions = [
    { label: 'Servicios básicos', yes: (row: Land) => row.services === 'Sí', unknown: (row: Land) => row.services === 'Sin dato' },
    { label: 'Alcantarillado', yes: (row: Land) => row.sewer === 'Sí', unknown: (row: Land) => row.sewer === 'Sin dato' },
    { label: 'Topografía plana', yes: (row: Land) => row.topography === 'Plano', unknown: (row: Land) => row.topography === 'Sin dato' },
  ]
  return definitions.map(({ label, yes, unknown }) => {
    const count = rows.filter(yes).length
    return { label, count, total: rows.length, unknown: rows.filter(unknown).length, ratio: rows.length ? count / rows.length : null }
  })
}

export function summarizeParishes(rows: Land[], names: string[]) {
  const byParish = groupBy(rows, row => row.parish)
  return names.map(name => {
    const lands = byParish.get(name) ?? []
    return {
      name, count: lands.length, lands,
      price: describe(lands.map(row => row.price)),
      area: describe(lands.map(row => row.area)),
      unit: describe(lands.map(row => row.unitPrice)),
      services: proportions(lands),
    }
  })
}

export type ParishSummary = ReturnType<typeof summarizeParishes>[number]
export type OutlierReport = ReturnType<typeof findOutliers>

export interface DispersionStats {
  n: number
  min: number | null
  max: number | null
  range: number | null
  mean: number | null
  median: number | null
  q1: number | null
  q3: number | null
  iqr: number | null
  variance: number | null
  stdDev: number | null
  cv: number | null
  pearsonSkewness: number | null
  skewness: number | null
  kurtosis: number | null
}

export function dispersion(values: number[]): DispersionStats {
  const ordered = sorted(values)
  const n = ordered.length
  const empty: DispersionStats = {
    n, min: null, max: null, range: null, mean: null, median: null,
    q1: null, q3: null, iqr: null, variance: null, stdDev: null, cv: null,
    pearsonSkewness: null, skewness: null, kurtosis: null,
  }
  if (!n) return empty
  const min = ordered[0]
  const max = ordered[n - 1]
  const range = max - min
  const mean = ordered.reduce((sum, v) => sum + v / n, 0)
  const q1 = quantile(ordered, 0.25)
  const median = quantile(ordered, 0.5)
  const q3 = quantile(ordered, 0.75)
  const iqr = q1 === null || q3 === null ? null : q3 - q1
  if (n < 2) return { ...empty, min, max, range, mean, median, q1, q3, iqr }
  const sqSum = ordered.reduce((sum, v) => sum + (v - mean) ** 2, 0)
  const variance = sqSum / (n - 1)
  const stdDev = Math.sqrt(variance)
  const cv = mean > 0 ? stdDev / mean : null
  const pearsonSkewness = stdDev > 0 && median !== null ? (3 * (mean - median)) / stdDev : null
  let skewness: number | null = null
  let kurtosis: number | null = null
  if (stdDev > 0) {
    const m3 = ordered.reduce((sum, v) => sum + ((v - mean) / stdDev) ** 3, 0) / n
    const m4 = ordered.reduce((sum, v) => sum + ((v - mean) / stdDev) ** 4, 0) / n
    skewness = m3
    kurtosis = m4 - 3
  }
  return { n, min, max, range, mean, median, q1, q3, iqr, variance, stdDev, cv, pearsonSkewness, skewness, kurtosis }
}

export interface HistogramBin { low: number; high: number; count: number }
export interface Histogram {
  bins: HistogramBin[]
  overflow: { low: number; count: number } | null
  width: number
}

// Clases de Sturges sobre [mín, P95]. Los valores por encima del P95 se agrupan en una clase abierta
// para que la cola larga no comprima todas las barras en la primera clase.
export function histogram(values: number[]): Histogram {
  const ordered = sorted(values)
  const n = ordered.length
  if (!n) return { bins: [], overflow: null, width: 0 }
  const min = ordered[0]
  const max = ordered[n - 1]
  const k = Math.min(10, Math.max(3, Math.ceil(1 + 3.322 * Math.log10(n))))
  const p95 = quantile(ordered, 0.95) ?? max
  const useOverflow = n >= 20 && p95 > min && p95 < max
  const upper = useOverflow ? p95 : max
  const width = upper > min ? (upper - min) / k : 1
  const bins: HistogramBin[] = Array.from({ length: upper > min ? k : 1 }, (_, i) => ({
    low: min + i * width, high: upper > min ? min + (i + 1) * width : max, count: 0,
  }))
  let overflowCount = 0
  for (const value of ordered) {
    if (useOverflow && value > upper) { overflowCount++; continue }
    const index = upper > min ? Math.min(bins.length - 1, Math.floor((value - min) / width)) : 0
    bins[index].count++
  }
  return { bins, overflow: useOverflow ? { low: upper, count: overflowCount } : null, width }
}

export type ExactMode = { kind: 'none' } | { kind: 'single'; value: number; count: number } | { kind: 'multi'; values: number[]; count: number }

export interface CentralTendency {
  n: number
  mean: number | null
  median: number | null
  geometricMean: number | null
  harmonicMean: number | null
  exactMode: ExactMode
  modalClass: HistogramBin | null
  groupedMode: number | null
}

export function centralTendency(values: number[]): CentralTendency {
  const ordered = sorted(values)
  const n = ordered.length
  const base = describe(ordered)
  const positive = ordered.every(v => v > 0)
  const geometricMean = n && positive ? Math.exp(ordered.reduce((sum, v) => sum + Math.log(v) / n, 0)) : null
  const reciprocalSum = n && positive ? ordered.reduce((sum, v) => sum + 1 / v, 0) : 0
  const harmonicMean = n && positive && reciprocalSum > 0 ? n / reciprocalSum : null
  const frequencies = new Map<number, number>()
  for (const value of ordered) frequencies.set(value, (frequencies.get(value) ?? 0) + 1)
  const top = Math.max(0, ...frequencies.values())
  const winners = [...frequencies.entries()].filter(([, count]) => count === top).map(([value]) => value)
  const exactMode: ExactMode = top < 2 ? { kind: 'none' }
    : winners.length === 1 ? { kind: 'single', value: winners[0], count: top } : { kind: 'multi', values: winners, count: top }
  const { bins } = histogram(ordered)
  let modalClass: HistogramBin | null = null
  let groupedMode: number | null = null
  if (bins.length) {
    const index = bins.reduce((best, bin, i) => bin.count > bins[best].count ? i : best, 0)
    modalClass = bins[index]
    const d1 = bins[index].count - (bins[index - 1]?.count ?? 0)
    const d2 = bins[index].count - (bins[index + 1]?.count ?? 0)
    const width = modalClass.high - modalClass.low
    groupedMode = d1 + d2 > 0 ? modalClass.low + (d1 / (d1 + d2)) * width : modalClass.low + width / 2
  }
  return { n, mean: base.mean, median: base.median, geometricMean, harmonicMean, exactMode, modalClass, groupedMode }
}

export interface BoxStats {
  n: number
  min: number | null
  max: number | null
  q1: number | null
  median: number | null
  q3: number | null
  iqr: number | null
  mean: number | null
  whiskerLow: number | null
  whiskerHigh: number | null
  fenceLow: number | null
  fenceHigh: number | null
}

export function boxSummary(values: number[]): BoxStats {
  const ordered = sorted(values)
  const base = describe(ordered)
  if (ordered.length < 4 || base.q1 === null || base.q3 === null || base.iqr === null || base.iqr <= 0) {
    return { ...base, whiskerLow: base.min, whiskerHigh: base.max, fenceLow: base.min, fenceHigh: base.max }
  }
  const fenceLow = base.q1 - rules.outlierMultiplier * base.iqr
  const fenceHigh = base.q3 + rules.outlierMultiplier * base.iqr
  const inside = ordered.filter(v => v >= fenceLow && v <= fenceHigh)
  return {
    ...base,
    whiskerLow: inside[0] ?? base.min,
    whiskerHigh: inside.at(-1) ?? base.max,
    fenceLow,
    fenceHigh,
  }
}
