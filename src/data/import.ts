import { headerNames, keyOf, parishStyle, rules } from '../config'
import type { AuditGroup, Dataset, Declaration, Land, RawRow, SheetRow, Topography, Zone } from '../types'

const tracking = new Set(['fbclid', 'gclid', 'msclkid', 'ref', 'tracking', 'utm'])
const plusvaliaTracking = new Set(['n_src', 'n_pg', 'n_pos'])
const headerKey = (value: unknown) => keyOf(String(value ?? '')).replace(/[^a-z0-9]/g, '')
const isBlank = (value: unknown) => value === null || value === undefined || String(value).trim() === ''

export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  let normalized = value.trim().replace(/^(?:USD\s*|\$\s*)/i, '').replace(/\s|\u00a0/g, '')
  if (!/^[+-]?\d+(?:[.,]\d+)*$/.test(normalized)) return null
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.lastIndexOf(',') > normalized.lastIndexOf('.')
      ? normalized.replace(/\./g, '').replace(',', '.')
      : normalized.replace(/,/g, '')
  } else if (normalized.includes(',')) {
    normalized = /^[+-]?\d{1,3}(,\d{3}){2,}$/.test(normalized)
      ? normalized.replace(/,/g, '') : normalized.replace(',', '.')
  } else if (/^[+-]?\d{1,3}(\.\d{3}){2,}$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '')
  }
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function declaration(value: unknown): Declaration {
  const normalized = keyOf(String(value ?? ''))
  if (normalized === 'si') return 'Sí'
  if (normalized === 'no') return 'No'
  return 'Sin dato'
}

function zone(value: unknown): Zone {
  const normalized = keyOf(String(value ?? ''))
  if (normalized === 'urbano' || normalized === 'urbana') return 'Urbano'
  if (normalized === 'rural') return 'Rural'
  return 'Sin dato'
}

function topography(value: unknown): Topography {
  const normalized = keyOf(String(value ?? ''))
  if (normalized === 'plano' || normalized === 'plana') return 'Plano'
  if (normalized === 'irregular') return 'Irregular'
  return 'Sin dato'
}

function safeUrl(value: unknown) {
  try {
    const url = new URL(String(value ?? '').trim())
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.hostname.includes('.')
      ? url.toString() : null
  } catch {
    return null
  }
}

function comparableUrl(value: string) {
  const url = new URL(value)
  const hostname = url.hostname.replace(/^www\./, '')
  for (const key of Array.from(url.searchParams.keys())) {
    const lower = key.toLowerCase()
    if (lower.startsWith('utm_') || tracking.has(lower) || (hostname === 'plusvalia.com' && plusvaliaTracking.has(lower))) {
      url.searchParams.delete(key)
    }
  }
  url.searchParams.sort()
  return hostname + url.pathname.replace(/\/+$/, '') + url.search
}

function duplicates<T extends { row: number; id: string }>(rows: T[], key: (row: T) => string | null): AuditGroup[] {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const label = key(row)
    if (!label) continue
    const matches = groups.get(label) ?? []
    matches.push(row)
    groups.set(label, matches)
  }
  return Array.from(groups.entries()).filter(([, matches]) => matches.length > 1)
    .map(([label, matches]) => ({ label, rows: matches.map(row => row.row), ids: matches.map(row => row.id) }))
}

function fingerprint(records: Land[]) {
  let hash = 2166136261
  for (const row of records) {
    const serialized = JSON.stringify(row)
    for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i), 16777619)
  }
  return records.length + '-' + (hash >>> 0).toString(36)
}

