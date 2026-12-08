import { ArrowDown, ArrowRight, ChartNoAxesColumn, Database, GitCompareArrows, House, Layers, Map as MapIcon, MapPin, Mountain, Ruler, Upload, Wallet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { copy, emptyFilters, emptyPreferences, profiles, ranges, rules, type Criterion, type Weights } from './config'
import { applyFilters, toggle, validCandidates } from './analysis/filters'
import { integer, meters, nameOrder, unit, usd } from './analysis/format'
import { describe, findOutliers, summarizeParishes } from './analysis/statistics'
import { rankLands } from './analysis/recommend'
import { initialAnalysis, type AnalysisSelection } from './analysis/regressionFields'
import { importExcel, loadInitial } from './data/import'
import type { Dataset, Filters, Land, Preferences, RangeKey } from './types'
import { ActiveFilters, FilterPanel } from './components/FilterPanel'
import { HeroGeography, ParishMap, type Geography } from './components/ParishMap'
import { ParishComparison } from './components/ParishComparison'
import { Charts } from './components/Charts'
import { StatisticalAnalysis } from './components/StatisticalAnalysis'
import { Catalog, SideBySide, type LandActions } from './components/Lands'
import { Recommendations, type ProfileId } from './components/Recommendations'
import { Quality } from './components/Quality'
import { Empty } from './components/common'

const panels = { explore: 'panel-explorar', analysis: 'estadisticas' } as const
type DashboardView = keyof typeof panels

function viewFromHash(): DashboardView {
  return ['#estadisticas', '#entender-precios', '#model-title', '#simulador-regresion', '#funcion-costo', '#analisis-residuos', '#validacion'].includes(window.location.hash)
    ? 'analysis' : 'explore'
}

function DashboardTabs({ current, onChange }: { current: DashboardView; onChange: (view: DashboardView) => void }) {
  const explore = useRef<HTMLButtonElement>(null)
  const analysis = useRef<HTMLButtonElement>(null)
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next = event.key === 'Home' ? 'explore' : event.key === 'End' ? 'analysis'
      : current === 'explore' ? 'analysis' : 'explore'
    onChange(next)
    const button = next === 'explore' ? explore : analysis
    button.current?.focus()
  }

  return <div className="dashboard-tabs" role="tablist" aria-label="Vistas del dashboard">
    <button type="button" ref={explore} id="tab-explore" role="tab" tabIndex={current === 'explore' ? 0 : -1}
      aria-selected={current === 'explore'} aria-controls={panels.explore} onClick={() => onChange('explore')} onKeyDown={onKeyDown}>
      <MapIcon size={17} aria-hidden="true" /> Explorador
    </button>
    <button type="button" ref={analysis} id="tab-analysis" role="tab" tabIndex={current === 'analysis' ? 0 : -1}
      aria-selected={current === 'analysis'} aria-controls={panels.analysis} onClick={() => onChange('analysis')} onKeyDown={onKeyDown}>
      <ChartNoAxesColumn size={17} aria-hidden="true" /> Análisis estadístico
    </button>
  </div>
}

function Indicators({ records }: { records: Land[] }) {
  const items = [
    { icon: Database, color: 'mint', label: 'Registros encontrados', value: integer(records.length), help: 'Filas que coinciden con los filtros', test: 'record-count' },
    { icon: Wallet, color: 'sun', label: 'Precio mediano', value: usd(describe(records.map(row => row.price)).median), help: 'Punto medio de los precios ordenados', test: 'median-price' },
    { icon: Ruler, color: 'sky', label: 'Superficie mediana', value: meters(describe(records.map(row => row.area)).median), help: 'Punto medio de las superficies ordenadas', test: 'median-area' },
    { icon: ChartNoAxesColumn, color: 'violet', label: 'Precio mediano por m²', value: unit(describe(records.map(row => row.unitPrice)).median), help: 'Punto medio del costo por m² de cada registro', test: 'median-unit' },
  ]
  return <div className="kpi-grid" aria-label="Indicadores de los registros filtrados">
    {items.map(({ icon: Icon, color, label, value, help, test }) => <article className="card kpi" key={label}>
      <div className="kpi-caption"><span className={'icon-tile ' + color}><Icon size={17} aria-hidden="true" /></span><h2>{label}</h2></div>
      <strong data-testid={test}>{value}</strong>
      <p>{help}</p>
    </article>)}
  </div>
}

