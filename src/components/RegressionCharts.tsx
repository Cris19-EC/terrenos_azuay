import { scaleLinear } from 'd3-scale'
import { useId, useMemo, useState, type ReactNode } from 'react'
import type { FilterContext } from '../analysis/filters'
import { compact, integer, number, percent, statistic } from '../analysis/format'
import { fitRegression, lossAt, pearsonDescription, termValue, type Fit, type Pearson, type PredictionValidation, type Term } from '../analysis/regression'
import { isNumeric, modelFields, modelRules, numericFields, numericLabel, type NumericField } from '../analysis/regressionFields'
import { dispersion, quantile, sorted } from '../analysis/statistics'
import { parishStyle } from '../config'
import type { Land } from '../types'
import { ChartConclusion, DataTable, Details, ParishPicker } from './common'
import { skewLabel } from './DispersionPanel'
import { LossSurfacePlot } from './LossSurfacePlot'

const tickLabel = (value: number) => Math.abs(value) >= 1000 && Math.abs(value) < 1e9
  ? (value < 0 ? '−' : '') + compact(Math.abs(value)) : statistic(value)

const width = 620
const height = 280
const bounds = { left: 78, right: 601, top: 14, bottom: 226 }
const gridSteps = modelRules.lossSteps
const middle = gridSteps / 2
const steps = Array.from({ length: gridSteps + 1 }, (_, i) => (i - middle) / middle)
type Scale = ReturnType<typeof scaleLinear<number, number>>
type Position = [number, number]
type Trial = { intercept: number; slope: number; interceptDelta: number; slopeDelta: number; emc: number }
const optimalPosition: Position = [middle, middle]
const coefficients = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 4 })

const parameter = (value: number) => value !== 0 && (Math.abs(value) < 0.0001 || Math.abs(value) >= 1e9)
  ? statistic(value) : coefficients.format(value)

export function linearEquation(intercept: number, slope: number) {
  return `Ŷ = ${parameter(intercept)} ${slope < 0 ? '−' : '+'} ${parameter(Math.abs(slope))} × X`
}

export function coefficientUnit(fit: Fit, term: Term) {
  const unit = numericFields[fit.target].unit
  return isNumeric(term.field) ? `${unit} por ${numericFields[term.field].unit}` : unit
}

export function describeCoefficient(fit: Fit, term: Term) {
  const target = numericFields[fit.target]
  const subject = `«${target.label}»`
  const fixed = fit.terms.length > 1 ? ', con las demás explicativas fijas' : ''
  const difference = `${statistic(Math.abs(term.coefficient))} ${target.unit} ${term.coefficient > 0 ? 'más' : 'menos'}`
  if (term.coefficient === 0) return `«${term.label}» tiene un efecto estimado de 0 ${target.unit}${fixed}.`
  if (isNumeric(term.field)) {
    return `Por cada ${numericFields[term.field].unit} adicional de «${term.label}», el modelo estima ${difference} de ${subject}${fixed}.`
  }
  const reference = fit.references.find(item => item.field === term.field)?.level
  const baseline = reference === undefined ? 'la categoría de referencia' : `«${reference}»`
  return `Para «${term.label}», el modelo estima ${difference} de ${subject} frente a ${baseline}${fixed}.`
}

function Figure({ title, help, children, wide, id }: { title: string; help: string; children: ReactNode; wide?: boolean; id?: string }) {
  return <figure id={id} className={'card chart-card model-figure' + (wide ? ' model-figure-wide' : '')}>
    <figcaption><h3>{title}</h3><p>{help}</p></figcaption>
    {children}
  </figure>
}