export function buildDataset(rows: SheetRow[], label: string, sheet: string): Dataset {
  if (!Array.isArray(rows[0])) throw new Error('La hoja está vacía.')
  if (rows.length - 1 > rules.maxRows) throw new Error('La hoja supera el máximo de ' + rules.maxRows.toLocaleString('es-EC') + ' filas.')
  const headers = rows[0].map(headerKey)
  const columns = headerNames.map(name => headers.indexOf(headerKey(name)))
  const missing = headerNames.filter((_, index) => columns[index] === -1)
  if (missing.length) throw new Error('Faltan columnas: ' + missing.join(', ') + '. Revisa la primera fila de la hoja.')
  const ambiguous = headerNames.filter(name => headers.filter(header => header === headerKey(name)).length > 1)
  if (ambiguous.length) throw new Error('Hay encabezados repetidos: ' + ambiguous.join(', ') + '.')
  const records: Land[] = []
  const rawRows: RawRow[] = []
  const identity: { row: number; id: string; url: string | null }[] = []
  const rejected: Dataset['audit']['rejected'] = []
  const mismatchedUnitPrices: string[] = []
  const missingUnitPrices: string[] = []
  const invalidLinks: string[] = []
  const unknownCategories: string[] = []
  const canonicalNames = new Map<string, string>()

  rows.slice(1).forEach((cells, index) => {
    if (cells.every(isBlank)) return
    const row = index + 2
    const raw = Object.fromEntries(headerNames.map((name, i) => [name, cells[columns[i]] ?? null]))
    rawRows.push(raw)
    const id = String(raw.ID ?? '').trim()
    const parishText = String(raw.Parroquia ?? '').trim()
    const parishKey = keyOf(parishText)
    const url = safeUrl(raw.URL)
    const price = parseNumber(raw.Valor)
    const area = parseNumber(raw.Metraje)
    identity.push({ row, id, url })
    if (!url && !isBlank(raw.URL)) invalidLinks.push(id || 'Fila ' + row)
    if (!id || !parishKey || price === null || price <= 0 || area === null || area <= 0 || !Number.isFinite(price / area)) {
      rejected.push({ row, message: 'Se necesita ID, parroquia, precio positivo y superficie positiva.' })
      return
    }

    const parish = canonicalNames.get(parishKey) ?? parishStyle(parishText).name
    canonicalNames.set(parishKey, parish)
    const calculated = price / area
    const reported = parseNumber(raw['Valor por m2'])
    const record: Land = {
      key: 'fila-' + row, row, id, parish, price, area, unitPrice: calculated,
      reportedUnitPrice: reported, zone: zone(raw['Rural - Urbano']),
      services: declaration(raw['Servicios Basicos']), sewer: declaration(raw.Alcantarillado),
      topography: topography(raw['Plano - Irregular']), url,
    }
    if (reported === null || reported <= 0) missingUnitPrices.push(id)
    else if (Math.abs(calculated - reported) > Math.max(rules.unitPriceToleranceUSD, rules.unitPriceToleranceRatio * calculated)) {
      mismatchedUnitPrices.push(id)
    }
    if ([record.zone, record.services, record.sewer, record.topography].includes('Sin dato')) unknownCategories.push(id)
    records.push(record)
  })

  if (!records.length) throw new Error('No se encontraron registros analizables. Revisa que ID, parroquia, precio y superficie tengan valores válidos.')
  return {
    label, sheet, records, rawRows, fingerprint: fingerprint(records),
    audit: {
      rejected, mismatchedUnitPrices, missingUnitPrices, invalidLinks, unknownCategories,
      repeatedIds: duplicates(identity, item => item.id ? keyOf(item.id) : null),
      repeatedLinks: duplicates(identity, item => item.url ? comparableUrl(item.url) : null),
    },
  }
}

export async function loadInitial(signal?: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'data/terrenos.json', { signal })
  if (!response.ok) throw new Error('No se pudo abrir la base inicial. Puedes cargar el Excel desde esta página.')
  const payload = await response.json() as { name: string; sheet: string; rows: SheetRow[] }
  return buildDataset(payload.rows, payload.name, payload.sheet)
}

export async function importExcel(file: File) {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Selecciona un archivo de Excel con extensión .xlsx.')
  if (file.size > rules.uploadLimitBytes) throw new Error('El archivo supera el límite de 8 MB.')
  const { default: readExcel, readSheetNames } = await import('read-excel-file')
  let sheets: string[]
  try {
    sheets = await readSheetNames(file)
  } catch {
    throw new Error('El archivo no se pudo leer como Excel. Revisa que no esté dañado o protegido por contraseña.')
  }
  const sheet = sheets.find(name => keyOf(name) === keyOf(rules.sheet))
  if (!sheet) throw new Error('El Excel debe contener una hoja llamada «' + rules.sheet + '».')
  let rows: SheetRow[]
  try {
    rows = await readExcel(file, { sheet })
  } catch {
    throw new Error('No se pudo leer la hoja «' + rules.sheet + '».')
  }
  return buildDataset(rows, file.name, sheet)
}
