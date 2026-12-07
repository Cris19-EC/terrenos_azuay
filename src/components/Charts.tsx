import { scaleLinear } from 'd3-scale'
import { ChartNoAxesCombined, CircleHelp, Diamond, Layers3 } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { copy, parishStyle, rules } from '../config'
import { compact, integer, meters, number, percent, statistic, unit, usd } from '../analysis/format'
import { correlate, pearsonDescription } from '../analysis/regression'
import { proportions, quantile, sorted, type OutlierReport, type ParishSummary } from '../analysis/statistics'
import type { Land } from '../types'
import { ChartConclusion, DataTable, Details, Dot, Empty, SectionTitle } from './common'

function ChartCard({ title, help, children, className }: { title: string; help: string; children: ReactNode; className?: string }) {
  return <figure className={'card chart-card ' + (className ?? '')}>
    <figcaption><h3>{title}</h3><p>{help}</p></figcaption>
    {children}
  </figure>
}

function BoxChart({ groups, outliers, selected, toggleParish }: {
  groups: ParishSummary[]; outliers: Set<string>; selected: string[]; toggleParish: (name: string) => void
}) {
  const [hover, setHover] = useState<string | null>(null)
  const width = 610
  const left = 118
  const right = width - 26
  const base = 28 + groups.length * 32
  const max = Math.max(1, ...groups.map(group => group.unit.max ?? 0))
  const scale = scaleLinear([0, max], [left, right]).nice(6)
  const active = groups.find(group => group.name === hover)
  const comparable = groups.flatMap(group => group.count >= rules.minimumGroup && group.unit.median !== null
    ? [{ ...group, median: group.unit.median }] : []).sort((a, b) => a.median - b.median)
  const lowest = comparable[0]
  const highest = comparable.at(-1)
  const cells = [
    { label: 'Parroquia', render: (row: ParishSummary) => row.name },
    { label: 'n', render: (row: ParishSummary) => integer(row.count) },
    { label: 'Mínimo', render: (row: ParishSummary) => number(row.unit.min) },
    { label: 'Q1', render: (row: ParishSummary) => number(row.unit.q1) },
    { label: 'Mediana', render: (row: ParishSummary) => number(row.unit.median) },
    { label: 'Q3', render: (row: ParishSummary) => number(row.unit.q3) },
    { label: 'RIC', render: (row: ParishSummary) => number(row.unit.iqr) },
    { label: 'Máximo', render: (row: ParishSummary) => number(row.unit.max) },
    { label: 'Media', render: (row: ParishSummary) => number(row.unit.mean) },
    { label: 'Para revisar', render: (row: ParishSummary) => row.lands.filter(land => outliers.has(land.key)).length },
  ]
  return <ChartCard title="¿Cómo varía el precio por m²?" help="Caja por parroquia · USD/m². Haz clic en una fila para seleccionar la parroquia.">
    <div className="chart-scroll">
      <svg className="data-chart box-chart" viewBox={'0 0 ' + width + ' ' + (base + 44)} aria-label="Diagrama de cajas de precio por metro cuadrado">
        {scale.ticks(5).map(value => <g key={value}>
          <line className="chart-gridline" x1={scale(value)} x2={scale(value)} y1={14} y2={base} />
          <text x={scale(value)} y={base + 17} className="axis-label" textAnchor="middle">{compact(value)}</text>
        </g>)}
        {groups.map((group, index) => {
          const y = 27 + index * 32
          const { min, max: upper, q1, q3, median } = group.unit
          const color = parishStyle(group.name).color
          const flags = group.lands.filter(row => outliers.has(row.key))
          const label = group.name + ', ' + group.count + ' registros, mediana ' + unit(median)
          return <g key={group.name} data-testid={'box-' + group.name}
            className="chart-interactive" tabIndex={0} role="button" aria-label={label} aria-pressed={selected.includes(group.name)}
            onPointerEnter={() => setHover(group.name)} onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(group.name)} onBlur={() => setHover(null)}
            onClick={() => toggleParish(group.name)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleParish(group.name) }
            }}>
            <rect className="chart-hit" x={0} y={y - 15} width={width} height={30} rx={5} />
            <circle cx={9} cy={y} r={4} fill={color} />
            <text x={20} y={y + 4} className="chart-parish">{group.name.length > 17 ? group.name.slice(0, 16) + '…' : group.name}</text>
            {min !== null && upper !== null && q1 !== null && q3 !== null && median !== null ? <>
              <line x1={scale(min)} x2={scale(upper)} y1={y} y2={y} stroke={color} strokeWidth={1.5} />
              {[min, upper].map((value, i) => <line key={i} x1={scale(value)} x2={scale(value)} y1={y - 5} y2={y + 5} stroke={color} />)}
              <rect x={scale(q1)} y={y - 8} width={Math.max(2, scale(q3) - scale(q1))} height={16} rx={2}
                fill={color} fillOpacity={0.24} stroke={color} strokeWidth={1.4} />
              <line x1={scale(median)} x2={scale(median)} y1={y - 8} y2={y + 8} stroke={color} strokeWidth={2.5} />
              {flags.map((row, i) => <rect key={row.key} x={scale(row.unitPrice) - 2.7} y={y - 2.7 + (i % 3 - 1) * 3}
                width={5.4} height={5.4} fill={color} stroke="white" strokeWidth={0.8}
                transform={'rotate(45 ' + scale(row.unitPrice) + ' ' + (y + (i % 3 - 1) * 3) + ')'} />)}
            </> : <text x={left + 4} y={y + 4} className="axis-label">Sin resultados</text>}
          </g>
        })}
        <text x={(left + right) / 2} y={base + 35} className="axis-title" textAnchor="middle">Precio por m² (USD/m²)</text>
      </svg>
    </div>
    <div className="chart-readout">{active ? <>
      <strong>{active.name}</strong> · n = {active.count} · Q1 {number(active.unit.q1)} · Mediana {number(active.unit.median)} · Q3 {number(active.unit.q3)} USD/m²
    </> : <><Diamond size={13} aria-hidden="true" /> Rombo: valor atípico marcado para revisión.</>}</div>
    <p className="chart-help"><CircleHelp size={15} aria-hidden="true" /> La caja contiene el 50 % central. La raya interior es la mediana y los extremos de la línea son el mínimo y el máximo.</p>
    <ChartConclusion>{lowest && highest && comparable.length > 1
      ? lowest.median === highest.median
        ? `Las ${comparable.length} parroquias con al menos ${rules.minimumGroup} registros comparten una mediana de ${unit(lowest.median)}.`
        : `Entre las parroquias con al menos ${rules.minimumGroup} registros, las medianas van de ${unit(lowest.median)} en ${lowest.name} (${lowest.count}) a ${unit(highest.median)} en ${highest.name} (${highest.count}).`
      : lowest ? `${lowest.name} tiene una mediana de ${unit(lowest.median)} con ${lowest.count} registros. Para comparar parroquias se requieren al menos ${rules.minimumGroup} registros en cada una.`
        : `Las parroquias visibles tienen menos de ${rules.minimumGroup} registros cada una. Amplía los filtros para comparar sus medianas.`}</ChartConclusion>
    <Details title="Ver tabla de cuartiles y dispersión">
      <DataTable rows={groups} keyOfRow={row => row.name} columns={cells} label="Estadísticos de precio por m²" />
      <p className="table-note">Valores en USD/m². RIC = Q3 − Q1. Los cuartiles se interpolan entre registros ordenados.</p>
    </Details>
  </ChartCard>
}

