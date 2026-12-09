import { ArrowRight, ChartNoAxesCombined, Check, GitCompareArrows, ListFilter, MapPinned, Ruler, SlidersHorizontal, Tag, Wallet } from 'lucide-react'
import { useState } from 'react'
import { nameOrder, integer, meters, percent, unit, usd } from '../analysis/format'
import { bestUnitFirst, cheapestFirst } from '../analysis/recommend'
import { describe, type ParishSummary } from '../analysis/statistics'
import { parishStyle, rules } from '../config'
import type { Land } from '../types'
import type { LandActions } from './Lands'
import { Dot } from './common'

const guide = [
  { icon: ListFilter, title: 'Explorar y filtrar', href: '#explorar', help: 'Elige parroquias, presupuesto y superficie.' },
  { icon: GitCompareArrows, title: 'Comparar opciones', href: '#comparacion', help: 'Revisa terrenos individuales o cifras por parroquia.' },
  { icon: SlidersHorizontal, title: 'Elegir según mis prioridades', href: '#recomendaciones', help: 'Indica qué valoras y revisa las opciones que destacan.' },
  { icon: ChartNoAxesCombined, title: 'Entender los precios', href: '#estadisticas', help: 'Descubre qué relación hay entre metraje y precio.' },
]

export function Overview({ groups, select }: { groups: ParishSummary[]; select: (name: string) => void }) {
  const sorted = groups.filter(group => group.count).sort((a,b) => b.count - a.count || nameOrder.compare(a.name,b.name))
  return <div className="overview-grid">
    <section className="card overview-card">
      <h2>¿Por dónde empiezo?</h2>
      <div className="path-links">{guide.map(({ icon: Icon, title, href, help }) =>
        <a key={href} href={href}><span className="path-icon"><Icon size={20} aria-hidden="true" /></span>
          <span><strong>{title}</strong><small>{help}</small></span><ArrowRight size={17} aria-hidden="true" /></a>)}</div>
    </section>
    <section className="card overview-card">
      <div className="overview-title"><h2>Registros por parroquia</h2><a href="#mapa" className="text-button"><MapPinned size={16} aria-hidden="true" /> Ver mapa</a></div>
      <p>Selecciona una barra para explorar solo esa parroquia con los demás filtros.</p>
      <div className="overview-bars">{sorted.map(group =>
        <a href="#explorar" key={group.name} onClick={() => select(group.name)} aria-label={'Explorar ' + group.name + ', ' + group.count + (group.count === 1 ? ' registro' : ' registros')}>
          <span>{group.name}</span><Bar value={group.count} maximum={sorted[0].count} parish={group.name} /><strong>{integer(group.count)}</strong>
        </a>)}</div>
      {sorted.length > 0 && sorted.length <= 3 && <div className="overview-detail">
        <h3>Precio mediano por m²</h3>
        {sorted.map(group => <p key={group.name}><span>{group.name}</span><strong>{unit(group.unit.median)}</strong></p>)}
        <a href="#parroquias" className="text-button">Comparar parroquias <ArrowRight size={15} aria-hidden="true" /></a>
      </div>}
    </section>
  </div>
}

function Bar({ value, maximum, parish }: { value: number; maximum: number; parish: string }) {
  return <span className="guide-track" aria-hidden="true"><span style={{ width: (maximum ? value / maximum * 100 : 0) + '%', backgroundColor: parishStyle(parish).color }} /></span>
}

function Review({ rows }: { rows: Land[] }) {
  const unknown = rows.filter(row => row.services === 'Sin dato' || row.sewer === 'Sin dato' || row.topography === 'Sin dato').length
  const lacking = rows.filter(row => row.sewer === 'No').length
  return <p className="review-note"><strong>Antes de elegir. </strong>
    {unknown > 0 && (integer(unknown) + ' de ' + integer(rows.length) + ' sin información completa de servicios o topografía. ')}
    {lacking > 0 && (integer(lacking) + ' de ' + integer(rows.length) + ' sin alcantarillado según la base. ')}
    Confirma el acceso, las conexiones, el uso de suelo y el precio vigente con el propietario.</p>
}