function Plot({ label, x, y, xLabel, yLabel, children, formatX = tickLabel }: {
  label: string; x: Scale; y: Scale; xLabel: string; yLabel: string; children: ReactNode; formatX?: (value: number) => string
}) {
  const clipId = useId()
  const { left, right, top, bottom } = bounds
  const ticks = x.ticks(5)
  return <div className="chart-scroll model-scroll" tabIndex={0} role="region" aria-label={label}>
    <svg className="data-chart model-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <defs>
        <clipPath id={clipId}>
          <rect x={left} y={top} width={right - left} height={bottom - top} />
        </clipPath>
      </defs>
      {ticks.map(tick => <g key={tick}>
        <line className="chart-gridline" x1={x(tick)} x2={x(tick)} y1={top} y2={bottom} />
        <text className="axis-label" x={x(tick)} y={bottom + 20} textAnchor="middle">{formatX(tick)}</text>
      </g>)}
      {y.ticks(5).map(tick => <g key={tick}>
        <line className="chart-gridline" x1={left} x2={right} y1={y(tick)} y2={y(tick)} />
        <text className="axis-label" x={left - 7} y={y(tick) + 4} textAnchor="end">{tickLabel(tick)}</text>
      </g>)}
      <path className="model-axis" d={`M ${left} ${top} V ${bottom} H ${right}`} />
      <text className="axis-title" x={(left + right) / 2} y={height - 10} textAnchor="middle">{xLabel}</text>
      <text className="axis-title" transform={`translate(15 ${(bottom + top) / 2}) rotate(-90)`} textAnchor="middle">{yLabel}</text>
      <g clipPath={`url(#${clipId})`}>{children}</g>
    </svg>
  </div>
}

type ChartPoint = { row: Land; x: number; y: number }

function scatterScale(values: number[], range: [number, number], nonNegative = false) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const padding = (max - min || Math.max(Math.abs(max), 1)) * 0.06
  const low = nonNegative && min >= 0 ? Math.max(0, min - padding) : min - padding
  return scaleLinear([low, max + padding], range).nice(5)
}