function Scatter({ rows, parishes, selected, toggleParish }: {
  rows: Land[]; parishes: string[]; selected: string[]; toggleParish: (name: string) => void
}) {
  const [central, setCentral] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  const width = 620
  const height = 330
  const left = 65
  const right = width - 26
  const top = 15
  const bottom = height - 53
  const areaValues = sorted(rows.map(row => row.area))
  const priceValues = sorted(rows.map(row => row.price))
  const areaLimit = Math.max(1, (central ? quantile(areaValues, 0.9) : areaValues.at(-1)) ?? 0)
  const priceLimit = Math.max(1, (central ? quantile(priceValues, 0.9) : priceValues.at(-1)) ?? 0)
  const x = scaleLinear([0, areaLimit], [left, right]).nice(5)
  const y = scaleLinear([0, priceLimit], [bottom, top]).nice(5)
  const visible = rows.filter(row => row.area <= (x.domain()[1] ?? areaLimit) && row.price <= (y.domain()[1] ?? priceLimit))
  const current = visible.find(row => row.key === hover)
  const association = correlate(visible, 'area', 'price')

  return <ChartCard title="¿A mayor superficie, mayor precio?" help="Cada círculo es un registro. Pasa el cursor para ver el ID y los valores.">
    <div className="scatter-toolbar"><button className="button ghost small" type="button" aria-pressed={central} onClick={() => setCentral(value => !value)}>
      {central ? 'Ver todos los puntos' : 'Acercar a valores frecuentes'}
    </button><span>{visible.length} de {rows.length} visibles</span></div>
    <div className="chart-scroll">
      <svg className="data-chart" viewBox={'0 0 ' + width + ' ' + height} aria-label={'Superficie frente a precio, ' + visible.length + ' puntos visibles'}>
        {x.ticks(5).map(value => <g key={value}>
          <line className="chart-gridline" x1={x(value)} x2={x(value)} y1={top} y2={bottom} />
          <text className="axis-label" x={x(value)} y={bottom + 19} textAnchor="middle">{compact(value)}</text>
        </g>)}
        {y.ticks(5).map(value => <g key={value}>
          <line className="chart-gridline" x1={left} x2={right} y1={y(value)} y2={y(value)} />
          <text className="axis-label" x={left - 9} y={y(value) + 4} textAnchor="end">{compact(value)}</text>
        </g>)}
        <text className="axis-title" x={(left + right) / 2} y={height - 11} textAnchor="middle">Superficie (m²)</text>
        <text className="axis-title" transform={'translate(15 ' + (top + bottom) / 2 + ') rotate(-90)'} textAnchor="middle">Precio (USD)</text>
        {visible.map(row => <circle key={row.key} cx={x(row.area)} cy={y(row.price)}
          r={current?.key === row.key ? 6.5 : 3.7} fill={parishStyle(row.parish).color}
          className="scatter-point" onPointerEnter={() => setHover(row.key)} onPointerLeave={() => setHover(null)}>
          <title>{'ID ' + row.id + ' · ' + row.parish + ' · ' + meters(row.area) + ' · ' + usd(row.price)}</title>
        </circle>)}
      </svg>
    </div>
    <div className="chart-readout">{current ? <><strong>ID {current.id} · {current.parish}</strong> · {meters(current.area)} · {usd(current.price)}</>
      : <><ChartNoAxesCombined size={15} aria-hidden="true" /> Ejes lineales en USD y m². {central && 'El acercamiento usa el percentil 90 de ambos ejes como referencia.'}</>}</div>
    <div className="chart-legend" role="group" aria-label="Seleccionar parroquias desde la dispersión">
      {parishes.map(name => <button type="button" key={name} aria-pressed={selected.includes(name)} onClick={() => toggleParish(name)}>
        <Dot parish={name} /> {name}
      </button>)}
    </div>
    <ChartConclusion>{association.ok
      ? `${pearsonDescription(association.r)} entre superficie y precio (r = ${statistic(association.r)}, ${integer(association.n)} puntos visibles).`
      : association.message}</ChartConclusion>
    <Details title="Ver tabla de puntos">
      <DataTable rows={rows} paginate keyOfRow={row => row.key} label="Valores del gráfico de dispersión" columns={[
        { label: 'ID', render: row => row.id }, { label: 'Parroquia', render: row => row.parish },
        { label: 'Superficie (m²)', render: row => number(row.area) }, { label: 'Precio (USD)', render: row => number(row.price) },
      ]} />
    </Details>
  </ChartCard>
}