function Hero({ dataset, geo, openMap }: { dataset: Dataset | null; geo: Geography | null; openMap: () => void }) {
  const records = dataset?.records ?? []
  const rural = records.filter(row => row.zone === 'Rural').length
  const urban = records.filter(row => row.zone === 'Urbano').length
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-copy">
      <div className="hero-location"><MapPin size={14} aria-hidden="true" /> AZUAY, ECUADOR</div>
      <h1 id="hero-title">{copy.heroTitle}</h1>
      <p>{copy.heroDescription}</p>
      <div className="hero-action"><a href="#explorar" className="button hero-button" onClick={openMap}><MapIcon size={17} aria-hidden="true" /> Explorar el mapa <ArrowRight size={17} aria-hidden="true" /></a>
        <span>{copy.heroHelp}</span></div>
    </div>
    <div className="hero-visual">
      {geo && <HeroGeography geo={geo} />}
      {dataset && <div className="hero-zones" aria-label="Registros de toda la base por zona">
        <div><Mountain size={16} aria-hidden="true" /><span>Rurales</span><strong>{integer(rural)}</strong></div>
        <div><House size={16} aria-hidden="true" /><span>Urbanos</span><strong>{integer(urban)}</strong></div>
      </div>}
    </div>
  </section>
}

function useFavorites(dataset: Dataset) {
  const storageKey = 'terrenos-azuay-favoritos-' + dataset.fingerprint
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      if (!Array.isArray(stored)) return []
      const keys = new Set(dataset.records.map(row => row.key))
      return [...new Set(stored.filter((value): value is string => typeof value === 'string' && keys.has(value)))]
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(favorites))
    } catch {
      // Favorites remain available for the current visit if browser storage is unavailable.
    }
  }, [favorites, storageKey])
  return { favorites, toggleFavorite: (key: string) => setFavorites(current => toggle(current, key)) }
}