function FitScatter({ fit, term, trial }: { fit: Fit; term?: Term; trial?: Trial }) {
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [central, setCentral] = useState(false)
  const target = numericFields[fit.target]
  const categorical = Boolean(term && !isNumeric(term.field))
  const partial = fit.terms.length > 1 || fit.references.length > 0
  const points: ChartPoint[] = fit.points.map(({ row, observed, fitted }) => {
    if (!term) return { row, x: fitted, y: observed }
    const value = termValue(row, term)
    const expected = fit.mean + term.coefficient * (value - term.mean)
    return { row, x: value, y: partial ? observed - fitted + expected : observed }
  })
  const canZoom = !categorical && points.length >= 20
  const xLimit = canZoom && central ? (quantile(sorted(points.map(p => p.x)), 0.9) ?? Infinity) : Infinity
  const yLimit = canZoom && central ? (quantile(sorted(points.map(p => p.y)), 0.9) ?? Infinity) : Infinity
  const visible = central && canZoom ? points.filter(p => p.x <= xLimit && p.y <= yLimit) : points
  const shown = visible.length >= 2 ? visible : points

  const xValues = shown.map(point => point.x)
  const yValues = shown.map(point => point.y)
  const allX = points.map(point => point.x)
  const nonNegative = !partial && (!term || isNumeric(term.field))
  const extremes = [Math.min(...allX), Math.max(...allX)]
  const joint = [...xValues, ...yValues]
  const lineX = term ? extremes : [Math.min(...joint), Math.max(...joint)]
  const lineValues = term ? lineX.map(value => fit.mean + term.coefficient * (value - term.mean)) : lineX
  const trialLine = trial && [0, 1].map(i => lineValues[i] + trial.interceptDelta + trial.slopeDelta * lineX[i])
  const x = term ? scatterScale(xValues, [bounds.left, bounds.right], nonNegative)
    : scatterScale(joint, [bounds.left, bounds.right], nonNegative)
  if (categorical) x.domain([-0.15, 1.15])
  const yPool = central
    ? yValues
    : [...yValues, ...lineValues, ...(trialLine ?? []), fit.mean]
  const y = term ? scatterScale(yPool, [bounds.bottom, bounds.top], nonNegative)
    : scatterScale(joint, [bounds.bottom, bounds.top], nonNegative)
  const xLabel = term ? isNumeric(term.field) ? numericLabel(term.field) : modelFields[term.field].label
    : `Valor estimado (${target.unit})`
  const yLabel = `${term && partial ? 'Valor observado ajustado' : 'Valor observado'} (${target.unit})`
  const title = term ? partial ? 'Efecto de la explicativa seleccionada' : 'Recta ajustada a los registros' : 'Valores observados frente a estimados'
  const help = term ? partial ? 'Los otros términos se mantienen en sus medias. Los puntos se ajustan por sus efectos.'
    : 'Cada punto es un registro. La recta estima la variable objetivo a partir de la explicativa.'
    : 'La diagonal indica coincidencia exacta. La línea horizontal muestra la media de los valores observados.'
  const active = points.find(point => point.row.key === activeKey)
  const xValue = (value: number) => categorical ? value === 1 ? term!.level! : 'Otras categorías' : statistic(value)
  return <Figure title={title} help={help}>
    {canZoom && <div className="scatter-toolbar">
      <button className="button ghost small" type="button" aria-pressed={central} onClick={() => setCentral(v => !v)}>
        {central ? 'Ver todos los puntos' : 'Acercar a valores frecuentes'}
      </button>
      <span>{shown.length} de {points.length} visibles</span>
    </div>}
    <Plot label={title} x={x} y={y} xLabel={xLabel} yLabel={yLabel}
      formatX={categorical ? value => value === 0 || value === 1 ? xValue(value) : '' : tickLabel}>
      <line className="model-mean" x1={bounds.left} x2={bounds.right} y1={y(fit.mean)} y2={y(fit.mean)} />
      <line className={term ? 'model-fit' : 'model-diagonal'} x1={x(lineX[0])} x2={x(lineX[1])} y1={y(lineValues[0])} y2={y(lineValues[1])} />
      {trialLine && <line className="model-trial-line" data-testid="trial-line" x1={x(lineX[0])} x2={x(lineX[1])} y1={y(trialLine[0])} y2={y(trialLine[1])} />}
      {shown.map(point => <circle className="scatter-point" key={point.row.key} cx={x(point.x)} cy={y(point.y)}
        r={activeKey === point.row.key ? 6 : 3.4} fill={parishStyle(point.row.parish).color}
        onPointerEnter={() => setActiveKey(point.row.key)} onClick={() => setActiveKey(point.row.key)}>
        <title>{`ID ${point.row.id} · ${point.row.parish} · ${xValue(point.x)} / ${statistic(point.y)} ${target.unit}`}</title>
      </circle>)}
    </Plot>
    <div className="model-legend"><span><i className={term ? 'legend-fit' : 'legend-diagonal'} />{term ? 'Recta ajustada' : 'Estimado = observado'}</span>
      {trialLine && <span><i className="legend-trial" />Recta de prueba</span>}
      <span><i className="legend-mean" />Media de la variable objetivo</span></div>
    <div className="chart-readout">{active ? <><strong>ID {active.row.id} · {active.row.parish}</strong> · X {xValue(active.x)} · Y {statistic(active.y)} {target.unit}</>
      : <>Cada punto representa un registro ({integer(shown.length)} visibles de {integer(fit.n)}).{central ? ' Acercamiento al P90.' : ''}</>}</div>
    <ChartConclusion>{term ? describeCoefficient(fit, term) : fit.rSquared < 1e-8
      ? `En ajuste sobre la muestra (${integer(fit.n)} registros), el modelo da un error prácticamente igual al de usar solo la media (${statistic(fit.mean)} ${target.unit}).`
      : `En ajuste sobre la muestra (${integer(fit.n)} registros), la recta redujo el error cuadrático en ${percent(fit.rSquared)} (R²) frente a usar solo la media (${statistic(fit.mean)} ${target.unit}).`}</ChartConclusion>
    <Details title="Ver tabla de puntos">
      <DataTable rows={points} keyOfRow={point => point.row.key} label={title} paginate columns={[
        { label: 'ID', render: point => point.row.id }, { label: 'Parroquia', render: point => point.row.parish },
        { label: xLabel, render: point => xValue(point.x), align: 'right' }, { label: yLabel, render: point => statistic(point.y), align: 'right' },
      ]} />
    </Details>
  </Figure>
}

function sweep(fit: Fit, term: Term) {
  return { intercept: fit.scale, slope: fit.scale / Math.hypot(term.mean, term.scale) }
}