function Distribution({ rows }: { rows: Land[] }) {
  const [budget, setBudget] = useState<string>(String(rules.defaultHistogramBudget))
  const count = budget === '' ? null : rows.filter(row => row.price <= Number(budget)).length
  const bins = [...rules.histogramLimits, Infinity].map((high, index) => {
    const low = index === 0 ? 0 : rules.histogramLimits[index - 1]
    const label = !Number.isFinite(high) ? '> ' + compact(low) : index === 0 ? '≤ ' + compact(high) : compact(low) + '–' + compact(high)
    return { label, count: rows.filter(row => row.price > low && row.price <= high).length }
  })
  const maximum = Math.max(1, ...bins.map(bin => bin.count))
  const busiest = bins.filter(bin => bin.count === maximum)
  return <ChartCard title="¿Cuántos entran en mi presupuesto?" help="Registros por rango de precio total (USD). Cada rango incluye su límite superior.">
    <div className="budget-check"><label>Mi tope (USD)
      <input type="number" step="any" min="0" inputMode="decimal" value={budget} onChange={event => setBudget(event.target.value)} />
    </label>
      <div role="status">{count === null ? 'Ingresa un monto para calcular.' : <><strong>{count} de {rows.length}</strong> registros dentro de {usd(Number(budget))}</>}</div>
    </div>
    <div className="chart-scroll" role="img" aria-label={bins.map(bin => bin.label + ' USD: ' + bin.count + ' registros').join('; ')}>
      <div className="histogram">
        {bins.map(bin => <div className="hist-bin" key={bin.label} title={bin.label + ' USD · ' + bin.count + ' registros'}>
          <div className="hist-height"><div className="hist-bar" style={{ '--bar-height': (100 * bin.count / maximum) + '%' } as CSSProperties}><span>{bin.count}</span></div></div>
          <small>{bin.label}</small>
        </div>)}
      </div>
    </div>
    <ChartConclusion>{busiest.length === 1
      ? `El tramo de ${busiest[0].label} USD reúne más registros, ${integer(maximum)} de ${integer(rows.length)}.`
      : `${busiest.length} tramos comparten la mayor frecuencia, con ${integer(maximum)} registros cada uno.`}</ChartConclusion>
    <Details title="Ver tabla de rangos">
      <DataTable rows={bins} label="Rangos de precio y cantidad de registros" keyOfRow={row => row.label} columns={[
        { label: 'Rango (USD)', render: row => row.label }, { label: 'Registros', render: row => row.count },
      ]} />
    </Details>
  </ChartCard>
}

