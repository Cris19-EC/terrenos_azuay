import { ArrowDownRight, ArrowUpRight, Equal, Scale, SlidersHorizontal, Sparkles, Target } from 'lucide-react'
import { useMemo } from 'react'
import { copy, criteria, profiles, rules, weightLabels, type Criterion, type Weights } from '../config'
import { toggle } from '../analysis/filters'
import { integer, meters, number, percent, unit, usd } from '../analysis/format'
import { bestUnitFirst, cheapestFirst, efficientLands, normalizedWeights, rankLands, type RankedLand } from '../analysis/recommend'
import { describe } from '../analysis/statistics'
import type { Land, Preferences } from '../types'
import { DataTable, Details, Empty, Location, ParishPicker, SectionTitle } from './common'
import { LandButtons, LandFeatures, LandSpecs, ListingLink, type LandActions } from './Lands'

export type ProfileId = keyof typeof profiles | 'custom'

function WeightBreakdown({ ranked, fractions }: { ranked: RankedLand; fractions: Weights }) {
  return <DataTable rows={criteria} keyOfRow={key => key} label={'Desglose de puntos de ID ' + ranked.land.id} columns={[
    { label: 'Criterio', render: key => weightLabels[key] },
    { label: 'Peso efectivo', render: key => percent(fractions[key]) },
    { label: 'Puntos', render: key => number(ranked.points[key]) },
  ]} />
}

