import { ChevronDown, Filter, Heart, RotateCcw, X } from 'lucide-react'
import { ranges } from '../config'
import { applyFilters, invalidRange, toggle } from '../analysis/filters'
import { integer, number } from '../analysis/format'
import type { Declaration, Filters, Land, NumericRange, RangeKey, Topography, Zone } from '../types'
import { ParishPicker } from './common'

const zoneOptions: Zone[] = ['Rural', 'Urbano', 'Sin dato']
const declarations: Declaration[] = ['Sí', 'No', 'Sin dato']
const topographies: Topography[] = ['Plano', 'Irregular', 'Sin dato']

export function FilterPanel({ filters, setFilters, parishes, sizes, id = 'filtros' }: {
  filters: Filters
  setFilters: (update: Partial<Filters>) => void
  parishes: string[]
  sizes: Record<RangeKey, [number, number]>
  id?: string
}) {
  function rangeField(key: RangeKey) {
    const { label, unit } = ranges.find(range => range.key === key)!
    const range = filters[key]
    const invalid = invalidRange(range)
    const change = (value: string, index: 0 | 1) => {
      const next: NumericRange = [...range]
      next[index] = value
      setFilters({ [key]: next })
    }
    return <fieldset>
      <legend>{label} <span>({unit})</span></legend>
      <div className="range-inputs">
        {(['Mínimo', 'Máximo'] as const).map((text, i) =>
          <label key={text}><span>{text}</span><input aria-label={label + ' ' + text.toLowerCase()} type="number" min={0} step="any" inputMode="decimal"
            placeholder={number(sizes[key][i])} value={range[i]} onChange={event => change(event.target.value, i as 0 | 1)} aria-invalid={invalid} /></label>)}
      </div>
      {invalid && <p className="field-error">El mínimo supera el máximo. Corrige uno de los límites.</p>}
    </fieldset>
  }
  return <aside className="card filter-panel" id={id} aria-labelledby={id + '-title'}>
    <h3 id={id + '-title'} className="sr-only">Filtros de terrenos</h3>
    <div className="filter-body">
      <div className="filter-location">
      <h4>Ubicación</h4>
      <fieldset>
        <legend>Parroquias</legend>
        <p className="field-help">{filters.parishes.length ? filters.parishes.length + (filters.parishes.length === 1 ? ' seleccionada' : ' seleccionadas') : 'Todas incluidas. Puedes elegir varias.'}</p>
        <ParishPicker parishes={parishes} selected={filters.parishes}
          onToggle={parish => setFilters({ parishes: toggle(filters.parishes, parish) })}
          onAll={() => setFilters({ parishes: parishes })}
          onClear={() => setFilters({ parishes: [] })} />
      </fieldset>
      <fieldset>
        <legend>Zona del registro</legend>
        <div className="zone-pills">
          {zoneOptions.map(zone => <button key={zone} type="button" className={'zone-pill zone-' + zone.toLowerCase().split(' ')[0]}
            aria-pressed={filters.zones.includes(zone)} onClick={() => setFilters({ zones: toggle(filters.zones, zone) })}>{zone}</button>)}
        </div>
      </fieldset>
      </div>
      <div className="filter-budget"><h4>Presupuesto</h4>{rangeField('price')}{rangeField('unitPrice')}</div>
      <div className="filter-size"><h4>Superficie</h4>{rangeField('area')}
        <p className="field-help">Deja un límite en blanco si no quieres aplicarlo. Los números en gris indican el rango de la base.</p>
      </div>
      <div className="filter-checks">
        <h4>Características</h4>
        <label>Servicios básicos<select value={filters.services} onChange={event => setFilters({ services: event.target.value as Filters['services'] })}>
          <option value="">Cualquiera</option>{declarations.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Alcantarillado<select value={filters.sewer} onChange={event => setFilters({ sewer: event.target.value as Filters['sewer'] })}>
          <option value="">Cualquiera</option>{declarations.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Topografía<select value={filters.topography} onChange={event => setFilters({ topography: event.target.value as Filters['topography'] })}>
          <option value="">Cualquiera</option>{topographies.map(value => <option key={value}>{value}</option>)}
        </select></label>
      </div>
    </div>
  </aside>
}

type Change = (part: Partial<Filters>) => void
type FilterProps = {
  filters: Filters; setFilters: Change; reset: () => void; onlyFavorites: boolean; clearFavorites: () => void
}
export function ActiveFilters({ filters, setFilters, reset, onlyFavorites, clearFavorites, count, total, open, onToggle }: FilterProps & {
  count: number; total: number; open: boolean; onToggle: () => void
}) {
  const chips = [
    ...(onlyFavorites ? [{ label: 'Solo favoritos', remove: clearFavorites }] : []),
    ...filters.parishes.map(parish => ({ label: parish, remove: () => setFilters({ parishes: toggle(filters.parishes, parish) }) })),
    ...filters.zones.map(zone => ({ label: 'Zona · ' + zone, remove: () => setFilters({ zones: toggle(filters.zones, zone) }) })),
    ...ranges.flatMap(({ key, label, unit }) => filters[key].flatMap((value, i) => value === '' ? [] : [{
      label: label + (i === 0 ? ' ≥ ' : ' ≤ ') + number(Number(value)) + ' ' + unit,
      remove: () => setFilters({ [key]: i === 0 ? ['', filters[key][1]] : [filters[key][0], ''] }),
    }])),
    ...([{ key: 'services', label: 'Servicios' }, { key: 'sewer', label: 'Alcantarillado' }, { key: 'topography', label: 'Topografía' }] as const)
      .filter(({ key }) => filters[key]).map(({ key, label }) => ({ label: label + ' · ' + filters[key], remove: () => setFilters({ [key]: '' }) })),
  ]
  return <div className="filter-summary">
    <button className="button ghost filter-toggle" type="button" onClick={onToggle} aria-expanded={open} aria-controls="filtros">
      <Filter size={16} aria-hidden="true" />{open ? 'Ocultar filtros' : 'Filtros'}{chips.length > 0 && ' (' + chips.length + ')'}<ChevronDown size={15} aria-hidden="true" />
    </button>
    <span className="result-count" role="status"><strong>{integer(count)}</strong> de {integer(total)} {total === 1 ? 'registro' : 'registros'}</span>
    <div className="active-filters" role="group" aria-label="Filtros activos">
      {chips.map(chip => <button type="button" className="active-chip" key={chip.label} onClick={chip.remove} aria-label={'Quitar filtro ' + chip.label}>
        {chip.label === 'Solo favoritos' && <Heart size={13} aria-hidden="true" />}{chip.label}<X size={14} aria-hidden="true" />
      </button>)}
      {!chips.length && <span>Sin filtros activos</span>}
    </div>
    <button type="button" onClick={reset} disabled={!chips.length} className="text-button reset-filters"><RotateCcw size={14} aria-hidden="true" /> Limpiar filtros</button>
  </div>
}

export function RelaxFilters({ all, pool, filters, setFilters, onlyFavorites, clearFavorites, reset }: FilterProps & {
  all: Land[]; pool: Land[]
}) {
  const relax: { name: string; count: number; change: () => void }[] = []
  function offer(name: string, patch: Partial<Filters>) {
    const count = applyFilters(pool, { ...filters, ...patch }).length
    if (count) relax.push({ name, count, change: () => setFilters(patch) })
  }
  if (onlyFavorites) {
    const count = applyFilters(all, filters).length
    if (count) relax.push({ name: 'Incluir los que no son favoritos', count, change: clearFavorites })
  }
  for (const { key, label } of ranges) {
    const [a, b] = filters[key]
    if (a) offer('Quitar el mínimo de ' + label.toLowerCase(), { [key]: ['', b] })
    if (b) offer('Quitar el máximo de ' + label.toLowerCase(), { [key]: [a, ''] })
  }
  if (filters.parishes.length) offer('Incluir todas las parroquias', { parishes: [] })
  if (filters.zones.length) offer('Incluir todas las zonas', { zones: [] })
  if (filters.services) offer('Quitar el filtro de servicios', { services: '' })
  if (filters.sewer) offer('Quitar el filtro de alcantarillado', { sewer: '' })
  if (filters.topography) offer('Aceptar cualquier topografía', { topography: '' })
  const invalid = ranges.find(range => invalidRange(filters[range.key]))
  return <section className="no-results card" role="status">
    <h2>Ningún registro cumple todas las condiciones</h2>
    <p>{invalid ? 'El mínimo de ' + invalid.label.toLowerCase() + ' es mayor que el máximo.' :
      onlyFavorites && !pool.length ? 'Todavía no tienes favoritos. Guarda un registro con el corazón.' :
      relax.length ? 'Puedes recuperar resultados con uno de estos cambios.' : 'Prueba quitar varios filtros o vuelve a la base completa.'}</p>
    <div>{relax.slice(0, 3).map(item => <button type="button" className="button ghost" key={item.name} onClick={item.change}>
      {item.name} · {integer(item.count)} {item.count === 1 ? 'registro' : 'registros'}
    </button>)}<button type="button" className="button" onClick={reset}>Limpiar filtros</button></div>
  </section>
}
