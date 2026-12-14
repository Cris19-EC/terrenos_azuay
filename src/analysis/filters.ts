import { ranges } from '../config'
import { number } from './format'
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

export interface FilterContext {
  isFiltered: boolean
  parts: string[]
  label: string
}

export function describeActiveFilters(filters: Filters, onlyFavorites: boolean): FilterContext {
  const parts: string[] = []
  if (onlyFavorites) parts.push('Solo favoritos')
  if (filters.parishes.length === 1) parts.push('Parroquia: ' + filters.parishes[0])
  else if (filters.parishes.length > 1 && filters.parishes.length <= 3) parts.push('Parroquias: ' + filters.parishes.join(', '))
  else if (filters.parishes.length > 3) parts.push(filters.parishes.length + ' parroquias seleccionadas')
  if (filters.zones.length) parts.push('Zona: ' + filters.zones.join(', '))
  for (const { key, label, unit } of ranges) {
    const [min, max] = filters[key]
    if (min !== '' && max !== '') parts.push(`${label}: ${number(Number(min))} a ${number(Number(max))} ${unit}`)
    else if (min !== '') parts.push(`${label} ≥ ${number(Number(min))} ${unit}`)
    else if (max !== '') parts.push(`${label} ≤ ${number(Number(max))} ${unit}`)
  }
  if (filters.services) parts.push('Servicios: ' + filters.services)
  if (filters.sewer) parts.push('Alcantarillado: ' + filters.sewer)
  if (filters.topography) parts.push('Topografía: ' + filters.topography)
  return {
    isFiltered: parts.length > 0,
    parts,
    label: parts.length ? parts.join(' · ') : 'Toda la base (sin filtros)',
  }
}