function TrialControls({ fit, term, symbol, position, setPosition, trial }: {
  fit: Fit; term: Term; symbol: string; position: Position; setPosition: (position: Position) => void; trial: Trial
}) {
  const unit = numericFields[fit.target].unit
  const atMinimum = trial.interceptDelta === 0 && trial.slopeDelta === 0
  return <fieldset className="trial-controls model-figure-wide" id="simulador-regresion">
    <legend>Prueba los parámetros de la recta</legend>
    <div className="trial-layout">
      <div className="surface-controls">
        <label className="loss-slider"><span>θ₀ · Intercepto</span><output>{parameter(trial.intercept)} {unit}</output>
          <input type="range" min={0} max={gridSteps} value={position[0]} aria-label="θ₀ Intercepto"
            aria-valuetext={`${parameter(trial.intercept)} ${unit}`} onChange={event => setPosition([Number(event.target.value), position[1]])} /></label>
        <label className="loss-slider"><span>{symbol} · {fit.terms.length === 1 ? 'Pendiente' : term.label}</span>
          <output>{parameter(trial.slope)} {coefficientUnit(fit, term)}</output>
          <input type="range" min={0} max={gridSteps} value={position[1]} aria-label={`${symbol} ${fit.terms.length === 1 ? 'Pendiente' : term.label}`}
            aria-valuetext={`${parameter(trial.slope)} ${coefficientUnit(fit, term)}`} onChange={event => setPosition([position[0], Number(event.target.value)])} /></label>
      </div>
      <div>
        {fit.terms.length === 1 && isNumeric(term.field) && <p className="trial-equation">{linearEquation(trial.intercept, trial.slope)}</p>}
        <div className="trial-result"><div><span>EMC {atMinimum ? 'mínimo' : 'de prueba'}</span>
          <strong data-testid="trial-emc">{statistic(trial.emc)} ({unit})²</strong></div>
          <button type="button" className="button ghost small" disabled={atMinimum} onClick={() => setPosition(optimalPosition)}>Volver al mínimo</button></div>
        <a className="text-button" href="#funcion-costo">Ver el punto en la superficie de costo</a>
      </div>
    </div>
  </fieldset>
}

function ResidualPlot({ fit, term, trial }: { fit: Fit; term: Term; trial: Trial }) {
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const unit = numericFields[fit.target].unit
  const trialActive = trial.interceptDelta !== 0 || trial.slopeDelta !== 0
  const residuals = useMemo(() => fit.points.map(({ row, observed, fitted }) => {
    const expected = fitted + trial.interceptDelta + trial.slopeDelta * termValue(row, term)
    return { row, observed, expected, residual: observed - expected }
  }), [fit, term, trial.interceptDelta, trial.slopeDelta])
  const x = scatterScale(residuals.map(point => point.expected), [bounds.left, bounds.right])
  const y = scatterScale([0, ...residuals.map(point => point.residual)], [bounds.bottom, bounds.top])
  const active = residuals.find(point => point.row.key === activeKey)
  const above = residuals.filter(point => point.residual > 0).length
  const below = residuals.filter(point => point.residual < 0).length
  const maximum = residuals.reduce((a, b) => Math.abs(b.residual) > Math.abs(a.residual) ? b : a)
  return <Figure id="analisis-residuos" title="Residuos frente al valor estimado"
    help="Residuo = observado − estimado. Sobre cero, el modelo subestima el valor. Debajo de cero, lo sobreestima.">
    <Plot label="Residuos frente al valor estimado" x={x} y={y} xLabel={`Valor estimado (${unit})`} yLabel={`Residuo (${unit})`}>
      <line className="model-mean" x1={bounds.left} x2={bounds.right} y1={y(0)} y2={y(0)} />
      {residuals.map(point => <circle key={point.row.key} className="scatter-point" data-testid="residual-point" cx={x(point.expected)} cy={y(point.residual)}
        r={point.row.key === activeKey ? 6 : 3.4} fill={parishStyle(point.row.parish).color}
        onPointerEnter={() => setActiveKey(point.row.key)} onClick={() => setActiveKey(point.row.key)}>
        <title>{`ID ${point.row.id} · Residuo ${statistic(point.residual)} ${unit}`}</title>
      </circle>)}
    </Plot>
    <div className="chart-readout">{active ? <><strong>ID {active.row.id}</strong> · Estimado {statistic(active.expected)} {unit} · Residuo {statistic(active.residual)} {unit}</>
      : trialActive ? 'Residuos calculados con tus parámetros de prueba.' : 'Residuos de la recta que minimiza el EMC.'}</div>
    <ChartConclusion>{integer(above)} valores quedan por encima de la recta y {integer(below)} por debajo. El mayor error absoluto es {statistic(Math.abs(maximum.residual))} {unit} (ID {maximum.row.id}).</ChartConclusion>
    <Details title="Ver tabla de residuos">
      <DataTable rows={residuals} keyOfRow={point => point.row.key} label="Residuos del modelo" paginate columns={[
        { label: 'ID', render: point => point.row.id },
        { label: `Observado (${unit})`, render: point => statistic(point.observed), align: 'right' },
        { label: `Estimado (${unit})`, render: point => statistic(point.expected), align: 'right' },
        { label: `Residuo (${unit})`, render: point => statistic(point.residual), align: 'right' },
      ]} />
    </Details>
  </Figure>
}