function featureNote(row: Land) {
  if (row.services === 'Sin dato') return 'Falta confirmar los servicios básicos.'
  if (row.services === 'No') return 'El anuncio indica que no tiene servicios básicos.'
  if (row.sewer === 'Sin dato') return 'El anuncio no informa sobre el alcantarillado.'
  if (row.sewer === 'No') return 'El anuncio indica que no tiene alcantarillado.'
  if (row.topography === 'Sin dato') return 'Falta confirmar la topografía.'
  return row.topography === 'Irregular' ? 'La topografía figura como irregular.' : 'Declara servicios, alcantarillado y topografía plana.'
}

function QuickCompare({ land, actions }: { land: Land; actions: LandActions }) {
  const chosen = actions.compared.includes(land.key)
  if (!chosen && actions.compared.length === rules.compareLimit) return <a className="text-button" href="#comparacion">Revisar los tres elegidos</a>
  return <button className="text-button" type="button" aria-pressed={chosen} onClick={() => actions.toggleCompare(land.key)}
    aria-label={(chosen ? 'Quitar de la comparación el ' : 'Comparar el ') + 'ID ' + land.id}>
    {chosen ? <Check size={15} aria-hidden="true" /> : <GitCompareArrows size={15} aria-hidden="true" />}
    {chosen ? 'En comparación' : 'Comparar'}
  </button>
}

export function ExploreFindings({ rows, actions }: { rows: Land[]; actions: LandActions }) {
  if (!rows.length) return null
  const cheapest = rows.reduce((a,b) => cheapestFirst(a,b) <= 0 ? a : b)
  const bestUnit = rows.reduce((a,b) => bestUnitFirst(a,b) <= 0 ? a : b)
  const biggest = rows.reduce((a,b) => a.area > b.area || (a.area === b.area && cheapestFirst(a,b) <= 0) ? a : b)
  const options = [
    { label: 'Menor precio total', icon: Wallet, row: cheapest, main: usd(cheapest.price),
      facts: meters(cheapest.area) + ' a ' + unit(cheapest.unitPrice) + '.' },
    { label: 'Menor costo por m²', icon: Tag, row: bestUnit, main: unit(bestUnit.unitPrice),
      facts: usd(bestUnit.price) + ' por ' + meters(bestUnit.area) + '.' },
    { label: 'Mayor superficie', icon: Ruler, row: biggest, main: meters(biggest.area),
      facts: usd(biggest.price) + ' en total, a ' + unit(biggest.unitPrice) + '.' },
  ]
  return <section className="card findings" aria-label="Conclusiones de la exploración" data-testid="explore-findings">
    <div className="overview-title"><h2>¿Qué nos dicen estos resultados?</h2>
      <a className="text-button" href="#recomendaciones">Ajustar mis prioridades <ArrowRight size={15} aria-hidden="true" /></a></div>
    <div className="findings-grid">{options.filter(({row},i) => options.findIndex(x => x.row.key === row.key) === i)
      .map(({ row, icon: Icon, main, facts }) => <article key={row.key} data-id={row.id}>
        <div className="finding-label"><Icon size={16} aria-hidden="true" />{rows.length === 1 ? 'Único resultado' :
          options.filter(x => x.row.key === row.key).map(x => x.label).join(' · ')}</div>
        <strong>{main}</strong><span> ID {row.id} · {row.parish}</span>
        <p>{facts} {featureNote(row)}</p><QuickCompare land={row} actions={actions} />
      </article>)}</div>
    <Review rows={rows} />
  </section>
}

type Measure = 'price' | 'area' | 'unitPrice'
type Item = { key: string; name: string; parish: string; price: number; area: number; unitPrice: number; rows: Land[] }
const measures = {
  price: { label: 'Precio total', format: usd, diff: 'de precio', direction: 'lower' },
  area: { label: 'Superficie', format: meters, diff: 'de superficie', direction: 'higher' },
  unitPrice: { label: 'Costo por m²', format: unit, diff: 'de costo por m²', direction: 'lower' },
} as const
const keys = Object.keys(measures) as Measure[]

