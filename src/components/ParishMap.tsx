import { geoIdentity, geoPath } from 'd3-geo'
import { scaleQuantile } from 'd3-scale'
import { LocateFixed, MapPin, Minus, Plus } from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import { copy, keyOf, mapColors, mapSources, parishStyle } from '../config'
import { number, unit } from '../analysis/format'
import type { ParishSummary } from '../analysis/statistics'
import { ChartConclusion, DataTable, Details, Dot } from './common'

type ParishProperties = { name: string; canton: string; source: keyof typeof mapSources }
type ParishCollection = FeatureCollection<Polygon | MultiPolygon, ParishProperties>
export interface Geography {
  parishes: ParishCollection
  context: ParishCollection
  province: FeatureCollection<Polygon | MultiPolygon>
}

const WIDTH = 740
const HEIGHT = 408
const padding: [[number, number], [number, number]] = [[30, 28], [WIDTH - 30, HEIGHT - 28]]
type Mode = 'parish' | 'count' | 'unitPrice'
type View = 'study' | 'cuenca' | 'province'

const views: { id: View; label: string }[] = [
  { id: 'study', label: 'Zona de estudio' }, { id: 'cuenca', label: 'Cuenca' }, { id: 'province', label: 'Azuay completo' },
]
const modes: { id: Mode; label: string }[] = [
  { id: 'parish', label: 'Parroquias' }, { id: 'count', label: 'Registros' }, { id: 'unitPrice', label: 'Mediana USD/m²' },
]

function buildMap(geo: Geography, view: View) {
  const parishes = view === 'cuenca' ? geo.parishes.features.filter(row => row.properties.canton === 'Cuenca') : geo.parishes.features
  const extent = view === 'province' ? geo.province : { type: 'FeatureCollection' as const, features: parishes }
  const project = geoIdentity().reflectY(true).fitExtent(padding, extent)
  const path = geoPath(project)
  return { path, parishes }
}

export function HeroGeography({ geo }: { geo: Geography }) {
  const silhouette = useMemo(() => {
    const path = geoPath(geoIdentity().reflectY(true).fitExtent([[5, 5], [395, 218]], geo.province))
    return { region: path(geo.province), parishes: geo.parishes.features.map(feature => ({ name: feature.properties.name, path: path(feature) })) }
  }, [geo])
  return <svg className="hero-geography" viewBox="0 0 400 225" aria-hidden="true">
    <path d={silhouette.region ?? ''} className="hero-region" fillRule="evenodd" />
    {silhouette.parishes.map(parish => <path key={parish.name} d={parish.path ?? ''}
      fill={parishStyle(parish.name).color} fillRule="evenodd" className="hero-parish" />)}
  </svg>
}