function PredictionCheck({
  fit,
  validation,
  rows,
  allRows,
  pearson,
  baseFit,
  pearsonX,
  filterContext,
}: {
  fit: Fit
  validation: PredictionValidation
  rows: Land[]
  allRows: Land[]
  pearson: Pearson
  baseFit: ReturnType<typeof fitRegression> | null
  pearsonX: NumericField
  filterContext: FilterContext
}) {
  const unit = numericFields[fit.target].unit
  const target = numericFields[fit.target].label.toLocaleLowerCase('es-EC')
  const term = fit.terms[0]
  const simple = fit.terms.length === 1 && isNumeric(term.field)
  const xField = simple ? term.field as NumericField : pearsonX
  const r = simple ? Math.sign(term.coefficient) * Math.sqrt(fit.rSquared) : (pearson.ok ? pearson.r : null)
  const xValues = rows.map(row => row[xField]).filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
  const yValues = rows.map(row => row[fit.target]).filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
  const xDisp = dispersion(xValues)
  const yDisp = dispersion(yValues)
  const baseYDisp = filterContext.isFiltered
    ? dispersion(allRows.map(row => row[fit.target]).filter((v): v is number => v !== null && Number.isFinite(v) && v > 0))
    : null
  const rmse = Math.sqrt(2 * fit.loss)

  const cvShift = filterContext.isFiltered && yDisp.cv !== null && baseYDisp?.cv != null
    ? yDisp.cv < baseYDisp.cv - 0.02
      ? ` Este filtro hace que «${target}» sea más homogéneo (CV ${percent(yDisp.cv)} frente a ${percent(baseYDisp.cv)} global).`
      : yDisp.cv > baseYDisp.cv + 0.02
        ? ` Este filtro aumenta la dispersión relativa de «${target}» (CV ${percent(yDisp.cv)} frente a ${percent(baseYDisp.cv)} global).`
        : ''
    : ''

  const r2Shift = filterContext.isFiltered && baseFit?.ok
    ? (() => {
      const pp = (fit.rSquared - baseFit.rSquared) * 100
      if (Math.abs(pp) < 0.2) return ` El ajuste es casi igual al global (${percent(baseFit.rSquared)}).`
      return ` Frente a toda la base (${percent(baseFit.rSquared)}), este filtro ${pp > 0 ? 'mejora' : 'reduce'} R² en ${statistic(Math.abs(pp))} puntos porcentuales.`
    })()
    : ''

  const conclusion = validation.ok
    ? validation.improvement === 0 ? 'En validación cruzada, la recta y predecir la media obtienen el mismo EMC fuera de muestra.'
      : `En validación cruzada (${validation.folds} grupos, evaluando registros no usados al ajustar), la recta ${validation.improvement > 0 ? 'redujo' : 'aumentó'} el EMC en ${percent(Math.abs(validation.improvement))} frente a predecir solo la media.`
    : validation.message

  const criterionNote = fit.rSquared < 0.30
    ? ' Como R² es bajo (< 30 %), una recta global por sí sola tiene capacidad predictiva limitada: conviene desagregar por parroquia/zona o probar modelos no lineales.'
    : fit.rSquared < 0.70
      ? ' Un R² moderado (30–70 %) indica una tendencia útil como referencia, pero todavía influida por otros atributos del lote.'
      : ' Un R² alto (≥ 70 %) indica que la recta resume muy bien el comportamiento dentro de este subconjunto.'

  return <section className="card model-card prediction-card" id="validacion" aria-labelledby="prediction-title">
    <h3 id="prediction-title">Capacidad predictiva y conclusión integral</h3>
    {validation.ok ? <>
      <p className="model-card-help">Validación cruzada en {validation.folds} grupos: cada terreno se predice con una recta ajustada en los demás grupos.</p>
      <dl className="prediction-metrics">
        <div><dt>EMC en validación (5 grupos)</dt><dd data-testid="validation-emc">{statistic(validation.emc)} ({unit})²</dd></div>
        <div><dt>RMSE en validación</dt><dd>{number(Math.sqrt(validation.emc))} {unit}</dd></div>
        <div><dt>RMSE de predecir la media</dt><dd>{number(Math.sqrt(validation.baselineEmc))} {unit}</dd></div>
      </dl>
    </> : <p className="model-sample">{validation.message}</p>}

    <div className="chart-conclusion conclusion-box" data-testid="study-conclusion">
      <strong>Conclusión para {integer(fit.n)} registros · {filterContext.label}</strong>
      <ul className="conclusion-list">
        <li>
          <strong>Filtro y muestra (NA ≠ 0):</strong> Se analizan <strong>{integer(fit.n)}</strong> registros con datos válidos en las variables elegidas
          {fit.excluded > 0 ? ` (${integer(fit.excluded)} excluidos por «Sin dato» sin rellenarlos con 0)` : ''}.
        </li>
        <li>
          <strong>Dispersión y forma:</strong> {numericFields[xField].label} tiene CV = {percent(xDisp.cv)} ({skewLabel(xDisp.pearsonSkewness).toLowerCase()}) y «{target}» tiene CV = {percent(yDisp.cv)} ({skewLabel(yDisp.pearsonSkewness).toLowerCase()}).{cvShift}
        </li>
        <li>
          <strong>Ajuste en muestra ({simple ? 'recta simple' : 'modelo múltiple'}):</strong> {r !== null ? `${pearsonDescription(r)} (r = ${statistic(r)}). ` : ''}
          {simple ? `Ecuación ${linearEquation(fit.intercept, term.coefficient)}; ` : ''}
          R² = <strong>{percent(fit.rSquared)}</strong> (RMSE en muestra = {number(rmse)} {unit}).{r2Shift}
        </li>
        <li>
          <strong>Capacidad predictiva fuera de muestra:</strong> {conclusion}{criterionNote}
        </li>
      </ul>
    </div>
  </section>
}