function Dashboard({ dataset, geo, geoError, view, chooseView, analysisSelection, updateAnalysis }: {
  dataset: Dataset; geo: Geography | null; geoError: boolean; view: DashboardView; chooseView: (view: DashboardView) => void
  analysisSelection: AnalysisSelection; updateAnalysis: (change: Partial<AnalysisSelection>) => void
}) {
  const [filters, setFilters] = useState(emptyFilters)
  const [preferences, setPreferences] = useState(emptyPreferences)
  const [profile, setProfile] = useState<ProfileId>('balance')
  const [weights, setWeights] = useState<Weights>(profiles.balance.weights)
  const [compared, setCompared] = useState<string[]>([])
  const { favorites, toggleFavorite } = useFavorites(dataset)
  const parishes = useMemo(() => [...new Set(dataset.records.map(row => row.parish))].sort(nameOrder.compare), [dataset])
  const noParish = useMemo(() => applyFilters(dataset.records, { ...filters, parishes: [] }), [dataset, filters])
  const records = useMemo(() => filters.parishes.length ? noParish.filter(row => filters.parishes.includes(row.parish)) : noParish, [noParish, filters.parishes])
  const comparisonParishes = parishes.filter(name => !filters.parishes.length || filters.parishes.includes(name))
  const allSummaries = useMemo(() => summarizeParishes(noParish, parishes), [noParish, parishes])
  const summaries = allSummaries.filter(group => comparisonParishes.includes(group.name))
  const outliers = useMemo(() => findOutliers(dataset.records), [dataset])
  const sizes = useMemo(() => Object.fromEntries(ranges.map(({ key }) => {
    const info = describe(dataset.records.map(row => row[key]))
    return [key, [info.min ?? 0, info.max ?? 0]]
  })) as Record<RangeKey, [number, number]>, [dataset])
  const candidates = useMemo(() => validCandidates(records, preferences), [records, preferences])
  const ranking = useMemo(() => rankLands(candidates, weights), [candidates, weights])
  const duplicateGroups = useMemo(() => [...dataset.audit.repeatedIds, ...dataset.audit.repeatedLinks].map(group => group.rows), [dataset])
  const repeated = useMemo(() => new Set(duplicateGroups.flat()), [duplicateGroups])
  const recordByKey = useMemo(() => new Map(dataset.records.map(row => [row.key, row])), [dataset])
  const compareRows = compared.flatMap(key => recordByKey.get(key) ?? [])
  const analyzing = view === 'analysis'

  const updateFilters = (part: Partial<Filters>) => setFilters(current => ({ ...current, ...part }))
  const toggleParish = (name: string) => setFilters(current => ({ ...current, parishes: toggle(current.parishes, name) }))
  const reset = () => setFilters(emptyFilters())
  const updatePreferences = (part: Partial<Preferences>) => setPreferences(current => ({ ...current, ...part }))
  const actions: LandActions = {
    favorites, compared, toggleFavorite,
    toggleCompare: key => setCompared(current =>
      current.length >= rules.compareLimit && !current.includes(key) ? current : toggle(current, key)),
  }

  return <>
    <DashboardTabs current={view} onChange={chooseView} />
    <Indicators records={records} />
    <ActiveFilters filters={filters} setFilters={updateFilters} />
    <div id={panels.explore} role="tabpanel" aria-labelledby="tab-explore" hidden={analyzing}>
      <section id="explorar" className="explore-section" aria-label="Mapa y filtros">
        <div className="explore-grid">
          <FilterPanel filters={filters} setFilters={updateFilters} parishes={parishes} sizes={sizes} reset={reset} />
          <ParishMap geo={geo} error={geoError} options={parishes} allSummaries={allSummaries} summaries={summaries}
            selected={filters.parishes} toggleParish={toggleParish} />
        </div>
        {records.length === 0 && <div className="card zero-results"><Empty action={<button type="button" className="button ghost" onClick={reset}>Limpiar filtros</button>} /></div>}
      </section>
      <ParishComparison groups={summaries} selected={filters.parishes} onToggle={toggleParish} />
      <Recommendations candidates={candidates} ranking={ranking} weights={weights} profile={profile} preferences={preferences} parishes={parishes} actions={actions}
        setPreferences={updatePreferences}
        chooseProfile={next => { setProfile(next); setWeights(profiles[next].weights) }}
        changeWeight={(key: Criterion, value: number) => { setProfile('custom'); setWeights(current => ({ ...current, [key]: value })) }} />
      <Catalog rows={records} ranking={ranking} actions={actions} flagged={outliers.flagged} repeated={repeated} selectionKey={JSON.stringify(filters)} />
      <SideBySide rows={compareRows} toggleCompare={actions.toggleCompare} />
      <Quality dataset={dataset} />
      {compared.length > 0 && <a className="compare-dock button" href="#comparacion">
        <GitCompareArrows size={17} aria-hidden="true" /> Comparar ({compared.length}/{rules.compareLimit}) <ArrowDown size={17} aria-hidden="true" />
      </a>}
    </div>
    <div id={panels.analysis} role="tabpanel" aria-labelledby="tab-analysis" hidden={!analyzing}>
      <div className="explore-grid analysis-grid">
        <FilterPanel id="filtros-estadisticos" filters={filters} setFilters={updateFilters} parishes={parishes} sizes={sizes} reset={reset} />
        <StatisticalAnalysis rows={records} rejected={dataset.audit.rejected.length} parishes={parishes} duplicateGroups={duplicateGroups}
          selected={filters.parishes} toggleParish={toggleParish} active={analyzing} selection={analysisSelection} update={updateAnalysis} />
      </div>
      <Charts rows={records} groups={summaries} outliers={outliers} parishes={parishes} selected={filters.parishes} toggleParish={toggleParish} />
    </div>
  </>
}