function differences(items: Item[], key: Measure) {
  const low = items.reduce((a,b) => a[key] <= b[key] ? a : b)
  const high = items.reduce((a,b) => a[key] >= b[key] ? a : b)
  const fmt = measures[key].format
  if (fmt(high[key]) === fmt(low[key])) return 'Todas las opciones coinciden en ' + fmt(low[key]) + ' a la precisión mostrada.'
  return 'Entre ' + low.name + ' (' + fmt(low[key]) + ') y ' + high.name + ' (' + fmt(high[key]) +
    ') hay ' + fmt(high[key] - low[key]) + ' de diferencia.'
}

function compareFacts(item: Item, baselines: Record<Measure, number>, grouped: boolean) {
  const terms = keys.flatMap(key => {
    const offset = item[key] - baselines[key]
    if (Math.abs(offset) < .005) return []
    const better = measures[key].direction === 'higher' ? offset > 0 : offset < 0
    const size = measures[key].format(Math.abs(offset))
    const label = key === 'price' ? 'en total' : 'de superficie'
    return [{ better, fact: size + (offset > 0 ? ' más ' : ' menos ') + (key === 'unitPrice' ? '' : label) }]
  })
  const positive = terms.find(t => t.better)
  const negative = terms.find(t => !t.better)
  const result = [positive?.fact.trim(), negative?.fact.trim()].filter(Boolean).join(' y ')
  if (!grouped) return (result ? result + '. ' : 'Las tres medidas coinciden con la referencia. ') + featureNote(item.rows[0])
  const services = item.rows.filter(row => row.services === 'Sí').length
  const unknown = item.rows.filter(row => row.services === 'Sin dato').length
  return (result ? result + '. ' : 'Las tres medidas coinciden con la referencia. ') + 'Servicios declarados en ' +
    integer(services) + ' de ' + integer(item.rows.length) + ' (' + percent(services/item.rows.length) + ').' +
    (unknown ? ' Sin dato en ' + integer(unknown) + '.' : '')
}

