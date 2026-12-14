import { AlertTriangle, ArrowUpRight, Check, Download, GitCompareArrows, Heart, Ruler, Search, Tag, X } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { copy, keyOf, parishStyle, rules, weightLabels, type Weights } from '../config'
import { integer, meters, nameOrder, number, unit, usd } from '../analysis/format'
import { scoreComparison, type RankedLand } from '../analysis/recommend'
import type { Land } from '../types'
import { exportLands } from '../data/csv'
import { Empty, Dot, Location, Pagination, SectionTitle } from './common'

export interface LandActions {
  favorites: string[]
  compared: string[]
  toggleFavorite: (key: string) => void
  toggleCompare: (key: string) => void
}

export function LandButtons({ row, actions }: { row: Land; actions: LandActions }) {
  const saved = actions.favorites.includes(row.key)
  const compared = actions.compared.includes(row.key)
  return <div className="land-actions">
    <button type="button" className="button ghost small" aria-label={'Comparar ID ' + row.id}
      aria-pressed={compared} disabled={!compared && actions.compared.length >= rules.compareLimit}
      onClick={() => actions.toggleCompare(row.key)}>
      {compared ? <Check size={16} aria-hidden="true" /> : <GitCompareArrows size={16} aria-hidden="true" />}
      {compared ? 'En comparación' : actions.compared.length >= rules.compareLimit ? 'Límite de 3' : 'Comparar'}
    </button>
    <button type="button" className="icon-button favorite" aria-label={(saved ? 'Quitar de favoritos ID ' : 'Guardar favorito ID ') + row.id}
      aria-pressed={saved} onClick={() => actions.toggleFavorite(row.key)}>
      <Heart size={18} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  </div>
}

export function ListingLink({ row }: { row: Land }) {
  return row.url ? <a className="text-button listing-link" href={row.url} target="_blank" rel="noreferrer"
    aria-label={'Abrir anuncio del ID ' + row.id + ' en otra pestaña'}>Ver anuncio <ArrowUpRight size={15} aria-hidden="true" /></a>
    : <span className="listing-missing">Sin enlace válido</span>
}

export function LandSpecs({ row }: { row: Land }) {
  return <div className="land-specs">
    <div><span><Ruler size={15} aria-hidden="true" /> Superficie</span><strong>{meters(row.area)}</strong></div>
    <div><span><Tag size={15} aria-hidden="true" /> Precio por m²</span><strong>{unit(row.unitPrice)}</strong></div>
  </div>
}

export function LandFeatures({ row }: { row: Land }) {
  return <ul className="feature-tags" aria-label="Características declaradas">
    <li data-yes={row.services === 'Sí'}>Servicios · {row.services}</li>
    <li data-yes={row.sewer === 'Sí'}>Alcantarillado · {row.sewer}</li>
    <li data-yes={row.topography === 'Plano'}>{row.topography === 'Sin dato' ? 'Topografía · Sin dato' : row.topography}</li>
  </ul>
}

function LandCard({ row, actions, rank, flagged, repeated }: {
  row: Land; actions: LandActions; rank?: RankedLand; flagged: boolean; repeated: boolean
}) {
  return <article className="card land-card" style={{ '--parish': parishStyle(row.parish).color } as CSSProperties}
    data-testid="land-card" data-parish={row.parish} data-id={row.id}>
    <div className="land-top">
      <span className={'zone-tag zone-' + row.zone.toLowerCase().split(' ')[0]}>{row.zone}</span>
      <span className="record-id">ID {row.id}</span>
    </div>
    <Location parish={row.parish} />
    <h3>{usd(row.price)}</h3>
    <LandSpecs row={row} />
    <LandFeatures row={row} />
    {(flagged || repeated) && <p className="audit-label"><AlertTriangle size={14} aria-hidden="true" />
      {flagged && 'USD/m² atípico'}{flagged && repeated && ' · '}{repeated && 'Posible repetición'}
    </p>}
    <div className="land-footer">
      <ListingLink row={row} />
      {rank?.score != null && <span className="land-score" title="Puntuación según los requisitos y pesos activos">{number(rank.score)}/100</span>}
    </div>
    <LandButtons row={row} actions={actions} />
  </article>
}

