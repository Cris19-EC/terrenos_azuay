export type Zone = 'Rural' | 'Urbano' | 'Sin dato'
export type Declaration = 'Sí' | 'No' | 'Sin dato'
export type Topography = 'Plano' | 'Irregular' | 'Sin dato'
export type SheetRow = unknown[]
export type RawRow = Record<string, unknown>

export interface Land {
  key: string
  row: number
  id: string
  parish: string
  zone: Zone
  price: number
  area: number
  unitPrice: number
  reportedUnitPrice: number | null
  services: Declaration
  sewer: Declaration
  topography: Topography
  url: string | null
}

export interface AuditGroup {
  label: string
  rows: number[]
  ids: string[]
}

export interface Dataset {
  label: string
  sheet: string
  fingerprint: string
  rawRows: RawRow[]
  records: Land[]
  audit: {
    rejected: { row: number; message: string }[]
    repeatedIds: AuditGroup[]
    repeatedLinks: AuditGroup[]
    mismatchedUnitPrices: string[]
    missingUnitPrices: string[]
    invalidLinks: string[]
    unknownCategories: string[]
  }
}

export type RangeKey = 'price' | 'area' | 'unitPrice'
export type NumericRange = [string, string]
export interface Filters {
  parishes: string[]
  zones: Zone[]
  price: NumericRange
  area: NumericRange
  unitPrice: NumericRange
  services: Declaration | ''
  sewer: Declaration | ''
  topography: Topography | ''
}

export interface Preferences {
  maxPrice: string
  minArea: string
  parishes: string[]
  services: boolean
  sewer: boolean
  flat: boolean
}
