import { AlertCircle, ArrowRight, ChartNoAxesCombined, Check, CheckCircle2, GitCompareArrows, ListFilter, MapPinned, Ruler, SlidersHorizontal, Sparkles, Tag, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import type { FilterContext } from '../analysis/filters'
import { nameOrder, integer, meters, number, percent, unit, usd } from '../analysis/format'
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

function confirmedCount(row: Land) {
  return [row.services === 'Sí', row.sewer === 'Sí', row.topography === 'Plano'].filter(Boolean).length
}

function pickContrasting(rows: Land[]) {
  if (!rows.length) return []
  const picked: { land: Land; tag: string }[] = []
  const cheapest = [...rows].sort(cheapestFirst)[0]
  picked.push({ land: cheapest, tag: 'Menor precio' })
  const bestUnit = [...rows].filter(r => r.key !== cheapest.key).sort(bestUnitFirst)[0]
  if (bestUnit) picked.push({ land: bestUnit, tag: 'Mejor USD/m²' })
  const third = [...rows]
    .filter(r => !picked.some(p => p.land.key === r.key))
    .sort((a, b) => confirmedCount(b) - confirmedCount(a) || b.area - a.area || cheapestFirst(a, b))[0]
  if (third) picked.push({ land: third, tag: confirmedCount(third) >= 2 ? 'Más completo' : 'Mayor superficie' })
  return picked
}

function differences(items: Item[], key: Measure) {
  const low = items.reduce((a, b) => a[key] <= b[key] ? a : b)
  const high = items.reduce((a, b) => a[key] >= b[key] ? a : b)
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
  const positiveTerm = terms.find(t => t.better)
  const negativeTerm = terms.find(t => !t.better)
  if (!grouped) {
    const row = item.rows[0]
    const count = confirmedCount(row)
    return {
      badge: `${count}/3 confirmadas`,
      positive: positiveTerm ? `Destaca por tener ${positiveTerm.fact.trim()} frente a la referencia.` : 'Se ubica en el valor de referencia en sus medidas.',
      caution: (negativeTerm ? `Cuesta o cede ${negativeTerm.fact.trim()}. ` : '') + featureNote(row),
    }
  }
  const services = item.rows.filter(row => row.services === 'Sí').length
  const unknown = item.rows.filter(row => row.services === 'Sin dato').length
  const pct = percent(services / item.rows.length)
  return {
    badge: `${pct} servicios`,
    positive: (positiveTerm ? `Destaca con ${positiveTerm.fact.trim()} frente a la referencia. ` : '') +
      `Servicios declarados en ${integer(services)} de ${integer(item.rows.length)} (${pct}).`,
    caution: (negativeTerm ? `Frente a la referencia: ${negativeTerm.fact.trim()}. ` : 'En equilibrio con la referencia. ') +
      (unknown ? `Hay ${integer(unknown)} sin dato de servicios.` : 'Sin datos faltantes en servicios.'),
  }
}

export function ComparisonFindings({ rows, groups, filterContext }: { rows?: Land[]; groups?: ParishSummary[]; filterContext?: FilterContext }) {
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
  const direction = measures[measure].direction
  const sortedItems = [...items].sort((a, b) => direction === 'lower' ? a[measure] - b[measure] : b[measure] - a[measure])
  const high = Math.max(...items.map(row => row[measure]))
  const bestVal = direction === 'lower' ? Math.min(...items.map(r => r[measure])) : Math.max(...items.map(r => r[measure]))
  const allEqual = items.every(r => r[measure] === bestVal)
  const baselines = Object.fromEntries(keys.map(key => [key, describe(items.map(row => row[key])).median])) as Record<Measure, number>

  const lowPrice = items.reduce((a, b) => a.price <= b.price ? a : b)
  const highPrice = items.reduce((a, b) => a.price >= b.price ? a : b)
  const lowArea = items.reduce((a, b) => a.area <= b.area ? a : b)
  const highArea = items.reduce((a, b) => a.area >= b.area ? a : b)
  const lowUnit = items.reduce((a, b) => a.unitPrice <= b.unitPrice ? a : b)
  const highUnit = items.reduce((a, b) => a.unitPrice >= b.unitPrice ? a : b)

  const summaryName = summary === 'median' ? 'medianas' : 'promedios'
  const legend = grouped
    ? (summary === 'median'
      ? 'La mediana evita que pocos terrenos muy caros o enormes distorsionen la comparación.'
      : 'El promedio incluye todos los valores extremos; la tabla inferior conserva las medianas.')
    : 'Ordenados de mejor a mayor costo/menor espacio según la métrica elegida.'

  return <section className="card findings compare-findings" data-testid={grouped ? 'parish-findings' : 'land-findings'}>
    <div className="overview-title">
      <div>
        <h2>¿Qué nos dicen estos resultados?</h2>
        {filterContext && <p className="compare-scope">{filterContext.label}</p>}
      </div>
      <div className="compare-controls">
        {grouped && <div className="panel-tabs" role="group" aria-label="Tipo de medida">
          <button type="button" aria-pressed={summary === 'median'} onClick={() => setSummary('median')}>Mediana (recomendada)</button>
          <button type="button" aria-pressed={summary === 'mean'} onClick={() => setSummary('mean')}>Promedio</button>
        </div>}
        <div className="panel-tabs compare-metric-tabs" role="group" aria-label="Comparar por">
          {keys.map(key => <button key={key} type="button" aria-pressed={measure === key} onClick={() => setMeasure(key)}>
            {measures[key].label}
          </button>)}
        </div>
      </div>
    </div>
    <p>{legend}</p>

    {items.length >= 2 && <div className="verdict-grid" aria-label="Resumen de ganadores por criterio">
      <article className="verdict-card">
        <span className="verdict-label"><Wallet size={15} aria-hidden="true" /> Menor desembolso</span>
        <strong className="verdict-winner">{lowPrice.name} · {usd(lowPrice.price)}</strong>
        <p className="verdict-detail">
          {highPrice.price > lowPrice.price
            ? `Ahorras ${usd(highPrice.price - lowPrice.price)} (${percent((highPrice.price - lowPrice.price) / highPrice.price)}) frente a ${highPrice.name}.`
            : 'Todas las opciones tienen el mismo precio total.'}
        </p>
      </article>
      <article className="verdict-card">
        <span className="verdict-label"><Ruler size={15} aria-hidden="true" /> Mayor superficie</span>
        <strong className="verdict-winner">{highArea.name} · {meters(highArea.area)}</strong>
        <p className="verdict-detail">
          {highArea.area > lowArea.area && lowArea.area > 0
            ? `${number(highArea.area / lowArea.area)}× más espacio (+${meters(highArea.area - lowArea.area)}) que ${lowArea.name}.`
            : 'Todas las opciones tienen la misma superficie.'}
        </p>
      </article>
      <article className="verdict-card">
        <span className="verdict-label"><Tag size={15} aria-hidden="true" /> Mejor costo por m²</span>
        <strong className="verdict-winner">{lowUnit.name} · {unit(lowUnit.unitPrice)}</strong>
        <p className="verdict-detail">
          {highUnit.unitPrice > lowUnit.unitPrice && highUnit.unitPrice > 0
            ? `${percent((highUnit.unitPrice - lowUnit.unitPrice) / highUnit.unitPrice)} menos por m² que ${highUnit.name}.`
            : 'Todas las opciones tienen el mismo costo por m².'}
        </p>
      </article>
    </div>}

    <div className="comparison-visual">
      <figure aria-label={measures[measure].label + (grouped ? ' por parroquia' : ' por terreno')}>
        {sortedItems.map(row => {
          const isBest = items.length > 1 && !allEqual && row[measure] === bestVal
          const delta = items.length > 1 && !allEqual && !isBest && bestVal > 0
            ? direction === 'lower'
              ? `+${integer(((row[measure] - bestVal) / bestVal) * 100)} %`
              : `−${integer(((bestVal - row[measure]) / bestVal) * 100)} %`
            : null
          return <div className="metric-bar" key={row.key}>
            <span>
              <Dot parish={row.parish} />{row.name}{grouped && <small> (n = {row.rows.length})</small>}
              {isBest && <em className="bar-win-badge">Mejor</em>}
            </span>
            <Bar value={row[measure]} maximum={high} parish={row.parish} />
            <strong>{fmt(row[measure])}{delta && <small className="bar-delta">{delta}</small>}</strong>
          </div>
        })}
      </figure>
      <div className="comparison-reading" aria-live="polite">
        <h3>Lectura clave · {measures[measure].label}{grouped ? ' (' + summaryName + ')' : ''}</h3>
        {items.length > 1 ? <>
          <p>{differences(items, measure)}</p>
          <p><strong>Contrapeso:</strong> {measures[measure === 'area' ? 'price' : 'area'].label}. {differences(items, measure === 'area' ? 'price' : 'area')}</p>
        </> : <p>{items[0].name} registra {fmt(items[0][measure])}. {grouped ? 'Elige otra parroquia con resultados para comparar.' : 'Agrega otro terreno para comparar.'}</p>}
      </div>
    </div>

    {items.length > 1 && <details className="trade-details" open={!grouped || items.length <= 3}>
      <summary>{items.length === 2 ? 'Ventajas y límites entre estas 2 opciones' : 'Ventajas y límites de cada una de las ' + items.length + ' opciones'}</summary>
      <div className="trade-cards">{sortedItems.map((item, index) => {
        const baseline = items.length === 2 ? sortedItems[1 - index] : baselines
        const info = compareFacts(item, baseline, grouped)
        return <article className="trade-card" key={item.key}>
          <div className="trade-card-head">
            <span><Dot parish={item.parish} /><strong>{item.name}</strong></span>
            <span className="trade-badge">{info.badge}</span>
          </div>
          <p className="trade-point is-pro"><CheckCircle2 size={15} aria-hidden="true" /><span>{info.positive}</span></p>
          <p className="trade-point is-con"><AlertCircle size={15} aria-hidden="true" /><span>{info.caution}</span></p>
        </article>
      })}</div>
    </details>}
    <Review rows={items.flatMap(item => item.rows)} />
  </section>
}

export function LandPicker({ rows, selected, excluded, actions, reset, selectMany }: {
  rows: Land[]; selected: Land[]; excluded: Land[]; actions: LandActions; reset: () => void; selectMany: (keys: string[]) => void
}) {
  const options = rows.filter(row => !actions.compared.includes(row.key)).sort((a, b) => nameOrder.compare(a.id, b.id) || a.row - b.row)
  const full = actions.compared.length >= rules.compareLimit
  const examples = pickContrasting(rows)
  return <section className="card land-picker">
    <div>
      <h2>Terrenos individuales</h2>
      <p>Elige hasta tres anuncios para contrastar precio, espacio, USD/m² y servicios.</p>
    </div>
    <label>Añadir un terreno
      <select value="" disabled={full || !options.length} onChange={e => { if (e.target.value) actions.toggleCompare(e.target.value) }}>
        <option value="">{full ? 'Quita uno para cambiar la selección' : 'Selecciona un ID de la lista'}</option>
        {options.map(row => <option key={row.key} value={row.key}>ID {row.id} · {row.parish} · {usd(row.price)} · {meters(row.area)} · fila {row.row}</option>)}
      </select>
    </label>
    <div className="land-picker-actions">
      {!full && examples.length >= 2 && <button type="button" className="button ghost" onClick={() => selectMany(examples.map(e => e.land.key))}>
        <Sparkles size={16} aria-hidden="true" /> Probar ejemplo ({examples.length})
      </button>}
      <a href="#explorar" className="button ghost">Ir al listado <ArrowRight size={16} aria-hidden="true" /></a>
    </div>
    {(selected.length > 0 || excluded.length > 0) && <div className="chosen-lands">
      {[...selected, ...excluded].map(row =>
        <button type="button" key={row.key} className="active-chip" onClick={() => actions.toggleCompare(row.key)}
          aria-label={'Quitar de la selección el ID ' + row.id}>ID {row.id} · {row.parish}{excluded.includes(row) ? ' · Fuera de filtros' : ''} ×</button>)}
      <button type="button" className="text-button clear-compare" onClick={() => selectMany([])}>
        <Trash2 size={14} aria-hidden="true" /> Limpiar selección
      </button>
      {excluded.length > 0 && <button className="text-button" type="button" onClick={reset}>Limpiar filtros para ver la selección completa</button>}
    </div>}
  </section>
}

export function CompareStarter({ rows, selectMany, toggleCompare }: {
  rows: Land[]; selectMany: (keys: string[]) => void; toggleCompare: (key: string) => void
}) {
  const examples = pickContrasting(rows)
  return <section className="card compare-starter" aria-labelledby="starter-title">
    <div className="starter-head">
      <span className="eyebrow">Guía rápida</span>
      <h2 id="starter-title">¿Cómo comparar terrenos fácilmente?</h2>
      <p>Puedes elegirlos desde el listado, en el selector de arriba o probar al instante esta selección contrastante de tus resultados actuales:</p>
    </div>
    <ol className="starter-steps">
      <li><strong>1. Selecciona 2 o 3 terrenos</strong><span>Combina opciones económicas, amplias o con mejores servicios.</span></li>
      <li><strong>2. Lee el veredicto visual</strong><span>Identifica de un vistazo dónde ahorras más y qué cedes en espacio o servicios.</span></li>
      <li><strong>3. Revisa la tabla y enlaces</strong><span>Verifica servicios confirmados y abre el anuncio original antes de decidir.</span></li>
    </ol>
    {examples.length >= 2 && <>
      <div className="starter-cards">
        {examples.map(({ land, tag }) => <article key={land.key} className="starter-card">
          <span className="starter-tag">{tag}</span>
          <strong>{usd(land.price)}</strong>
          <span><Dot parish={land.parish} /> ID {land.id} · {land.parish}</span>
          <small>{meters(land.area)} · {unit(land.unitPrice)} · {confirmedCount(land)}/3 servicios</small>
          <button type="button" className="text-button" onClick={() => toggleCompare(land.key)}>+ Añadir este terreno</button>
        </article>)}
      </div>
      <div className="starter-actions">
        <button type="button" className="button" onClick={() => selectMany(examples.map(e => e.land.key))}>
          <Sparkles size={17} aria-hidden="true" /> Comparar estos {examples.length} terrenos ahora <ArrowRight size={17} aria-hidden="true" />
        </button>
        <a className="button ghost" href="#parroquias">Comparar parroquias <ArrowRight size={16} aria-hidden="true" /></a>
      </div>
    </>}
  </section>
}