export function ParishMap({ geo, error, options, allSummaries, summaries, selected, toggleParish }: {
  geo: Geography | null; error: boolean; options: string[]; allSummaries: ParishSummary[]; summaries: ParishSummary[]
  selected: string[]; toggleParish: (name: string) => void
}) {
  const [mode, setMode] = useState<Mode>('parish')
  const [view, setView] = useState<View>('study')
  const [zoom, setZoom] = useState(1)
  const [active, setActive] = useState<string | null>(null)
  const map = useMemo(() => geo ? buildMap(geo, view) : null, [geo, view])
  const selectedSet = new Set(selected)
  const included = (name: string) => selectedSet.size === 0 || selectedSet.has(name)
  const byName = new Map(summaries.map(group => [group.name, group]))
  const possible = new Map(allSummaries.map(group => [group.name, group]))
  const geomNames = new Set(geo?.parishes.features.map(row => keyOf(row.properties.name)) ?? [])
  const missing = options.filter(name => !geomNames.has(keyOf(name)))
  const value = (summary?: ParishSummary) => mode === 'count' ? summary?.count ?? 0 : summary?.unit.median ?? null
  const max = Math.max(0, ...summaries.map(group => value(group) ?? 0))
  const legend = mode === 'parish' ? null : mapColors[mode]
  const withRecords = summaries.filter(group => group.count > 0)
  const total = withRecords.reduce((sum, group) => sum + group.count, 0)
  const maxCount = Math.max(0, ...withRecords.map(group => group.count))
  const leading = withRecords.filter(group => group.count === maxCount)
  const unitValues = withRecords.map(group => group.unit.median).filter((v): v is number => v !== null).sort((a, b) => a - b)
  const minUnit = unitValues[0] ?? 0
  const maxUnit = unitValues[unitValues.length - 1] ?? 0
  const unitScale = unitValues.length >= 2 && minUnit < maxUnit
    ? scaleQuantile<number>().domain(unitValues).range([0, 1, 2, 3])
    : null
  const unitThresholds = unitScale ? unitScale.quantiles() : []
  const unitBounds = [minUnit, ...unitThresholds, maxUnit]

  function fill(name: string) {
    const summary = byName.get(name)
    if (!included(name)) return mapColors.outside
    if (!summary?.count) return mapColors.missing
    if (!legend) return parishStyle(name).color
    if (mode === 'unitPrice') {
      const current = value(summary)
      if (current === null) return mapColors.missing
      const classIndex = unitScale ? (unitScale(current) ?? 2) : 2
      return legend[classIndex]
    }
    const classIndex = Math.min(3, Math.max(0, Math.ceil(4 * (value(summary) ?? 0) / (max || 1)) - 1))
    return legend[classIndex]
  }

  const hoverSummary = active ? possible.get(active) : undefined
  const hoverContent = hoverSummary
    ? number(hoverSummary.count) + (hoverSummary.count === 1 ? ' registro · ' : ' registros · ') + (hoverSummary.unit.median === null ? 'Sin precio mediano' : unit(hoverSummary.unit.median)) +
      (!included(hoverSummary.name) ? ' · Fuera de la selección (aplican los demás filtros)' : '')
    : 'Pasa el cursor o enfoca una parroquia para consultar sus cifras.'

  return <section className="card map-card" aria-labelledby="map-title">
    <div className="map-header">
      <div><div className="eyebrow"><MapPin size={13} aria-hidden="true" /> Mapa interactivo</div>
        <h2 id="map-title">{copy.mapTitle}</h2><p>{copy.mapHelp}</p></div>
    </div>
    <div className="map-toolbar">
      <div className="segmented" role="group" aria-label="Vista geográfica">
        {views.map(item => <button type="button" key={item.id} aria-pressed={view === item.id}
          onClick={() => { setView(item.id); setZoom(1) }}>{item.label}</button>)}
      </div>
      <label className="map-color-label">Color del mapa
        <select value={mode} onChange={event => setMode(event.target.value as Mode)}>
          {modes.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
    </div>
    <div className="map-canvas">
      {geo && map ? <>
        <svg className="geography" viewBox={'0 0 ' + WIDTH + ' ' + HEIGHT} aria-label="Límites de las parroquias estudiadas en Azuay">
          <g transform={'translate(' + WIDTH / 2 + ' ' + HEIGHT / 2 + ') scale(' + zoom + ') translate(' + -WIDTH / 2 + ' ' + -HEIGHT / 2 + ')'}>
            <path className="province-shape" d={map.path(geo.province) ?? ''} fillRule="evenodd" />
            {geo.context.features.filter(row => view !== 'cuenca' || row.properties.canton === 'Cuenca').map(row =>
              <path key={row.properties.canton + row.properties.name} className="context-shape" d={map.path(row) ?? ''} fillRule="evenodd" />)}
            {map.parishes.map(row => {
              const name = row.properties.name
              const hasData = options.includes(name)
              const isSelected = selectedSet.has(name)
              const count = byName.get(name)?.count ?? 0
              const label = name + ': ' + count + (count === 1 ? ' registro en la selección' : ' registros en la selección')
              return <path key={name} className={'parish-shape' + (isSelected ? ' selected' : '')}
                d={map.path(row) ?? ''} fillRule="evenodd" fill={fill(name)} stroke={parishStyle(name).color}
                tabIndex={hasData ? 0 : undefined} role={hasData ? 'button' : undefined} aria-label={hasData ? label : name}
                aria-pressed={hasData ? isSelected : undefined}
                onFocus={() => setActive(name)} onBlur={() => setActive(null)}
                onPointerEnter={() => setActive(name)} onPointerLeave={() => setActive(null)}
                onClick={() => hasData && toggleParish(name)}
                onKeyDown={event => {
                  if (hasData && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    toggleParish(name)
                  }
                }}
              />
            })}
            {view !== 'province' && map.parishes.map(row => {
              const name = row.properties.name
              const [x, y] = map.path.centroid(row)
              const offsets: Record<string, [number, number]> = { 'El Batán': [-21, -12], 'San Joaquín': [-13, -4], Ricaurte: [18, -11], Turi: [1, 8] }
              const [dx, dy] = offsets[name] ?? [0, 0]
              return <text key={name} x={x + dx / zoom} y={y + dy / zoom} textAnchor="middle"
                dominantBaseline="central" fontSize={12 / zoom} strokeWidth={4 / zoom}
                className={'map-label' + (included(name) ? '' : ' muted-label')} aria-hidden="true">{name}</text>
            })}
          </g>
        </svg>
        <div className="map-compass" aria-label="Norte">N<span aria-hidden="true">▲</span></div>
        <div className="map-zoom" role="group" aria-label="Acercamiento del mapa">
          <button type="button" onClick={() => setZoom(current => Math.min(2.2, current + 0.3))} aria-label="Acercar mapa" disabled={zoom >= 2.2}><Plus size={16} /></button>
          <button type="button" onClick={() => setZoom(current => Math.max(1, current - 0.3))} aria-label="Alejar mapa" disabled={zoom <= 1}><Minus size={16} /></button>
          <button type="button" onClick={() => setZoom(1)} aria-label="Restablecer acercamiento"><LocateFixed size={16} /></button>
        </div>
      </> : <div className="map-placeholder">{error ? 'No se pudo cargar la geometría. Puedes seleccionar parroquias en la lista.' : 'Cargando límites parroquiales…'}</div>}
    </div>
    <div className="map-tooltip" data-testid="map-tooltip">
      <MapPin aria-hidden="true" size={16} />
      <div>{active && <strong>{active} </strong>}{hoverContent}</div>
    </div>
    {legend && <div className="ramp-legend" aria-label="Escala de color">
      {mode === 'unitPrice' ? <>
        <span>{number(minUnit)}</span>
        <div>{legend.map((color, i) => <span key={color} style={{ backgroundColor: color }}
          title={unitScale ? `${number(unitBounds[i])} – ${number(unitBounds[i + 1])} USD/m²` : unit(minUnit)} />)}</div>
        <span>{number(maxUnit)} USD/m²</span>
        <span className="ramp-note">Escala por cuartiles</span>
        <span className="ramp-missing">Gris · sin datos o fuera de la selección</span>
      </> : <>
        <span>0</span><div>{legend.map(color => <span key={color} style={{ backgroundColor: color }} />)}</div>
        <span>{number(max)} {max === 1 ? 'registro' : 'registros'}</span><span className="ramp-missing">Gris · sin datos o fuera de la selección</span>
      </>}
    </div>}
    <div className="map-legend" role="group" aria-label="Seleccionar desde la leyenda">
      {options.map(name => <button type="button" key={name} onClick={() => toggleParish(name)}
        style={{ '--parish': parishStyle(name).color } as CSSProperties} aria-pressed={selectedSet.has(name)}
        className="map-key">
        <Dot parish={name} /><span>{name}</span><strong>{number(possible.get(name)?.count ?? 0)}</strong>
      </button>)}
    </div>
    {view === 'cuenca' && <p className="map-note">Santa Isabel se muestra en las vistas Zona de estudio y Azuay completo.</p>}
    {geo && missing.length > 0 && <p className="map-note">Sin geometría disponible: {missing.join(', ')}. Siguen disponibles en los filtros y las comparaciones.</p>}
    <ChartConclusion>{!total ? 'Los filtros actuales dejan el mapa sin registros para comparar.'
      : mode === 'unitPrice' ? `La mediana más alta de la selección es ${unit(max)}. Consulta la cantidad de registros de cada parroquia al comparar sus precios.`
        : leading.length > 1 ? `${leading.map(group => group.name).join(', ')} tienen el recuento más alto, con ${number(leading[0].count)} registros cada una.`
          : `${leading[0].name} reúne ${number(leading[0].count)} de los ${number(total)} registros de la selección.`}</ChartConclusion>
    <div className="map-foot">
      <span>Límites referenciales · Sin coordenadas de lotes</span>
      <Details title="Fuentes y datos del mapa">
        {Object.entries(mapSources).map(([key, source]) => <p key={key}>
          <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a>. {source.detail}
        </p>)}
        <DataTable rows={summaries} label="Datos agregados del mapa" keyOfRow={row => row.name} columns={[
          { label: 'Parroquia', render: row => row.name }, { label: 'Registros', render: row => number(row.count) },
          { label: 'Mediana (USD/m²)', render: row => unit(row.unit.median) },
        ]} />
      </Details>
    </div>
  </section>
}