function ServicesChart({ rows }: { rows: Land[] }) {
  const values = proportions(rows)
  const maximum = Math.max(...values.map(row => row.count))
  const mostCommon = values.filter(row => row.count === maximum)
  return <ChartCard title="¿Qué características son más comunes?" help="Declaraciones registradas en las publicaciones filtradas.">
    <div className="service-bars">{values.map((row, index) => <div className="service-row" key={row.label}>
      <div><strong>{row.label}</strong><span>{percent(row.ratio)} · {row.count}/{row.total}</span></div>
      <div className={'service-track service-' + index} role="img" aria-label={row.label + ': ' + row.count + ' de ' + row.total}>
        <span style={{ width: 100 * (row.ratio ?? 0) + '%' }} />
      </div>
      {row.unknown > 0 && <small>{row.unknown} sin dato.</small>}
    </div>)}</div>
    <p className="chart-help"><Layers3 size={15} aria-hidden="true" /> El denominador incluye todos los registros filtrados. Confirma la disponibilidad de cada servicio con el vendedor.</p>
    <ChartConclusion>{maximum === 0 ? `Ninguna de las tres características figura como afirmativa en los ${integer(rows.length)} registros filtrados.`
      : mostCommon.length > 1 ? `${mostCommon.map(row => row.label).join(', ')} comparten la frecuencia más alta (${integer(maximum)} de ${integer(rows.length)}).`
        : `La declaración más frecuente es «${mostCommon[0].label}», con ${integer(maximum)} de ${integer(rows.length)} registros (${percent(mostCommon[0].ratio)}).`}</ChartConclusion>
    <Details title="Ver tabla de características">
      <DataTable rows={values} label="Recuentos de características" keyOfRow={row => row.label} columns={[
        { label: 'Característica', render: row => row.label }, { label: 'Confirmados en la base', render: row => row.count },
        { label: 'Total', render: row => row.total }, { label: '%', render: row => percent(row.ratio) },
        { label: 'Sin dato', render: row => row.unknown },
      ]} />
    </Details>
  </ChartCard>
}