function LossCurve({ fit, term, symbol, intercept }: { fit: Fit; term: Term; symbol: string; intercept?: boolean }) {
  const [selected, setSelected] = useState(middle)
  const optimum = intercept ? fit.intercept : term.coefficient
  const interval = sweep(fit, term)
  const lossUnit = `(${numericFields[fit.target].unit})²`
  const points = steps.map((step, index) => {
    const delta = step * (intercept ? interval.intercept : interval.slope)
    return { index, coefficient: optimum + delta, loss: lossAt(fit, term, intercept ? delta : 0, intercept ? 0 : delta) }
  })
  const x = scatterScale(points.map(point => point.coefficient), [bounds.left, bounds.right])
  const y = scatterScale(points.map(point => point.loss), [bounds.bottom, bounds.top])
  const active = points[selected]
  const title = intercept ? 'Curva de error del intercepto' : 'Curva de error del coeficiente'
  const label = intercept ? 'θ₀ · Intercepto' : `${symbol} · ${term.label}`

  return <Figure title={title} help={`Se modifica ${intercept ? 'el intercepto' : 'el coeficiente indicado'} y se mantienen fijos los otros valores del ajuste.`}>
    <Plot label={title} x={x} y={y} xLabel={label} yLabel={`J (${lossUnit})`}>
      <line className="model-mean" x1={x(optimum)} x2={x(optimum)} y1={bounds.top} y2={bounds.bottom} />
      <polyline className="model-fit" points={points.map(point => `${x(point.coefficient)},${y(point.loss)}`).join(' ')} fill="none" />
      <circle className="loss-optimum" cx={x(optimum)} cy={y(fit.loss)} r={5}><title>Mínimo</title></circle>
      <circle className="loss-selection" cx={x(active.coefficient)} cy={y(active.loss)} r={7} />
      {points.map((point, i) => <circle key={i} cx={x(point.coefficient)} cy={y(point.loss)} r={11} fill="transparent"
        onPointerEnter={() => setSelected(i)} onClick={() => setSelected(i)}><title>{`${statistic(point.coefficient)} · J ${statistic(point.loss)}`}</title></circle>)}
    </Plot>
    <label className="loss-slider"><span>Explorar {intercept ? 'intercepto' : 'coeficiente'}</span>
      <input type="range" min={0} max={gridSteps} value={selected} aria-valuetext={`${statistic(active.coefficient)}. J ${statistic(active.loss)} ${lossUnit}`}
        onChange={event => setSelected(Number(event.target.value))} /></label>
    <div className="chart-readout">{intercept ? 'θ₀' : symbol} = {statistic(active.coefficient)} · J = {statistic(active.loss)} {lossUnit}</div>
    <ChartConclusion>El error mínimo es {statistic(fit.loss)} {lossUnit} cuando {intercept ? 'θ₀' : symbol} vale {statistic(optimum)}. Al alejarse de ese valor, sube el error.</ChartConclusion>
    <Details title="Ver valores de la curva">
      <DataTable rows={points} keyOfRow={point => String(point.index)} label={title} paginate columns={[
        { label, render: point => statistic(point.coefficient) }, { label: `J (${lossUnit})`, render: point => statistic(point.loss) },
      ]} />
    </Details>
  </Figure>
}