export function ComparisonFindings({ rows, groups }: { rows?: Land[]; groups?: ParishSummary[] }) {
  const [measure, setMeasure] = useState<Measure>('price')
  const [summary, setSummary] = useState<'median' | 'mean'>('median')
  const grouped = !!groups
  const items: Item[] = groups ? groups.filter(g => g.count > 0).map(g => ({
    key: g.name, name: g.name, parish: g.name, price: g.price[summary]!, area: g.area[summary]!, unitPrice: g.unit[summary]!, rows: g.lands,
  })) : (rows ?? []).map(row => ({
    key: row.key, name: 'ID ' + row.id + ((rows ?? []).some(r => r.id === row.id && r.key !== row.key) ? ' · fila ' + row.row : ''),
    parish: row.parish, price: row.price, area: row.area, unitPrice: row.unitPrice, rows: [row],
  }))
  if (!items.length) return null
  const fmt = measures[measure].format
  const high = Math.max(...items.map(row => row[measure]))
  const baselines = Object.fromEntries(keys.map(key => [key, describe(items.map(row => row[key])).median])) as Record<Measure,number>
  const summaryName = summary === 'median' ? 'medianas' : 'promedios'
  const legend = grouped ? 'Se comparan ' + summaryName + ' por parroquia. ' + (summary === 'median' ?
    'La mediana es el valor central de los anuncios ordenados.' : 'El promedio suma los valores y los divide por el número de registros. La tabla inferior conserva las medianas.') :
    'Cada barra representa los datos de un anuncio individual.'
  return <section className="card findings compare-findings" data-testid={grouped ? 'parish-findings' : 'land-findings'}>
    <div className="overview-title"><h2>¿Qué nos dicen estos resultados?</h2>
      <div className="guide-selects">
        {grouped && <label>Mostrar<select value={summary} onChange={e => setSummary(e.target.value as typeof summary)}>
          <option value="median">Medianas</option><option value="mean">Promedios</option></select></label>}
        <label>Comparar por<select value={measure} onChange={e => setMeasure(e.target.value as Measure)}>
          {keys.map(key => <option key={key} value={key}>{measures[key].label}</option>)}</select></label>
      </div>
    </div>
    <p>{legend}</p>
    <div className="comparison-visual">
      <figure aria-label={measures[measure].label + (grouped ? ' por parroquia' : ' por terreno')}>
        {items.map(row => <div className="metric-bar" key={row.key}>
          <span><Dot parish={row.parish} />{row.name}{grouped && <small> (n = {row.rows.length})</small>}</span>
          <Bar value={row[measure]} maximum={high} parish={row.parish} /><strong>{fmt(row[measure])}</strong>
        </div>)}
      </figure>
      <div className="comparison-reading" aria-live="polite">
        <h3>{measures[measure].label}{grouped ? ' · ' + summaryName : ''}</h3>
        {items.length > 1 ? <>
          <p>{differences(items, measure)}</p>
          <p>{measures[measure === 'area' ? 'price' : 'area'].label}. {differences(items, measure === 'area' ? 'price' : 'area')}</p>
        </> : <p>{items[0].name} registra {fmt(items[0][measure])}. {grouped ? 'Elige otra parroquia con resultados para comparar.' : 'Agrega otro terreno para comparar.'}</p>}
      </div>
    </div>
    {items.length > 1 && <details className="trade-details" open={!grouped || items.length <= 3}>
      <summary>{items.length === 2 ? 'Ventajas y límites frente a la otra opción' : 'Ventajas y límites frente a la mediana de las ' + items.length + ' opciones mostradas'}</summary>
      <div>{items.map((item, index) => <p key={item.key}><strong>{item.name}</strong> · {compareFacts(item, items.length === 2 ? items[1 - index] : baselines, grouped)}</p>)}</div>
    </details>}
    <Review rows={items.flatMap(item => item.rows)} />
  </section>
}

export function LandPicker({ rows, selected, excluded, actions, reset }: {
  rows: Land[]; selected: Land[]; excluded: Land[]; actions: LandActions; reset: () => void
}) {
  const options = rows.filter(row => !actions.compared.includes(row.key)).sort((a,b) => nameOrder.compare(a.id,b.id) || a.row-b.row)
  const full = actions.compared.length >= rules.compareLimit
  return <section className="card land-picker">
    <div><h2>Terrenos individuales</h2><p>Elige hasta tres anuncios. Solo se comparan los que cumplen los filtros.</p></div>
    <label>Añadir un terreno
      <select value="" disabled={full || !options.length} onChange={e => { if (e.target.value) actions.toggleCompare(e.target.value) }}>
        <option value="">{full ? 'Quita uno para cambiar la selección' : 'Selecciona un ID o busca en el listado'}</option>
        {options.map(row => <option key={row.key} value={row.key}>ID {row.id} · {row.parish} · {usd(row.price)} · {meters(row.area)} · fila {row.row}</option>)}
      </select>
    </label>
    <a href="#explorar" className="button ghost">Ir al listado <ArrowRight size={16} aria-hidden="true" /></a>
    {(selected.length > 0 || excluded.length > 0) && <div className="chosen-lands">{[...selected,...excluded].map(row =>
      <button type="button" key={row.key} className="active-chip" onClick={() => actions.toggleCompare(row.key)}
        aria-label={'Quitar de la selección el ID ' + row.id}>ID {row.id} · {row.parish}{excluded.includes(row) ? ' · Fuera de filtros' : ''} ×</button>)}
      {excluded.length > 0 && <button className="text-button" type="button" onClick={reset}>Limpiar filtros para ver la selección completa</button>}</div>}
  </section>
}