export function Charts({ rows, groups, outliers, parishes, selected, toggleParish }: {
  rows: Land[]; groups: ParishSummary[]; outliers: OutlierReport; parishes: string[]
  selected: string[]; toggleParish: (name: string) => void
}) {
  const visibleFlags = rows.filter(row => outliers.flagged.has(row.key))
  const gap = groups.flatMap(group => {
    const { mean, median } = group.unit
    return mean !== null && median !== null && median > 0 && group.count >= rules.minimumGroup
      && Math.abs(mean - median) / median >= rules.meanDifference ? [{ name: group.name, mean, median, n: group.count }] : []
  })

  return <section id="entender-precios" aria-labelledby="stats-title" className="dashboard-section">
    <SectionTitle id="stats-title" eyebrow="Estadística descriptiva" title={copy.statsTitle}
      description="Usa las gráficas para ver el rango de precios, comparar superficies y detectar casos que conviene revisar." />
    {!rows.length ? <div className="card"><Empty /></div> : <>
      <div className="charts-grid">
        <BoxChart groups={groups} outliers={outliers.flagged} selected={selected} toggleParish={toggleParish} />
        <Scatter rows={rows} parishes={parishes} selected={selected} toggleParish={toggleParish} />
        <Distribution rows={rows} />
        <ServicesChart rows={rows} />
      </div>
      <div className="card statistical-notes">
        <Details title={visibleFlags.length + ' valores atípicos en los resultados · Ver criterio e ID'}>
          <p>Se marca un precio por m² por debajo de Q1 − {rules.outlierMultiplier} × RIC o por encima de Q3 + {rules.outlierMultiplier} × RIC.
            Los límites se calculan en la base completa para cada combinación de parroquia y zona del registro con al menos {rules.minimumGroup} registros y RIC positivo.
            Son señales para revisar el anuncio. Se conservan para el análisis.</p>
          {outliers.insufficient.length > 0 && <p>Grupos con datos insuficientes o zona sin declarar: {outliers.insufficient.map(row => row.parish + ' / ' + row.zone + ' (n = ' + row.n + ')').join(', ')}.</p>}
          {outliers.zeroSpread.length > 0 && <p>Grupos con RIC igual a cero, sin marcado: {outliers.zeroSpread.map(row => row.parish + ' / ' + row.zone).join(', ')}.</p>}
          <DataTable rows={visibleFlags} paginate keyOfRow={row => row.key} label="Registros con precio por metro cuadrado atípico" columns={[
            { label: 'ID', render: row => row.id }, { label: 'Parroquia', render: row => row.parish },
            { label: 'Zona', render: row => row.zone }, { label: 'USD/m²', render: row => number(row.unitPrice) },
          ]} />
        </Details>
        {gap.length > 0 && <Details title="Dónde se separan la media y la mediana">
          <p>Una diferencia de al menos {percent(rules.meanDifference)} sugiere revisar la dispersión y los extremos antes de usar la media.</p>
          <ul>{gap.map(group => <li key={group.name}>{group.name} (n = {group.n}): media {unit(group.mean)}, mediana {unit(group.median)}.</li>)}</ul>
        </Details>}
      </div>
    </>}
  </section>
}