export default function App() {
  const [initial, setInitial] = useState<Dataset | null>(null)
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [initialError, setInitialError] = useState('')
  const [geo, setGeo] = useState<Geography | null>(null)
  const [geoError, setGeoError] = useState(false)
  const [upload, setUpload] = useState({ active: false, message: '', error: false })
  const [view, setView] = useState<DashboardView>(viewFromHash)
  const [analysisSelection, setAnalysisSelection] = useState(initialAnalysis)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const sync = () => setView(viewFromHash())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  function chooseView(next: DashboardView) {
    setView(next)
    window.history.replaceState(window.history.state, '', next === 'analysis' ? '#estadisticas' : '#explorar')
  }

  useEffect(() => {
    const controller = new AbortController()
    loadInitial(controller.signal).then(value => {
      if (controller.signal.aborted) return
      setInitial(value)
      setDataset(current => current ?? value)
    }).catch(error => {
      if (!controller.signal.aborted) setInitialError(error instanceof Error ? error.message : 'No se pudo abrir la base inicial.')
    })
    fetch(import.meta.env.BASE_URL + 'data/geografia.json', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('No se encontró la cartografía.')
        return response.json() as Promise<Geography>
      }).then(value => {
        if (!controller.signal.aborted) setGeo(value)
      }).catch(() => {
        if (!controller.signal.aborted) setGeoError(true)
      })
    return () => controller.abort()
  }, [])

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUpload({ active: true, message: 'Leyendo el Excel…', error: false })
    try {
      const result = await importExcel(file)
      setDataset(result)
      setUpload({ active: false, error: false, message: 'Base actualizada. ' + integer(result.records.length) + ' registros listos para analizar.' })
    } catch (error) {
      setUpload({ active: false, error: true, message: error instanceof Error ? error.message : 'No se pudo cargar el Excel.' })
    }
  }

  return <>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    <header className="app-header">
      <div className="header-inner">
        <a className="brand" href="#contenido"><span className="brand-mark" aria-hidden="true"><span /></span>
          <span><strong>{copy.brand}</strong><small>{copy.subtitle}</small></span>
        </a>
        <nav className="header-nav" aria-label="Secciones del dashboard">
          <a href="#explorar" onClick={() => setView('explore')}>Explorar</a><a href="#parroquias" onClick={() => setView('explore')}>Parroquias</a>
          <a href="#estadisticas" onClick={() => setView('analysis')} aria-current={view === 'analysis' ? 'location' : undefined}>Estadísticas</a>
          <a href="#recomendaciones" onClick={() => setView('explore')}>Recomendaciones</a>
        </nav>
        <div className="import-control">
          <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={onFile} />
          <button type="button" className="button ghost import-button" onClick={() => fileInput.current?.click()} disabled={upload.active}>
            <Upload size={16} aria-hidden="true" /> {upload.active ? 'Leyendo…' : 'Cargar Excel'}
          </button>
        </div>
      </div>
    </header>
    <main id="contenido" className="dashboard">
      <Hero dataset={dataset} geo={geo} openMap={() => setView('explore')} />
      <div className="source-row">
        <span><Layers size={15} aria-hidden="true" /> {dataset ? dataset.label + ' · ' + dataset.sheet : 'Base de terrenos'}</span>
        {initial && dataset !== initial && <button type="button" className="text-button" onClick={() => {
          setDataset(initial)
          setUpload({ active: false, message: 'Se restauró la base original.', error: false })
        }}>Restaurar base original</button>}
        <a href="#calidad" className="text-button" onClick={() => setView('explore')}>Ver calidad de los datos</a>
      </div>
      {upload.message && <div className={'file-status' + (upload.error ? ' is-error' : '')} role={upload.error ? 'alert' : 'status'}>{upload.message}</div>}
      {dataset ? <Dashboard key={dataset.fingerprint} dataset={dataset} geo={geo} geoError={geoError} view={view} chooseView={chooseView}
        analysisSelection={analysisSelection} updateAnalysis={change => setAnalysisSelection(current => ({ ...current, ...change }))} />
        : <div className="card initial-status" role={initialError ? 'alert' : 'status'}>{initialError || 'Cargando la base de terrenos…'}</div>}
    </main>
    <footer className="app-footer"><div><strong>{copy.brand}</strong><span>Consulta de registros de anuncios en Azuay, Ecuador</span><a href="#contenido">Volver arriba</a></div></footer>
  </>
}
