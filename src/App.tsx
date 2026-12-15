import { ArrowRight, ChartNoAxesColumn, Database, GitCompareArrows, House, Layers, Map as MapIcon, MapPin, Mountain, Ruler, Upload, Wallet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { copy, emptyFilters, emptyPreferences, parishStyle, profiles, ranges, rules, type Criterion, type Weights } from './config'
import { applyFilters, describeActiveFilters, toggle, validCandidates } from './analysis/filters'
import { integer, meters, nameOrder, unit, usd } from './analysis/format'
import { describe, findOutliers, summarizeParishes } from './analysis/statistics'
import { rankLands } from './analysis/recommend'
import { initialAnalysis, type AnalysisSelection } from './analysis/regressionFields'
import { importExcel, loadInitial } from './data/import'
import type { Dataset, Filters, Land, Preferences, RangeKey } from './types'
import { ActiveFilters, FilterPanel, RelaxFilters } from './components/FilterPanel'
import { HeroGeography, ParishMap, type Geography } from './components/ParishMap'
import { ParishComparison } from './components/ParishComparison'
import { Charts } from './components/Charts'
import { StatisticalAnalysis } from './components/StatisticalAnalysis'
import { Catalog, SideBySide, type LandActions } from './components/Lands'
import { Recommendations, type ProfileId } from './components/Recommendations'
import { Quality } from './components/Quality'
import { ParishPicker } from './components/common'
import { CompareStarter, Overview, ExploreFindings, LandPicker, ComparisonFindings } from './components/DecisionGuide'
import { SiteAssistant } from './components/SiteAssistant'

const sections = {
  summary: { title: 'Resumen', icon: House, pages: { resumen: 'Resumen' } },
  explore: { title: 'Explorar terrenos', icon: MapIcon, pages: { explorar: 'Listado', mapa: 'Mapa', recomendaciones: 'Mis prioridades' } },
  compare: { title: 'Comparar', icon: GitCompareArrows, pages: { comparacion: 'Terrenos', parroquias: 'Parroquias' } },
  analysis: { title: 'Análisis estadístico', icon: ChartNoAxesColumn, pages: {
    estadisticas: 'Variables y modelo', dispersion: 'Dispersión y forma', 'simulador-regresion': 'Recta y residuos',
    'funcion-costo': 'Costo y superficie 3D', validacion: 'Validación y conclusión', 'entender-precios': 'Precios y servicios',
  } },
} as const
type DashboardView = keyof typeof sections
type Route = { view: DashboardView; pages: Record<DashboardView, string> }
const views = Object.keys(sections) as DashboardView[]
const defaults: Route = { view: 'summary', pages: { summary: 'resumen', explore: 'explorar', compare: 'comparacion', analysis: 'estadisticas' } }
const aliases: Record<string,string> = {
  'panel-explorar': 'explorar', terrenos: 'explorar', 'model-title': 'estadisticas', 'analisis-residuos': 'simulador-regresion', calidad: 'resumen',
}

function fromHash(route: Route, hash: string): Route {
  const id = hash.slice(1) || 'resumen'
  if (id === 'comparar') return { ...route, view: 'compare' }
  const page = Object.hasOwn(aliases, id) ? aliases[id] : id
  const view = views.find(key => Object.hasOwn(sections[key].pages, page))
  return view ? { view, pages: { ...route.pages, [view]: page } } : route
}

function arrows(event: KeyboardEvent<HTMLElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const tabs = Array.from(event.currentTarget.querySelectorAll('a'))
  const index = tabs.indexOf(event.target as HTMLAnchorElement)
  if (index === -1) return
  event.preventDefault()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
    (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
  tabs[next].focus()
}

function Subnav({ route, compared }: { route: Route; compared: number }) {
  const { view, pages } = route
  return <nav className="subnav" aria-label={'Opciones de ' + sections[view].title} onKeyDown={arrows}>
    {Object.entries(sections[view].pages).map(([key,label]) => <a key={key} href={'#' + key}
      aria-current={pages[view] === key ? 'page' : undefined}>{label}{key === 'comparacion' && ' (' + compared + ')'}</a>)}
  </nav>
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

function Hero({ records, geo }: { records: Land[]; geo: Geography | null }) {
  const rural = records.filter(row => row.zone === 'Rural').length
  const urban = records.filter(row => row.zone === 'Urbano').length
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-copy">
      <div className="hero-location"><MapPin size={14} aria-hidden="true" /> AZUAY, ECUADOR</div>
      <h1 id="hero-title">{copy.heroTitle}</h1>
      <p>{copy.heroDescription}</p>
      <div className="hero-action"><a href="#explorar" className="button hero-button"><MapIcon size={17} aria-hidden="true" /> Explorar terrenos <ArrowRight size={17} aria-hidden="true" /></a>
        <span>{copy.heroHelp}</span></div>
    </div>
    <div className="hero-visual">
      {geo && <HeroGeography geo={geo} />}
      <div className="hero-zones" aria-label="Registros filtrados por zona">
        <div><Mountain size={16} aria-hidden="true" /><span>Rurales</span><strong>{integer(rural)}</strong></div>
        <div><House size={16} aria-hidden="true" /><span>Urbanos</span><strong>{integer(urban)}</strong></div>
        {records.length > rural + urban && <small>Sin dato · {integer(records.length - rural - urban)}</small>}
      </div>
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

function Dashboard({ dataset, geo, geoError, route, analysisSelection, updateAnalysis, onNavigate }: {
  dataset: Dataset; geo: Geography | null; geoError: boolean; route: Route
  analysisSelection: AnalysisSelection; updateAnalysis: (change: Partial<AnalysisSelection>) => void; onNavigate: (hash: string) => void
}) {
  const [filters, setFilters] = useState(emptyFilters)
  const [preferences, setPreferences] = useState(emptyPreferences)
  const [profile, setProfile] = useState<ProfileId>('balance')
  const [weights, setWeights] = useState<Weights>(profiles.balance.weights)
  const [compared, setCompared] = useState<string[]>([])
  const { favorites, toggleFavorite } = useFavorites(dataset)
  const parishes = useMemo(() => [...new Set(dataset.records.map(row => row.parish))].sort(nameOrder.compare), [dataset])
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [visitedAnalysis, setVisitedAnalysis] = useState(route.view === 'analysis')
  useEffect(() => { if (route.view === 'analysis') setVisitedAnalysis(true) }, [route.view])
  const pool = useMemo(() => {
    const saved = new Set(favorites)
    return onlyFavorites ? dataset.records.filter(row => saved.has(row.key)) : dataset.records
  }, [dataset, onlyFavorites, favorites])
  const noParish = useMemo(() => applyFilters(pool, { ...filters, parishes: [] }), [pool, filters])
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

  const updateFilters = (part: Partial<Filters>) => setFilters(current => ({ ...current, ...part }))
  const toggleParish = (name: string) => setFilters(current => ({ ...current, parishes: toggle(current.parishes, name) }))
  const reset = () => { setFilters(emptyFilters()); setOnlyFavorites(false) }
  const updatePreferences = (part: Partial<Preferences>) => setPreferences(current => ({ ...current, ...part }))
  const actions: LandActions = {
    favorites, compared, toggleFavorite,
    toggleCompare: key => setCompared(current =>
      current.length >= rules.compareLimit && !current.includes(key) ? current : toggle(current, key)),
  }

  const included = new Set(records.map(row => row.key))
  const selectedRows = compareRows.filter(row => included.has(row.key))
  const excluded = compareRows.filter(row => !included.has(row.key))
  const { view, pages } = route
  const current = pages[view]
  const [panelsOpen, setPanelsOpen] = useState<Record<string, boolean>>({})
  const open = panelsOpen[current] ?? (current === 'explorar' && !window.matchMedia?.('(max-width: 760px)').matches)
  const chooseProfile = (next: Exclude<ProfileId, 'custom'>) => { setProfile(next); setWeights(profiles[next].weights) }
  const changeWeight = (key: Criterion, value: number) => { setProfile('custom'); setWeights(current => ({ ...current, [key]: value })) }
  const shared = { filters, setFilters: updateFilters, reset, onlyFavorites, clearFavorites: () => setOnlyFavorites(false) }
  const filterContext = useMemo(() => describeActiveFilters(filters, onlyFavorites), [filters, onlyFavorites])
  const filtered = filterContext.isFiltered

  return <>
    {view === 'summary' ? <Hero records={records} geo={geo} /> : <>
      <div className="page-heading">
        <h1>{sections[view].title}</h1>
      </div>
      <div className="subnav-bar">
        <Subnav route={route} compared={compared.length} />
      </div>
    </>}
    {(view !== 'summary' || filtered) && <section className="filter-hub card" aria-label="Filtros de todo el dashboard">
      <ActiveFilters {...shared} count={records.length} total={dataset.records.length} open={open}
        onToggle={() => setPanelsOpen(state => ({ ...state, [current]: !open }))} />
      <div hidden={!open}><FilterPanel filters={filters} setFilters={updateFilters} parishes={parishes} sizes={sizes} /></div>
    </section>}
    {!records.length && <RelaxFilters {...shared} all={dataset.records} pool={pool} />}

    <div hidden={view !== 'summary'} id="resumen">
      <Indicators records={records} />
      {records.length > 0 && <Overview groups={summaries} select={name => updateFilters({ parishes: [name] })} />}
      <details className="quality-fold card" id="datos-calidad">
        <summary>Fuente, calidad de los datos y qué verificar antes de comprar</summary>
        <Quality dataset={dataset} />
      </details>
    </div>

    <div id="panel-explorar" hidden={view !== 'explore'}>
      <div hidden={pages.explore !== 'explorar' || !records.length}>
        <ExploreFindings rows={records} actions={actions} />
        <Catalog rows={records} ranking={ranking} actions={actions} flagged={outliers.flagged} repeated={repeated}
          onlyFavorites={onlyFavorites} setOnlyFavorites={setOnlyFavorites} selectionKey={JSON.stringify([filters, onlyFavorites])} />
      </div>
      <div hidden={pages.explore !== 'mapa'}>
        <ParishMap geo={geo} error={geoError} options={parishes} allSummaries={allSummaries} summaries={summaries}
          selected={filters.parishes} toggleParish={toggleParish} />
        <ExploreFindings rows={records} actions={actions} />
        <div className="next-action">
          <span className="next-hint">Explora los anuncios con tu selección actual</span>
          <div className="next-buttons">
            <a className="button" href="#explorar">Ver listado filtrado <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
        </div>
      </div>
      <div hidden={pages.explore !== 'recomendaciones' || !records.length}>
        <Recommendations candidates={candidates} ranking={ranking} weights={weights} profile={profile} preferences={preferences} parishes={parishes} actions={actions}
          setPreferences={updatePreferences} chooseProfile={chooseProfile} changeWeight={changeWeight} />
      </div>
      {compared.length > 0 && <div className="compare-dock-wrap">
        <a className="compare-dock button" href="#comparacion">
          <GitCompareArrows size={17} aria-hidden="true" /> Comparar ({compared.length}/{rules.compareLimit}) <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>}
    </div>

    <div hidden={view !== 'compare'} id="comparar">
      <div hidden={pages.compare !== 'comparacion'}>
        <LandPicker rows={records} selected={selectedRows} excluded={excluded} actions={actions} reset={reset}
          selectMany={keys => setCompared(keys.slice(0, rules.compareLimit))} />
        {selectedRows.length ? <>
          <ComparisonFindings rows={selectedRows} filterContext={filterContext}
            weights={weights} profile={profile} chooseProfile={chooseProfile} changeWeight={changeWeight} />
          <SideBySide rows={selectedRows} toggleCompare={actions.toggleCompare} weights={weights} />
        </> : records.length > 0 && <CompareStarter rows={records}
          selectMany={keys => setCompared(keys.slice(0, rules.compareLimit))} toggleCompare={actions.toggleCompare} />}
      </div>
      <div hidden={pages.compare !== 'parroquias'}>
        <section className="card choose-parishes"><h2>Parroquias de la comparación</h2>
          <p>{filters.parishes.length ? 'Pulsa otro nombre para añadirlo o un nombre marcado para quitarlo.' : 'Se incluyen todas. Elige una o varias para acotar los resultados de todo el dashboard.'}</p>
          <div className="quick-picks" role="group" aria-label="Atajos de parroquias">
            <button type="button" className="button ghost small" onClick={() => {
              const top3 = [...allSummaries].sort((a, b) => b.count - a.count).slice(0, 3).map(g => g.name)
              updateFilters({ parishes: top3 })
            }}>Top 3 con más anuncios</button>
            <button type="button" className="button ghost small" onClick={() => {
              updateFilters({ parishes: parishes.filter(name => parishStyle(name).canton === 'Cuenca') })
            }}>Solo cantón Cuenca</button>
          </div>
          <ParishPicker parishes={parishes} selected={filters.parishes} onToggle={toggleParish}
            onAll={() => updateFilters({ parishes })} onClear={() => updateFilters({ parishes: [] })} name="Parroquias para comparar" />
        </section>
        <ComparisonFindings groups={summaries} filterContext={filterContext}
          weights={weights} profile={profile} chooseProfile={chooseProfile} changeWeight={changeWeight} />
        <ParishComparison groups={summaries} selected={filters.parishes} onToggle={toggleParish} weights={weights} />
      </div>
      {records.length > 0 && <div className="next-action">
        <span className="next-hint">¿Quieres ponderar precio, superficie y servicios?</span>
        <div className="next-buttons">
          <a className="button" href="#recomendaciones">Elegir según mis prioridades <ArrowRight size={17} aria-hidden="true" /></a>
        </div>
      </div>}
    </div>

    <div id="estadisticas" hidden={view !== 'analysis'}>
      <div hidden={pages.analysis === 'entender-precios'} className="analysis-grid">
        <StatisticalAnalysis rows={records} allRows={dataset.records} filterContext={filterContext} rejected={dataset.audit.rejected.length}
          parishes={parishes} duplicateGroups={duplicateGroups}
          selected={filters.parishes} toggleParish={toggleParish} active={visitedAnalysis || view === 'analysis'} page={pages.analysis}
          selection={analysisSelection} update={updateAnalysis} />
      </div>
      <div hidden={pages.analysis !== 'entender-precios'}>
        <Charts rows={records} groups={summaries} outliers={outliers} parishes={parishes} selected={filters.parishes} toggleParish={toggleParish} filterContext={filterContext} />
        <div className="next-action">
          <span className="next-hint">Continúa explorando el análisis</span>
          <div className="next-buttons">
            <a className="button ghost" href="#estadisticas">← Variables y modelo</a>
            <a className="button" href="#explorar">Explorar terrenos <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
        </div>
      </div>
    </div>
    <SiteAssistant
      allRecords={dataset.records}
      records={records}
      summaries={summaries}
      allSummaries={allSummaries}
      ranking={ranking}
      parishes={parishes}
      filterContext={filterContext}
      onApplyFilters={patch => { setOnlyFavorites(false); setFilters({ ...emptyFilters(), ...patch }) }}
      onResetFilters={reset}
      onSelectCompare={keys => setCompared(keys.slice(0, rules.compareLimit))}
      onNavigate={onNavigate}
    />
  </>
}

export default function App() {
  const [initial, setInitial] = useState<Dataset | null>(null)
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [initialError, setInitialError] = useState('')
  const [geo, setGeo] = useState<Geography | null>(null)
  const [geoError, setGeoError] = useState(false)
  const [upload, setUpload] = useState({ active: false, message: '', error: false })
  const [route, setRoute] = useState(() => fromHash(defaults, window.location.hash))
  const [analysisSelection, setAnalysisSelection] = useState(initialAnalysis)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const sync = () => {
      setRoute(current => fromHash(current, window.location.hash))
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  function navigateTo(hash: string) {
    const normalized = hash.startsWith('#') ? hash : `#${hash}`
    const next = fromHash(route, normalized)
    if (window.location.hash !== normalized) window.history.pushState(null, '', normalized)
    setRoute(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function navigate(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
    if (!link || link.hash === '#contenido') return
    const next = fromHash(route, link.hash)
    if (next === route) return
    event.preventDefault()
    if (window.location.hash !== link.hash) window.history.pushState(null, '', link.hash)
    setRoute(next)
    if (!link.closest('.header-nav, .subnav')) document.getElementById('contenido')?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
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
    <header className="app-header" onClick={navigate}>
      <div className="header-inner">
        <a className="brand" href="#resumen"><span className="brand-mark" aria-hidden="true"><span /></span>
          <span><strong>{copy.brand}</strong><small>{copy.subtitle}</small></span>
        </a>
        <nav className="header-nav" aria-label="Secciones del dashboard" onKeyDown={arrows}>
          {views.map(key => {
            const { title, icon: Icon } = sections[key]
            return <a key={key} id={'tab-' + key} href={'#' + route.pages[key]} aria-current={route.view === key ? 'page' : undefined}>
              <Icon size={17} aria-hidden="true" /><span>{title}</span>
            </a>
          })}
        </nav>
        <div className="import-control">
          <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={onFile} />
          <button type="button" className="button ghost import-button" onClick={() => fileInput.current?.click()} disabled={upload.active}>
            <Upload size={16} aria-hidden="true" /> {upload.active ? 'Leyendo…' : 'Cargar Excel'}
          </button>
        </div>
      </div>
    </header>
    <main id="contenido" className="dashboard" tabIndex={-1} onClick={navigate}>
      {upload.message && <div className={'file-status' + (upload.error ? ' is-error' : '')} role={upload.error ? 'alert' : 'status'}>{upload.message}</div>}
      {dataset ? <Dashboard key={dataset.fingerprint} dataset={dataset} geo={geo} geoError={geoError} route={route}
        analysisSelection={analysisSelection} updateAnalysis={change => setAnalysisSelection(current => ({ ...current, ...change }))} onNavigate={navigateTo} />
        : <div className="card initial-status" role={initialError ? 'alert' : 'status'}>{initialError || 'Cargando la base de terrenos…'}</div>}
      <div className="source-row">
        <span><Layers size={15} aria-hidden="true" /> {dataset ? dataset.label + ' · ' + dataset.sheet : 'Base de terrenos'}</span>
        {initial && dataset !== initial && <button type="button" className="text-button" onClick={() => {
          setDataset(initial)
          setUpload({ active: false, message: 'Se restauró la base original.', error: false })
        }}>Restaurar base original</button>}
        <button type="button" className="text-button" onClick={() => {
          setRoute(current => fromHash(current, '#resumen'))
          window.history.pushState(null, '', '#resumen')
          const quality = document.querySelector<HTMLDetailsElement>('#datos-calidad')
          if (quality) { quality.open = true; requestAnimationFrame(() => { quality.querySelector('summary')?.focus(); quality.scrollIntoView() }) }
        }}>Ver calidad de los datos</button>
      </div>
    </main>
    <footer className="app-footer"><div><strong>{copy.brand}</strong><span>Consulta de registros de anuncios en Azuay, Ecuador</span><a href="#contenido">Volver arriba</a></div></footer>
  </>
}
