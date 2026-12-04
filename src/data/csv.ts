import type { Land } from '../types'
import type { ParishSummary } from '../analysis/statistics'

function escapeCell(value: string | number | null) {
  if (value === null) return ''
  let raw = typeof value === 'number' ? String(value).replace('.', ',') : value
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(raw)) raw = "'" + raw
  return '"' + raw.replace(/"/g, '""') + '"'
}

function downloadCsv(filename: string, lines: (string | number | null)[][]) {
  const blob = new Blob(['\uFEFF', lines.map(row => row.map(escapeCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportLands(rows: Land[], filename = 'terrenos-filtrados.csv') {
  downloadCsv(filename, [
    ['ID', 'Fila Excel', 'Parroquia', 'Zona del registro', 'Superficie (m²)', 'Precio (USD)', 'Precio calculado (USD/m²)', 'Precio reportado (USD/m²)', 'Servicios básicos', 'Alcantarillado', 'Topografía', 'URL'],
    ...rows.map(row => [row.id, row.row, row.parish, row.zone, row.area, row.price, Number(row.unitPrice.toFixed(4)), row.reportedUnitPrice, row.services, row.sewer, row.topography, row.url]),
  ])
}

export function exportParishes(groups: ParishSummary[]) {
  downloadCsv('comparacion-parroquias.csv', [
    ['Parroquia', 'Registros', 'Mediana precio (USD)', 'Mediana superficie (m²)', 'Mediana precio (USD/m²)', 'Servicios sí', 'Servicios %', 'Alcantarillado sí', 'Alcantarillado %', 'Topografía plana', 'Planos %'],
    ...groups.map(group => [
      group.name, group.count, group.price.median, group.area.median, group.unit.median,
      ...group.services.flatMap(service => [service.count, service.ratio === null ? null : Number((service.ratio * 100).toFixed(2))]),
    ]),
  ])
}
