import { ArrowLeftRight, Download } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { copy, rules } from '../config'
import { integer, meters, nameOrder, number, percent, unit, usd } from '../analysis/format'
import type { ParishSummary } from '../analysis/statistics'
import { exportParishes } from '../data/csv'
import { Dot, Empty, SectionTitle, SortMark } from './common'

type Column = {
  label: string
  value: (group: ParishSummary) => number | string | null
  render: (group: ParishSummary) => ReactNode
}

const columns: Column[] = [
  { label: 'Parroquia', value: row => row.name, render: row => <><Dot parish={row.name} />{row.name}</> },
  { label: 'Registros', value: row => row.count, render: row => integer(row.count) },
  { label: 'Precio mediano (USD)', value: row => row.price.median, render: row => number(row.price.median) },
  { label: 'Superficie mediana (m²)', value: row => row.area.median, render: row => number(row.area.median) },
  { label: 'Mediana (USD/m²)', value: row => row.unit.median, render: row => number(row.unit.median) },
  ...['Servicios', 'Alcantarillado', 'Planos'].map((label, index): Column => ({
    label, value: row => row.services[index].ratio,
    render: row => row.count ? <>{percent(row.services[index].ratio)} <small>({row.services[index].count}/{row.count})</small></> : '—',
  })),
]

function observations(groups: ParishSummary[]) {
  const valid = groups.filter(group => group.count > 0)
  if (valid.length < 2) return []
  const byCost = [...valid].sort((a, b) => (a.unit.median ?? 0) - (b.unit.median ?? 0) || nameOrder.compare(a.name, b.name))
  const byArea = [...valid].sort((a, b) => (b.area.median ?? 0) - (a.area.median ?? 0) || nameOrder.compare(a.name, b.name))
  const first = byCost[0]
  const last = byCost[byCost.length - 1]
  const roomiest = byArea[0]
  const smallest = byArea[byArea.length - 1]
  const label = (row: ParishSummary) => row.name + ' (n = ' + row.count + ')'

  return [
    first.unit.median === last.unit.median
      ? 'Las ' + valid.length + ' parroquias con registros coinciden en la mediana de ' + unit(first.unit.median) + '. Consulta el n de cada una en la tabla.'
      : label(first) + ' está en el extremo de menor precio mediano por m² (' + unit(first.unit.median) +
        '), frente a ' + label(last) + ' (' + unit(last.unit.median) + ').',
    roomiest.area.median === smallest.area.median
      ? 'La superficie mediana es igual entre las parroquias con registros (' + meters(roomiest.area.median) + ').'
      : label(roomiest) + ' ofrece la mayor superficie mediana (' + meters(roomiest.area.median) +
        '), frente a ' + label(smallest) + ' (' + meters(smallest.area.median) + ').',
  ]
}

export function ParishComparison({ groups, selected, onToggle }: {
  groups: ParishSummary[]; selected: string[]; onToggle: (parish: string) => void
}) {
  const [sort, setSort] = useState({ index: 1, direction: 'desc' as 'asc' | 'desc' })
  const active = columns[sort.index]
  const ordered = [...groups].sort((a, b) => {
    const x = active.value(a)
    const y = active.value(b)
    if (x === null || y === null) return Number(x === null) - Number(y === null)
    const compared = typeof x === 'number' && typeof y === 'number' ? x - y : nameOrder.compare(String(x), String(y))
    return compared * (sort.direction === 'asc' ? 1 : -1) || nameOrder.compare(a.name, b.name)
  })
  const insights = observations(groups)
  const valid = groups.filter(row => row.count > 0)

  return <section id="parroquias" aria-labelledby="comparison-title" className="dashboard-section">
    <SectionTitle id="comparison-title" eyebrow="Ubicación" title={copy.comparisonTitle}
      description="Revisa cuánto cuesta un terreno típico y qué características aparecen en cada parroquia."
      action={<button type="button" className="button ghost" onClick={() => exportParishes(ordered)} disabled={!valid.length}>
        <Download size={16} aria-hidden="true" /> Exportar comparación
      </button>} />
    <div className="card comparison-panel">
      {insights.length > 0 ? <div className="insight">
        <ArrowLeftRight aria-hidden="true" size={19} /><div>{insights.map(insight => <p key={insight}>{insight}</p>)}</div>
      </div> : valid.length === 1 ? <div className="insight">
        <ArrowLeftRight aria-hidden="true" size={19} /><p>{valid[0].name} tiene {integer(valid[0].count)} registros y un precio mediano de {usd(valid[0].price.median)}. Selecciona otra parroquia con resultados para comparar.</p>
      </div> : <Empty />}
      {groups.length > 0 && <>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Comparación de parroquias">
          <table aria-label="Comparación de parroquias">
            <thead><tr>{columns.map((column, index) => <th key={column.label} scope="col"
              aria-sort={sort.index === index ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
              <button type="button" className="sort-heading" onClick={() => setSort(current => ({
                index, direction: current.index === index && current.direction === 'asc' ? 'desc' : 'asc',
              }))}>{column.label}<SortMark active={sort.index === index} direction={sort.direction} /></button>
            </th>)}</tr></thead>
            <tbody>{ordered.map(row => <tr key={row.name}>
              {columns.map((column, index) => <td key={column.label} className={index === 0 ? 'nowrap' : 'numeric'}>
                {index === 0 ? <button type="button" className="parish-link" aria-pressed={selected.includes(row.name)}
                  aria-label={(selected.includes(row.name) ? 'Quitar ' : 'Seleccionar ') + row.name + ' en tabla de parroquias'}
                  onClick={() => onToggle(row.name)}>{column.render(row)}</button> : column.render(row)}
              </td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <p className="table-note">Porcentajes sobre todos los registros de cada parroquia. Los campos sin dato no cuentan como confirmados.
          {valid.some(row => row.count < rules.minimumGroup) && ' Las parroquias con menos de ' + rules.minimumGroup + ' registros permiten comparaciones menos sólidas.'}</p>
      </>}
    </div>
  </section>
}