function Delta({ position, baseline }: { position: number | null; baseline?: number | null }) {
  if (position === null || baseline == null) return <span>—</span>
  const delta = baseline - position
  return <span className={'rank-delta ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '')}>
    {delta > 0 ? <ArrowUpRight size={14} aria-hidden="true" /> : delta < 0 ? <ArrowDownRight size={14} aria-hidden="true" /> : <Equal size={14} aria-hidden="true" />}
    {delta === 0 ? 'Igual' : (delta > 0 ? 'Sube ' : 'Baja ') + Math.abs(delta)}
  </span>
}

function explain(land: Land, cohort: { price: number | null; area: number | null; unit: number | null }, size: number) {
  const positive: string[] = []
  const tradeoffs: string[] = []
  if (size > 1 && cohort.price !== null && cohort.area !== null && cohort.unit !== null) {
    if (land.price < cohort.price) positive.push(usd(land.price) + ' frente a una mediana de ' + usd(cohort.price))
    if (land.area > cohort.area) positive.push(meters(land.area) + ' frente a una mediana de ' + meters(cohort.area))
    if (land.unitPrice < cohort.unit) positive.push(unit(land.unitPrice) + ' frente a una mediana de ' + unit(cohort.unit))
    if (land.price > cohort.price) tradeoffs.push('Precio total superior a la mediana de ' + usd(cohort.price) + '.')
    if (land.area < cohort.area) tradeoffs.push('Superficie inferior a la mediana de ' + meters(cohort.area) + '.')
    if (land.unitPrice > cohort.unit) tradeoffs.push('Precio por m² superior a la mediana de ' + unit(cohort.unit) + '.')
  }
  if (!positive.length) {
    positive.push(usd(land.price) + ' por ' + meters(land.area) + ' (' + unit(land.unitPrice) + ')')
  }
  if (land.services !== 'Sí') tradeoffs.push(land.services === 'No' ? 'La base indica que no tiene servicios básicos.' : 'Servicios básicos sin dato.')
  if (land.sewer !== 'Sí') tradeoffs.push(land.sewer === 'No' ? 'La base indica que no tiene alcantarillado.' : 'Alcantarillado sin dato.')
  if (land.topography !== 'Plano') tradeoffs.push('Topografía ' + (land.topography === 'Sin dato' ? 'sin dato.' : 'irregular declarada.'))
  if (!tradeoffs.length) tradeoffs.push('Confirma en el anuncio y en la visita los ' + meters(land.area) + ' y los servicios declarados.')
  return { positive, tradeoffs }
}

export function Recommendations({ candidates, ranking, weights, profile, preferences, parishes, setPreferences, changeWeight, chooseProfile, actions }: {
  candidates: Land[]; ranking: RankedLand[]; weights: Weights; profile: ProfileId; preferences: Preferences; parishes: string[]
  setPreferences: (update: Partial<Preferences>) => void; changeWeight: (key: Criterion, value: number) => void
  chooseProfile: (profile: Exclude<ProfileId, 'custom'>) => void; actions: LandActions
}) {
  const fractions = normalizedWeights(weights)
  const total = criteria.reduce((sum, key) => sum + weights[key], 0)
  const base = useMemo(() => new Map(rankLands(candidates, profiles.balance.weights)
    .map(row => [row.land.key, row.position])), [candidates])
  const frontier = useMemo(() => efficientLands(candidates), [candidates])
  const byKey = new Map(ranking.map(row => [row.land.key, row]))
  const cohort = {
    price: describe(candidates.map(row => row.price)).median,
    area: describe(candidates.map(row => row.area)).median,
    unit: describe(candidates.map(row => row.unitPrice)).median,
  }
  const options = new Map<string, { land: Land; labels: string[] }>()

  function add(land: Land | undefined, label: string) {
    if (!land) return
    const existing = options.get(land.key) ?? { land, labels: [] }
    existing.labels.push(label)
    options.set(land.key, existing)
  }

  if (candidates.length === 1) add(candidates[0], 'Única opción que cumple')
  if (candidates.length > 1) {
    if (total > 0) add(ranking[0]?.land, 'Mejor puntuación según tus criterios')
    add([...candidates].sort(cheapestFirst)[0], 'Menor precio total')
    add([...candidates].sort(bestUnitFirst)[0], 'Menor precio por m²')
  }

  return <section id="recomendaciones" aria-labelledby="recommend-title" className="dashboard-section">
    <SectionTitle id="recommend-title" eyebrow="Ayuda para decidir" title={copy.recommendTitle}
      description="Define qué debe cumplir el terreno y luego ajusta qué tan importante es cada característica para ti." />
    <div className="recommend-controls">
      <div className="card criteria-panel">
        <h3><Target size={19} aria-hidden="true" /> Requisitos obligatorios</h3>
        <p>Se aplican a los resultados de los filtros generales.</p>
        <div className="range-inputs">
          <label>Presupuesto máximo (USD)<input value={preferences.maxPrice} placeholder="Sin tope" type="number" min={0} step="any"
            onChange={event => setPreferences({ maxPrice: event.target.value })} /></label>
          <label>Superficie mínima (m²)<input value={preferences.minArea} placeholder="Sin mínimo" type="number" min={0} step="any"
            onChange={event => setPreferences({ minArea: event.target.value })} /></label>
        </div>
        <fieldset className="recommend-parishes"><legend>Parroquias aceptables</legend>
          <p className="field-help">Sin selección se aceptan todas las que pasaron los filtros generales.</p>
          <ParishPicker parishes={parishes} selected={preferences.parishes} name="Parroquias aceptables"
            onToggle={parish => setPreferences({ parishes: toggle(preferences.parishes, parish) })}
            onAll={() => setPreferences({ parishes: parishes })} onClear={() => setPreferences({ parishes: [] })} />
        </fieldset>
        <div className="requirements">
          <label><input type="checkbox" checked={preferences.services} onChange={event => setPreferences({ services: event.target.checked })} /> Exigir servicios básicos</label>
          <label><input type="checkbox" checked={preferences.sewer} onChange={event => setPreferences({ sewer: event.target.checked })} /> Exigir alcantarillado</label>
          <label><input type="checkbox" checked={preferences.flat} onChange={event => setPreferences({ flat: event.target.checked })} /> Exigir topografía plana</label>
        </div>
      </div>
      <div className="card criteria-panel weight-panel">
        <h3><SlidersHorizontal size={19} aria-hidden="true" /> Tus prioridades</h3>
        <p>Elige un perfil y ajusta sus pesos si lo necesitas.</p>
        <div className="profile-pills" role="group" aria-label="Perfiles de recomendación">
          {(Object.keys(profiles) as Exclude<ProfileId, 'custom'>[]).map(key => <button type="button" className="button ghost small"
            key={key} aria-pressed={profile === key} onClick={() => chooseProfile(key)}>{profiles[key].label}</button>)}
          {profile === 'custom' && <span className="custom-tag">Personalizado</span>}
        </div>
        <div className="weight-list">
          {criteria.map(key => <label key={key} className="weight-control">
            <span>{weightLabels[key]}</span>
            <input aria-label={'Peso de ' + weightLabels[key]} type="range" min={0} max={100} value={weights[key]}
              onChange={event => changeWeight(key, Number(event.target.value))} />
            <output title={'Peso ingresado: ' + weights[key]}>{percent(fractions[key])}</output>
          </label>)}
        </div>
        {total === 0 && <p className="field-error">Dale peso a al menos un criterio para obtener puntuaciones.</p>}
        <Details title="Cómo se calcula el puntaje">
          <p><strong>Puntaje = Σ (peso efectivo × puntos del criterio)</strong>. Cada criterio vale de 0 a 100 antes de ponderar. El peso efectivo es el peso ingresado dividido entre la suma de pesos.</p>
          <p>En precio, precio por m² y superficie, se toma el rango entre los percentiles {rules.winsorLow * 100} y {rules.winsorHigh * 100} de los candidatos. Los valores fuera del rango reciben el valor del extremo más cercano. Se favorecen precios bajos y superficies grandes. Un rango sin variación da 50 puntos al criterio.</p>
          <p>Las características declaradas que cumplen dan 100 puntos al criterio. Las demás dan 0. Los empates a dos decimales se resuelven por menor precio, menor USD/m², mayor superficie, ID y fila del Excel.</p>
          <p>El puntaje depende de tus requisitos y preferencias. La decisión final corresponde a quien compra.</p>
        </Details>
      </div>
    </div>
    <div className="result-heading">
      <h3><Sparkles size={21} aria-hidden="true" /> Opciones destacadas</h3>
      <span data-testid="candidate-count" role="status">{integer(candidates.length)} {candidates.length === 1 ? 'registro cumple' : 'registros cumplen'}</span>
    </div>
    {!candidates.length ? <div className="card"><Empty title="Ningún registro cumple los requisitos."
      description="Prueba aumentar el presupuesto, reducir la superficie mínima o ampliar las parroquias aceptables." /></div> :
      <div className="recommend-grid">
        {Array.from(options.values()).map(({ land, labels }) => {
          const ranked = byKey.get(land.key)
          const reasons = explain(land, cohort, candidates.length)
          return <article key={land.key} className="card recommendation" data-testid="recommend-card" data-parish={land.parish} data-id={land.id}>
            <div className="recommend-labels">{labels.map(label => <span key={label}>{label}</span>)}</div>
            <div className="recommend-top">
              <div><span className="record-id">ID {land.id} · {land.zone}</span><h3>{usd(land.price)}</h3><Location parish={land.parish} /></div>
              {ranked?.score != null && candidates.length > 1 && <div className="score-badge"><strong>{number(ranked.score)}</strong><small>de 100</small></div>}
            </div>
            <LandSpecs row={land} />
            <LandFeatures row={land} />
            <p className="recommend-reason"><strong>{candidates.length > 1 ? 'A favor' : 'Datos de la opción'}</strong> {reasons.positive.join(' · ')}.</p>
            <p className="recommend-reason"><strong>Por revisar</strong> {reasons.tradeoffs.join(' ')}</p>
            {ranked?.score != null && candidates.length > 1 && <Details title="Ver desglose de puntos">
              <WeightBreakdown ranked={ranked} fractions={fractions} />
            </Details>}
            <div className="recommend-link"><ListingLink row={land} /></div>
            <LandButtons row={land} actions={actions} />
          </article>
        })}
      </div>}
    {candidates.length > 0 && <div className="card rankings">
      {candidates.length > 1 && <Details title="Ver posiciones y comparar con el perfil Equilibrado">
        <p>Los cambios de posición se calculan sobre estos mismos candidatos. Así puedes ver qué efecto tienen los pesos.</p>
        <DataTable rows={ranking} paginate label="Posiciones y cambio de ranking" keyOfRow={row => row.land.key} columns={[
          { label: 'Posición', render: row => number(row.position) }, { label: 'ID', render: row => row.land.id },
          { label: 'Parroquia', render: row => row.land.parish }, { label: 'Puntaje', render: row => number(row.score) },
          { label: 'Vs. Equilibrado', render: row => <Delta position={row.position} baseline={base.get(row.land.key)} /> },
          { label: 'Puntos por criterio', render: row => row.score === null ? '—' : <Details title="Desglose">
            <WeightBreakdown ranked={row} fractions={fractions} />
          </Details> },
        ]} />
      </Details>}
      <Details title={'Terrenos eficientes en precio y superficie (' + frontier.length + ')'}>
        <div className="frontier-intro"><Scale size={18} aria-hidden="true" /><p>Cada registro de esta lista se compara con candidatos de su misma zona declarada.
          Entre ellos no aparece otro que tenga un precio total estrictamente más bajo y al mismo tiempo una superficie estrictamente mayor.</p></div>
        <DataTable rows={frontier} paginate label="Terrenos eficientes" keyOfRow={row => row.key} columns={[
          { label: 'ID', render: row => row.id }, { label: 'Parroquia', render: row => row.parish }, { label: 'Zona', render: row => row.zone },
          { label: 'Precio', render: row => usd(row.price) }, { label: 'Superficie', render: row => meters(row.area) },
          { label: 'Precio por m²', render: row => unit(row.unitPrice) }, { label: 'Anuncio', render: row => <ListingLink row={row} /> },
        ]} />
      </Details>
    </div>}
  </section>
}
