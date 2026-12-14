import { Download } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { copy, rules, type Weights } from '../config'
import { integer, nameOrder, number, percent } from '../analysis/format'
import { scoreComparison } from '../analysis/recommend'
import type { ParishSummary } from '../analysis/statistics'
import { exportParishes } from '../data/csv'
import { Dot, SectionTitle, SortMark } from './common'

type Column = {
  label: string
  value: (group: ParishSummary) => number | string | null
  render: (group: ParishSummary) => ReactNode
  isBest?: (group: ParishSummary) => boolean
}

export function ParishComparison({ groups, selected, onToggle, weights }: {
  groups: ParishSummary[]; selected: string[]; onToggle: (parish: string) => void; weights: Weights
}) {
  const [sort, setSort] = useState({ index: 1, direction: 'desc' as 'asc' | 'desc' })
  const valid = groups.filter(row => row.count > 0)
  const comparable = valid.filter(row => row.count >= rules.minimumGroup)
  const pool = comparable.length >= 2 ? comparable : valid

  const weighted = scoreComparison(
    valid.filter(g => g.price.median !== null && g.area.median !== null && g.unit.median !== null).map(g => ({
      key: g.name,
      price: g.price.median!,
      area: g.area.median!,
      unitPrice: g.unit.median!,
      servicesRate: g.services[0].ratio ?? 0,
      sewerRate: g.services[1].ratio ?? 0,
      flatRate: g.services[2].ratio ?? 0,
    })),
    weights,
  )

  const minPrice = pool.length >= 2 ? Math.min(...pool.map(g => g.price.median ?? Infinity)) : null
  const maxArea = pool.length >= 2 ? Math.max(...pool.map(g => g.area.median ?? -Infinity)) : null
  const minUnit = pool.length >= 2 ? Math.min(...pool.map(g => g.unit.median ?? Infinity)) : null
  const maxScore = pool.length >= 2 ? Math.max(...pool.map(g => weighted.get(g.name)?.score ?? -Infinity)) : null
  const tiedPrice = minPrice !== null && pool.every(g => g.price.median === minPrice)
  const tiedArea = maxArea !== null && pool.every(g => g.area.median === maxArea)
  const tiedUnit = minUnit !== null && pool.every(g => g.unit.median === minUnit)
  const tiedScore = maxScore !== null && pool.every(g => weighted.get(g.name)?.score === maxScore)
  const inPool = (row: ParishSummary) => pool.some(g => g.name === row.name)

  const columns: Column[] = [
    { label: 'Parroquia', value: row => row.name, render: row => <><Dot parish={row.name} />{row.name}</> },
    {
      label: 'Registros', value: row => row.count,
      render: row => <>
        {integer(row.count)}
        {row.count > 0 && row.count < rules.minimumGroup && <span className="sample-pill" title="Menos de 8 registros: muestra pequeña">muestra pequeña</span>}
      </>,
    },
    {
      label: 'Precio mediano (USD)', value: row => row.price.median,
      render: row => number(row.price.median),
      isBest: row => inPool(row) && !tiedPrice && minPrice !== null && row.price.median === minPrice,
    },
    {
      label: 'Superficie mediana (m²)', value: row => row.area.median,
      render: row => number(row.area.median),
      isBest: row => inPool(row) && !tiedArea && maxArea !== null && row.area.median === maxArea,
    },
    {
      label: 'Mediana (USD/m²)', value: row => row.unit.median,
      render: row => number(row.unit.median),
      isBest: row => inPool(row) && !tiedUnit && minUnit !== null && row.unit.median === minUnit,
    },
    ...['Servicios', 'Alcantarillado', 'Planos'].map((label, index): Column => ({
      label, value: row => row.services[index].ratio,
      render: row => row.count ? <div className="table-meter-cell">
        <span>{percent(row.services[index].ratio)} <small>({row.services[index].count}/{row.count})</small></span>
        <span className="mini-meter" aria-hidden="true"><span style={{ width: ((row.services[index].ratio ?? 0) * 100) + '%' }} /></span>
      </div> : '—',
    })),
    {
      label: 'Puntaje (/100)',
      value: row => weighted.get(row.name)?.score ?? null,
      render: row => {
        const s = weighted.get(row.name)?.score ?? null
        return s !== null ? <div className="table-meter-cell">
          <strong>{number(s)}</strong>
          <span className="mini-meter" aria-hidden="true"><span style={{ width: s + '%' }} /></span>
        </div> : '—'
      },
      isBest: row => inPool(row) && !tiedScore && maxScore !== null && Number.isFinite(maxScore) && weighted.get(row.name)?.score === maxScore,
    },
  ]

  const active = columns[sort.index]
  const ordered = [...groups].sort((a, b) => {
    const x = active.value(a)
    const y = active.value(b)
    if (x === null || y === null) return Number(x === null) - Number(y === null)
    const compared = typeof x === 'number' && typeof y === 'number' ? x - y : nameOrder.compare(String(x), String(y))
    return compared * (sort.direction === 'asc' ? 1 : -1) || nameOrder.compare(a.name, b.name)
  })

  return <section id="parroquias" aria-labelledby="comparison-title" className="dashboard-section">
    <SectionTitle id="comparison-title" eyebrow="Ubicación" title={copy.comparisonTitle}
      description="Compara medianas y servicios confirmados por parroquia. Haz clic en un encabezado para ordenar o en una parroquia para filtrarla."
      action={<button type="button" className="button ghost" onClick={() => exportParishes(ordered)} disabled={!valid.length}>
        <Download size={16} aria-hidden="true" /> Exportar comparación
      </button>} />
    <div className="card comparison-panel">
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
              {columns.map((column, index) => {
                const best = column.isBest?.(row)
                const cls = [index === 0 ? 'nowrap' : 'numeric', best ? 'cell-best' : ''].filter(Boolean).join(' ')
                return <td key={column.label} className={cls}>
                  {index === 0 ? <button type="button" className="parish-link" aria-pressed={selected.includes(row.name)}
                    aria-label={(selected.includes(row.name) ? 'Quitar ' : 'Seleccionar ') + row.name + ' en tabla de parroquias'}
                    onClick={() => onToggle(row.name)}>{column.render(row)}</button> : column.render(row)}
                </td>
              })}
            </tr>)}</tbody>
          </table>
        </div>
        <p className="table-note">Los mejores valores entre parroquias comparables se resaltan en verde. Porcentajes sobre todos los registros de cada parroquia (los campos sin dato no cuentan como confirmados).
          {valid.some(row => row.count < rules.minimumGroup) && ' Las parroquias con menos de ' + rules.minimumGroup + ' registros llevan etiqueta de muestra pequeña.'}</p>
      </>}
    </div>
  </section>
}
