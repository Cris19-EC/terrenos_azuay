import { criteria, rules, type Criterion, type Weights } from '../config'
import type { Land } from '../types'
import { nameOrder } from './format'
import { quantile, sorted } from './statistics'

export interface RankedLand {
  land: Land
  score: number | null
  points: Record<Criterion, number>
  position: number | null
}

export function normalizedWeights(weights: Weights): Weights {
  const total = criteria.reduce((sum, key) => sum + weights[key], 0)
  return Object.fromEntries(criteria.map(key => [key, total > 0 ? weights[key] / total : 0])) as Weights
}

const numericScore = (value: number, low: number, high: number, higherIsBetter: boolean) => {
  const clipped = low === high ? 0.5 : Math.max(0, Math.min(1, (value - low) / (high - low)))
  return higherIsBetter ? clipped : 1 - clipped
}

export function rankLands(candidates: Land[], weights: Weights): RankedLand[] {
  const fractions = normalizedWeights(weights)
  const hasWeight = criteria.some(key => fractions[key] > 0)
  const bounds = (accessor: (row: Land) => number) => {
    const ordered = sorted(candidates.map(accessor))
    return [quantile(ordered, rules.winsorLow) ?? 0, quantile(ordered, rules.winsorHigh) ?? 0] as const
  }
  const price = bounds(row => row.price)
  const unitPrice = bounds(row => row.unitPrice)
  const area = bounds(row => row.area)
  const ranking = candidates.map(land => {
    const values: Weights = {
      price: numericScore(land.price, ...price, false),
      unitPrice: numericScore(land.unitPrice, ...unitPrice, false),
      area: numericScore(land.area, ...area, true),
      services: land.services === 'Sí' ? 1 : 0,
      sewer: land.sewer === 'Sí' ? 1 : 0,
      flat: land.topography === 'Plano' ? 1 : 0,
    }
    const points = Object.fromEntries(criteria.map(key => [key, 100 * fractions[key] * values[key]])) as Weights
    const sum = criteria.reduce((total, key) => total + points[key], 0)
    return { land, points, score: hasWeight ? Number(Math.max(0, Math.min(100, sum)).toFixed(2)) : null }
  })
  ranking.sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || cheapestFirst(a.land, b.land))
  return ranking.map((row, index) => ({ ...row, position: hasWeight && ranking.length > 1 ? index + 1 : null }))
}

export function cheapestFirst(a: Land, b: Land) {
  return a.price - b.price || a.unitPrice - b.unitPrice || b.area - a.area || nameOrder.compare(a.id, b.id) || a.row - b.row
}

export function bestUnitFirst(a: Land, b: Land) {
  return a.unitPrice - b.unitPrice || cheapestFirst(a, b)
}

export function efficientLands(candidates: Land[]) {
  // With a strictly lower price required, process equal prices as one group.
  const result: Land[] = []
  const byZone = new Map<Land['zone'], Land[]>()
  for (const land of [...candidates].sort(cheapestFirst)) {
    const zone = byZone.get(land.zone) ?? []
    zone.push(land)
    byZone.set(land.zone, zone)
  }
  for (const group of byZone.values()) {
    let cheaperMaxArea = -1
    let samePriceMaxArea = -1
    let previousPrice = -1
    for (const land of group) {
      if (land.price !== previousPrice) {
        cheaperMaxArea = Math.max(cheaperMaxArea, samePriceMaxArea)
        samePriceMaxArea = -1
        previousPrice = land.price
      }
      if (cheaperMaxArea <= land.area) result.push(land)
      samePriceMaxArea = Math.max(samePriceMaxArea, land.area)
    }
  }
  return result.sort(cheapestFirst)
}

export interface ComparableMetrics {
  key: string
  price: number
  area: number
  unitPrice: number
  servicesRate: number
  sewerRate: number
  flatRate: number
}

export interface WeightedScore {
  key: string
  score: number | null
  points: Record<Criterion, number>
  topCriterion: Criterion | null
}

export function scoreComparison(items: ComparableMetrics[], weights: Weights): Map<string, WeightedScore> {
  const fractions = normalizedWeights(weights)
  const hasWeight = criteria.some(key => fractions[key] > 0)
  const minMax = (pick: (item: ComparableMetrics) => number) => {
    const vals = items.map(pick)
    return [Math.min(...vals), Math.max(...vals)] as const
  }
  const priceBounds = items.length ? minMax(i => i.price) : ([0, 0] as const)
  const unitBounds = items.length ? minMax(i => i.unitPrice) : ([0, 0] as const)
  const areaBounds = items.length ? minMax(i => i.area) : ([0, 0] as const)

  const result = new Map<string, WeightedScore>()
  for (const item of items) {
    const values: Weights = {
      price: numericScore(item.price, ...priceBounds, false),
      unitPrice: numericScore(item.unitPrice, ...unitBounds, false),
      area: numericScore(item.area, ...areaBounds, true),
      services: item.servicesRate,
      sewer: item.sewerRate,
      flat: item.flatRate,
    }
    const points = Object.fromEntries(criteria.map(key => [key, 100 * fractions[key] * values[key]])) as Weights
    const sum = criteria.reduce((total, key) => total + points[key], 0)
    const topCriterion = hasWeight
      ? [...criteria].sort((a, b) => points[b] - points[a] || fractions[b] - fractions[a])[0]
      : null
    result.set(item.key, {
      key: item.key,
      score: hasWeight ? Number(Math.max(0, Math.min(100, sum)).toFixed(1)) : null,
      points,
      topCriterion,
    })
  }
  return result
}