function LossSurface({ fit, term, symbol, position, setPosition }: {
  fit: Fit; term: Term; symbol: string; position: Position; setPosition: (position: Position) => void
}) {
  const interval = useMemo(() => sweep(fit, term), [fit, term])
  const unit = numericFields[fit.target].unit
  const lossUnit = `(${unit})²`
  const grid = useMemo(() => steps.map(u => steps.map(v => ({ u, v, loss: lossAt(fit, term, u * interval.intercept, v * interval.slope) }))),
    [fit, interval, term])
  const active = grid[position[0]][position[1]]
  const value0 = statistic(fit.intercept + active.u * interval.intercept)
  const value1 = statistic(term.coefficient + active.v * interval.slope)
  const title = 'Superficie de error de los coeficientes'

  return <Figure id="funcion-costo" title={title}
    help={`Pulsa un punto para probar θ₀ y ${symbol} en la recta. La altura muestra la función de costo J = EMC / 2.`} wide>
    <div className="surface-layout">
      <LossSurfacePlot grid={grid} lossUnit={lossUnit} symbol={symbol} selected={position} pick={setPosition} />
      <div className="surface-readings">
        <dl className="surface-axes" aria-label="Significado de los ejes X, Y y Z">
          <div className="axis-x"><dt>X · Intercepto θ₀ ({unit})</dt><dd>Estimación cuando todos los términos valen cero.</dd></div>
          <div className="axis-y"><dt>Y · {symbol} de {term.label} ({coefficientUnit(fit, term)})</dt>
            <dd>{isNumeric(term.field) ? 'Cambio estimado por cada unidad adicional.' : 'Diferencia estimada frente a la categoría de referencia.'}</dd></div>
          <div className="axis-z"><dt>Z · Error J ({lossUnit})</dt><dd>Mitad del error cuadrático medio. Más bajo indica un mejor ajuste.</dd></div>
        </dl>
        <div className="chart-readout" data-testid="surface-readout">X = {value0} {unit} · Y = {value1} {coefficientUnit(fit, term)} · Z = {statistic(active.loss)} {lossUnit} · EMC = {statistic(2 * active.loss)} {lossUnit}</div>
        <a href="#simulador-regresion" className="text-button">Ver la recta con estos parámetros</a>
        <ChartConclusion>El punto rojo marca el mínimo de J y del EMC con θ₀ = {parameter(fit.intercept)} y {symbol} = {parameter(term.coefficient)}.</ChartConclusion>
      </div>
    </div>
    <Details title="Ver valores de la superficie">
      <DataTable rows={grid.flat()} keyOfRow={point => `${point.u},${point.v}`} label={title} paginate columns={[
        { label: 'θ₀', render: point => statistic(fit.intercept + point.u * interval.intercept) },
        { label: symbol, render: point => statistic(term.coefficient + point.v * interval.slope) },
        { label: `J (${lossUnit})`, render: point => statistic(point.loss) },
        { label: `EMC (${lossUnit})`, render: point => statistic(2 * point.loss) },
      ]} />
    </Details>
  </Figure>
}

