import { ranges } from '../config'
import type { Filters, Land, NumericRange, Preferences } from '../types'

export function toggle<T>(items: T[], value: T) {
  return items.includes(value) ? items.filter(item => item !== value) : [...items, value]
}

export function invalidRange([minimum, maximum]: NumericRange) {
  return minimum !== '' && maximum !== '' && Number(minimum) > Number(maximum)
}

export function applyFilters(records: Land[], filters: Filters) {
  return records.filter(row => {
    if (filters.parishes.length && !filters.parishes.includes(row.parish)) return false
    if (filters.zones.length && !filters.zones.includes(row.zone)) return false
    if (filters.services && row.services !== filters.services) return false
    if (filters.sewer && row.sewer !== filters.sewer) return false
    if (filters.topography && row.topography !== filters.topography) return false
    return ranges.every(({ key }) => {
      const [min, max] = filters[key]
      return (min === '' || row[key] >= Number(min)) && (max === '' || row[key] <= Number(max))
    })
  })
}

export function validCandidates(records: Land[], preferences: Preferences) {
  return records.filter(row =>
    (!preferences.parishes.length || preferences.parishes.includes(row.parish)) &&
    (preferences.maxPrice === '' || row.price <= Number(preferences.maxPrice)) &&
    (preferences.minArea === '' || row.area >= Number(preferences.minArea)) &&
    (!preferences.services || row.services === 'Sí') &&
    (!preferences.sewer || row.sewer === 'Sí') &&
    (!preferences.flat || row.topography === 'Plano'))
}
