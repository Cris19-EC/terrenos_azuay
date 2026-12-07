import { Filter, RotateCcw, X } from 'lucide-react'
import { ranges } from '../config'
import { invalidRange, toggle } from '../analysis/filters'
import { number } from '../analysis/format'
import type { Declaration, Filters, NumericRange, RangeKey, Topography, Zone } from '../types'
import { ParishPicker } from './common'

const zoneOptions: Zone[] = ['Rural', 'Urbano', 'Sin dato']
const declarations: Declaration[] = ['Sí', 'No', 'Sin dato']
const topographies: Topography[] = ['Plano', 'Irregular', 'Sin dato']

export function FilterPanel({ filters, setFilters, parishes, sizes, reset, id = 'filtros' }: {
  filters: Filters
  setFilters: (update: Partial<Filters>) => void
  parishes: string[]
  sizes: Record<RangeKey, [number, number]>
  reset: () => void
  id?: string
}) {
  return <aside className="card filter-panel" id={id} aria-labelledby={id + '-title'}>
    <div className="card-heading">
      <h3 id={id + '-title'}><Filter size={17} aria-hidden="true" /> Filtros</h3>
      <button type="button" onClick={reset} className="text-button"><RotateCcw size={13} aria-hidden="true" /> Limpiar filtros</button>
    </div>
    <div className="filter-body">
      <fieldset>
        <legend>Parroquias</legend>
        <p className="field-help">{filters.parishes.length ? filters.parishes.length + ' seleccionadas' : 'Todas incluidas. Puedes elegir varias.'}</p>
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
      {ranges.map(({ key, label, unit }) => {
        const range = filters[key]
        const invalid = invalidRange(range)
        const change = (value: string, index: 0 | 1) => {
          const next: NumericRange = [...range]
          next[index] = value
          setFilters({ [key]: next })
        }
        return <fieldset key={key}>
          <legend>{label} <span>({unit})</span></legend>
          <div className="range-inputs">
            <label><span>Mínimo</span><input aria-label={label + ' mínimo'} type="number" min={0} step="any" inputMode="decimal"
              placeholder={number(sizes[key][0])} value={range[0]} onChange={event => change(event.target.value, 0)} aria-invalid={invalid} /></label>
            <label><span>Máximo</span><input aria-label={label + ' máximo'} type="number" min={0} step="any" inputMode="decimal"
              placeholder={number(sizes[key][1])} value={range[1]} onChange={event => change(event.target.value, 1)} aria-invalid={invalid} /></label>
          </div>
          {invalid && <p className="field-error">El mínimo debe ser igual o menor que el máximo.</p>}
        </fieldset>
      })}
      <div className="filter-checks">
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

export function ActiveFilters({ filters, setFilters }: { filters: Filters; setFilters: (update: Partial<Filters>) => void }) {
  const chips = [
    ...filters.parishes.map(parish => ({ label: parish, remove: () => setFilters({ parishes: toggle(filters.parishes, parish) }) })),
    ...filters.zones.map(zone => ({ label: zone, remove: () => setFilters({ zones: toggle(filters.zones, zone) }) })),
    ...ranges.filter(({ key }) => filters[key].some(value => value !== '')).map(({ key, label, unit }) => ({
      label: label + ' ' + (filters[key][0] === '' ? '0' : number(Number(filters[key][0]))) + ' – ' +
        (filters[key][1] === '' ? 'sin tope' : number(Number(filters[key][1]))) + ' ' + unit,
      remove: () => setFilters({ [key]: ['', ''] }),
    })),
    ...([{ key: 'services', label: 'Servicios' }, { key: 'sewer', label: 'Alcantarillado' }, { key: 'topography', label: 'Topografía' }] as const)
      .filter(({ key }) => filters[key]).map(({ key, label }) => ({ label: label + ' · ' + filters[key], remove: () => setFilters({ [key]: '' }) })),
  ]

  return <div className="active-filters" aria-label="Filtros activos">
    <span>{chips.length ? chips.length + (chips.length === 1 ? ' selección activa' : ' selecciones activas') : 'Sin filtros activos'}</span>
    {chips.map(chip => <button type="button" className="active-chip" key={chip.label} onClick={chip.remove} aria-label={'Quitar filtro ' + chip.label}>
      {chip.label}<X size={13} aria-hidden="true" />
    </button>)}
  </div>
}