type Order = 'price-asc' | 'price-desc' | 'area-desc' | 'area-asc' | 'unit-asc' | 'unit-desc' | 'score'

function matchesQuery(row: Land, normalizedQuery: string) {
  if (!normalizedQuery) return true
  let host = ''
  if (row.url) {
    try { host = new URL(row.url).hostname } catch { host = '' }
  }
  const haystack = keyOf(['id ' + row.id, row.id, row.parish, row.zone, host].join(' '))
  return normalizedQuery.split(' ').every(term => haystack.includes(term))
}

export function Catalog({ rows, ranking, actions, flagged, repeated, selectionKey, onlyFavorites, setOnlyFavorites }: {
  rows: Land[]; ranking: RankedLand[]; actions: LandActions; flagged: Set<string>; repeated: Set<number>; selectionKey: string
  onlyFavorites: boolean; setOnlyFavorites: (value: boolean) => void
}) {
  const [order, setOrder] = useState<Order>('price-asc')
  const [query, setQuery] = useState('')
  const [pagination, setPagination] = useState({ key: '', page: 0 })
  const normalizedQuery = keyOf(query)
  const pageKey = selectionKey + '|' + normalizedQuery
  const visible = normalizedQuery ? rows.filter(row => matchesQuery(row, normalizedQuery)) : rows
  const scores = new Map(ranking.map(row => [row.land.key, row]))
  const byOrder: Record<Order, (a: Land, b: Land) => number> = {
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    'area-desc': (a, b) => b.area - a.area,
    'area-asc': (a, b) => a.area - b.area,
    'unit-asc': (a, b) => a.unitPrice - b.unitPrice,
    'unit-desc': (a, b) => b.unitPrice - a.unitPrice,
    score: (a, b) => (scores.get(a.key)?.position ?? (scores.get(a.key)?.score != null ? 1 : Infinity))
      - (scores.get(b.key)?.position ?? (scores.get(b.key)?.score != null ? 1 : Infinity)),
  }
  const ordered = [...visible]
    .sort((a, b) => byOrder[order](a, b) || nameOrder.compare(a.id, b.id) || a.row - b.row)
  const last = Math.max(0, Math.ceil(ordered.length / rules.pageSize) - 1)
  const page = pagination.key === pageKey ? Math.min(last, pagination.page) : 0
  const current = ordered.slice(page * rules.pageSize, (page + 1) * rules.pageSize)
  const resetPage = () => setPagination({ key: pageKey, page: 0 })

  return <section id="terrenos" aria-labelledby="catalog-title" className="dashboard-section">
    <SectionTitle id="catalog-title" eyebrow="Anuncios de la base" title={copy.browseTitle}
      description="Usa el corazón para guardar un terreno o pulsa «Comparar» para elegir hasta tres."
      action={<button type="button" className="button ghost" onClick={() => exportLands(ordered)} disabled={!ordered.length}>
        <Download size={16} aria-hidden="true" /> Exportar filtrados
      </button>} />
    <div className="catalog-toolbar">
      <div><strong>{integer(ordered.length)} {ordered.length === 1 ? 'registro' : 'registros'}</strong>{ordered.length > 0 && <small> · Mostrando {page * rules.pageSize + 1}–{page * rules.pageSize + current.length}</small>}</div>
      <div>
        <div className="catalog-search">
          <Search size={15} aria-hidden="true" />
          <input type="search" value={query} placeholder="Buscar por ID, parroquia o portal…"
            aria-label="Buscar terrenos por ID, parroquia, zona o portal"
            onChange={event => {
              const next = event.target.value
              setQuery(next)
              setPagination({ key: selectionKey + '|' + keyOf(next), page: 0 })
            }} />
          {query && <button type="button" className="icon-button search-clear" aria-label="Limpiar búsqueda"
            onClick={() => { setQuery(''); setPagination({ key: selectionKey + '|', page: 0 }) }}>
            <X size={14} aria-hidden="true" />
          </button>}
        </div>
        <button type="button" className="button ghost small" aria-pressed={onlyFavorites} onClick={() => { setOnlyFavorites(!onlyFavorites); resetPage() }}>
          <Heart size={15} aria-hidden="true" /> {onlyFavorites ? 'Ver todos' : 'Favoritos (' + actions.favorites.length + ')'}
        </button>
        <label>Ordenar por <select value={order} onChange={event => { setOrder(event.target.value as Order); resetPage() }}>
          <option value="price-asc">Precio: menor primero</option><option value="price-desc">Precio: mayor primero</option>
          <option value="area-desc">Superficie: mayor primero</option><option value="area-asc">Superficie: menor primero</option>
          <option value="unit-asc">USD/m²: menor primero</option><option value="unit-desc">USD/m²: mayor primero</option>
          <option value="score">Puntuación</option>
        </select></label>
      </div>
    </div>
    {order === 'score' && <p className="catalog-note">Los registros con puntuación aparecen primero. Ajusta los requisitos y los pesos en <a href="#recomendaciones">Mis prioridades</a>.</p>}
    {current.length ? <div className="land-grid">
      {current.map(row => <LandCard row={row} key={row.key} actions={actions} rank={scores.get(row.key)}
        flagged={flagged.has(row.key)} repeated={repeated.has(row.row)} />)}
    </div> : <div className="card"><Empty
      title={normalizedQuery ? 'No hay registros que coincidan con «' + query.trim() + '».' : onlyFavorites ? 'No hay favoritos entre los resultados.' : copy.empty}
      description={normalizedQuery ? 'Prueba con otro ID, parroquia o limpia la búsqueda.' : onlyFavorites ? 'Quita ese filtro o guarda un terreno con el corazón.' : copy.emptyHelp}
      action={normalizedQuery ? <button type="button" className="button ghost small" onClick={() => setQuery('')}>Limpiar búsqueda</button> : undefined}
    /></div>}
    {last > 0 && <Pagination page={page} last={last} onChange={value => setPagination({ key: pageKey, page: value })} />}
  </section>
}