function ModelVisuals({
  fit, term, symbol, validation, page, rows, allRows, pearson, baseFit, pearsonX, filterContext,
}: {
  page: string; fit: Fit; term: Term; symbol: string; validation: PredictionValidation
  rows: Land[]; allRows: Land[]; pearson: Pearson; baseFit: ReturnType<typeof fitRegression> | null
  pearsonX: NumericField; filterContext: FilterContext
}) {
  const [position, setPosition] = useState<Position>(optimalPosition)
  const interval = sweep(fit, term)
  const interceptDelta = steps[position[0]] * interval.intercept
  const slopeDelta = steps[position[1]] * interval.slope
  const trial = { intercept: fit.intercept + interceptDelta, slope: term.coefficient + slopeDelta, interceptDelta, slopeDelta,
    emc: 2 * lossAt(fit, term, interceptDelta, slopeDelta) }
  const trialChanged = interceptDelta !== 0 || slopeDelta !== 0
  return <div className="charts-grid model-charts-grid">
    <div className="plot-pair" hidden={page === 'validacion'}>
    <TrialControls fit={fit} term={term} symbol={symbol} position={position} setPosition={setPosition} trial={trial} />
    </div>
    <div className="plot-pair" hidden={page !== 'simulador-regresion'}>
    <FitScatter fit={fit} term={term} trial={trialChanged ? trial : undefined} />
    <ResidualPlot fit={fit} term={term} trial={trial} />
    </div>
    <div className="plot-pair" hidden={page !== 'funcion-costo'}>
    <LossSurface fit={fit} term={term} symbol={symbol} position={position} setPosition={setPosition} />
    <LossCurve fit={fit} term={term} symbol={symbol} intercept />
    <LossCurve fit={fit} term={term} symbol={symbol} />
    </div>
    <div className="plot-pair" hidden={page !== 'validacion'}>
    <FitScatter fit={fit} />
    <PredictionCheck fit={fit} validation={validation} rows={rows} allRows={allRows} pearson={pearson}
      baseFit={baseFit} pearsonX={pearsonX} filterContext={filterContext} />
    </div>
  </div>
}

export function RegressionCharts({
  page, fit, validation, parishes, selected, toggleParish, rows, allRows, pearson, baseFit, pearsonX, filterContext,
}: {
  page: string; fit: Fit; validation: PredictionValidation; parishes: string[]; selected: string[]; toggleParish: (parish: string) => void
  rows: Land[]; allRows: Land[]; pearson: Pearson; baseFit: ReturnType<typeof fitRegression> | null
  pearsonX: NumericField; filterContext: FilterContext
}) {
  const [termIndex, setTermIndex] = useState(0)
  const index = Math.min(termIndex, fit.terms.length - 1)
  const term = fit.terms[index]
  const symbol = `θ${String(index + 1).replace(/\d/g, digit => '₀₁₂₃₄₅₆₇₈₉'[Number(digit)])}`
  return <div className="model-graphs">
    <div hidden={page === 'validacion'} className="model-graph-controls card">
      <label>Coeficiente en las gráficas de ajuste y error<select value={index} onChange={event => setTermIndex(Number(event.target.value))}>
        {fit.terms.map(({ label }, i) => <option key={i} value={i}>{label}</option>)}
      </select></label>
      <div><p className="field-help">Selecciona parroquias para filtrar el dashboard.</p>
        <ParishPicker parishes={parishes} selected={selected} onToggle={toggleParish} name="Filtrar por parroquia desde el ajuste" /></div>
    </div>
    <ModelVisuals page={page} key={`${term.field}/${term.level ?? ''}`} fit={fit} term={term} symbol={symbol} validation={validation}
      rows={rows} allRows={allRows} pearson={pearson} baseFit={baseFit} pearsonX={pearsonX} filterContext={filterContext} />
    <div className="next-action">
      <span className="next-hint">{page === 'simulador-regresion' ? 'Siguiente paso: analiza cómo varía el error con θ₀ y θ₁'
        : page === 'funcion-costo' ? 'Siguiente paso: revisa la capacidad predictiva y conclusiones'
        : 'Explora los gráficos descriptivos o vuelve al inicio del análisis'}</span>
      <div className="next-buttons">
        {page === 'simulador-regresion' ? <>
          <a href="#dispersion" className="button ghost">← Dispersión y forma</a>
          <a href="#funcion-costo" className="button">Explorar la función de costo →</a>
        </> : page === 'funcion-costo' ? <>
          <a href="#simulador-regresion" className="button ghost">← Recta y residuos</a>
          <a href="#validacion" className="button">Ver validación y conclusión →</a>
        </> : <>
          <a href="#estadisticas" className="button ghost">← Variables y modelo</a>
          <a href="#entender-precios" className="button">Ver precios y servicios →</a>
        </>}
      </div>
    </div>
  </div>
}