function StatusPill({ value, positive }: { value: string; positive: string }) {
  const state = value === positive ? 'yes' : value === 'Sin dato' ? 'unknown' : 'no'
  const text = value === 'Sin dato' ? 'Por confirmar' : value === positive ? '✓ ' + value : value
  return <span className="status-pill" data-state={state}>{text}</span>
}

export function SideBySide({ rows, toggleCompare, weights }: { rows: Land[]; toggleCompare: (key: string) => void; weights: Weights }) {
  if (!rows.length) return null
  const multi = rows.length >= 2
  const bestPrice = Math.min(...rows.map(r => r.price))
  const bestArea = Math.max(...rows.map(r => r.area))
  const bestUnit = Math.min(...rows.map(r => r.unitPrice))
  const samePrice = rows.every(r => r.price === bestPrice)
  const sameArea = rows.every(r => r.area === bestArea)
  const sameUnit = rows.every(r => r.unitPrice === bestUnit)

  const weighted = scoreComparison(rows.map(r => ({
    key: r.key, price: r.price, area: r.area, unitPrice: r.unitPrice,
    servicesRate: r.services === 'Sí' ? 1 : 0, sewerRate: r.sewer === 'Sí' ? 1 : 0, flatRate: r.topography === 'Plano' ? 1 : 0,
  })), weights)
  const scoreValues = rows.map(r => weighted.get(r.key)?.score ?? null)
  const hasScores = scoreValues.some(s => s !== null)
  const bestScore = hasScores ? Math.max(...scoreValues.map(s => s ?? -Infinity)) : null
  const sameScore = bestScore !== null && scoreValues.every(s => s === bestScore)

  const confirmedOf = (row: Land) => [row.services === 'Sí', row.sewer === 'Sí', row.topography === 'Plano'].filter(Boolean).length

  return <section className="dashboard-section" id="comparacion" aria-labelledby="side-title">
    <SectionTitle id="side-title" eyebrow={rows.length + ' de ' + rules.compareLimit + ' seleccionados'} title="Comparación lado a lado"
      description={rows.length === 1 ? 'Agrega otro registro para resaltar ganadores y diferencias.' : 'Los valores más convenientes se destacan en verde para facilitar la lectura.'}
      action={<button type="button" className="button ghost" onClick={() => exportLands(rows, 'terrenos-comparados.csv')}>
        <Download size={16} aria-hidden="true" /> Exportar terrenos comparados
      </button>} />
    <div className="card table-scroll" tabIndex={0} role="region" aria-label="Comparación lado a lado">
      <table aria-label="Terrenos seleccionados">
        <thead><tr><th scope="col">Característica</th>{rows.map(row => <th scope="col" key={row.key}>
          <div className="compare-heading">
            <div className="compare-col-head">
              <strong><Dot parish={row.parish} /> ID {row.id}</strong>
              <small className="compare-col-sub">{row.parish} · {row.zone}</small>
            </div>
            <button type="button" className="icon-button" onClick={() => toggleCompare(row.key)}
              aria-label={'Quitar ID ' + row.id + ' de la comparación'}><X size={15} aria-hidden="true" /></button>
          </div>
        </th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Parroquia</th>{rows.map(row => <td key={row.key}><Dot parish={row.parish} /> {row.parish}</td>)}</tr>
          <tr><th scope="row">Zona del registro</th>{rows.map(row => <td key={row.key}>{row.zone}</td>)}</tr>
          <tr>
            <th scope="row">Precio total</th>
            {rows.map(row => {
              const win = multi && !samePrice && row.price === bestPrice
              return <td key={row.key} className={win ? 'cell-best' : undefined}>
                <strong>{usd(row.price)}</strong>
                {win && <span className="best-tag">Menor precio</span>}
              </td>
            })}
          </tr>
          <tr>
            <th scope="row">Superficie</th>
            {rows.map(row => {
              const win = multi && !sameArea && row.area === bestArea
              return <td key={row.key} className={win ? 'cell-best' : undefined}>
                <strong>{meters(row.area)}</strong>
                {win && <span className="best-tag">Más amplio</span>}
              </td>
            })}
          </tr>
          <tr>
            <th scope="row">Precio por m²</th>
            {rows.map(row => {
              const win = multi && !sameUnit && row.unitPrice === bestUnit
              return <td key={row.key} className={win ? 'cell-best' : undefined}>
                <strong>{unit(row.unitPrice)}</strong>
                {win && <span className="best-tag">Mejor USD/m²</span>}
              </td>
            })}
          </tr>
          <tr><th scope="row">Servicios básicos</th>{rows.map(row => <td key={row.key}><StatusPill value={row.services} positive="Sí" /></td>)}</tr>
          <tr><th scope="row">Alcantarillado</th>{rows.map(row => <td key={row.key}><StatusPill value={row.sewer} positive="Sí" /></td>)}</tr>
          <tr><th scope="row">Topografía</th>{rows.map(row => <td key={row.key}><StatusPill value={row.topography} positive="Plano" /></td>)}</tr>
          <tr>
            <th scope="row">Resumen de características</th>
            {rows.map(row => {
              const count = confirmedOf(row)
              return <td key={row.key}>
                <span>{count}/3 confirmadas</span>
                <span className="mini-meter" aria-hidden="true"><span style={{ width: (count / 3) * 100 + '%' }} /></span>
              </td>
            })}
          </tr>
          <tr>
            <th scope="row">Puntaje según tus pesos</th>
            {rows.map(row => {
              const info = weighted.get(row.key)
              const win = multi && hasScores && !sameScore && bestScore !== null && info?.score === bestScore
              return <td key={row.key} className={win ? 'cell-best' : undefined}>
                <strong>{info?.score != null ? number(info.score) + '/100' : '—'}</strong>
                {win && <span className="best-tag">Ganador</span>}
                {info?.score != null && <span className="mini-meter" aria-hidden="true"><span style={{ width: info.score + '%' }} /></span>}
                {info?.topCriterion && <small className="score-sub">Mayor aporte: {weightLabels[info.topCriterion]}</small>}
              </td>
            })}
          </tr>
          <tr><th scope="row">Publicación</th>{rows.map(row => <td key={row.key}><ListingLink row={row} /></td>)}</tr>
        </tbody>
      </table>
    </div>
  </section>
}
