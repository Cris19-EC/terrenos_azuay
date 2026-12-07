import { scaleLinear } from 'd3-scale'
import { useState, type ReactNode } from 'react'
import { compact, integer, percent, statistic } from '../analysis/format'
import { lossAt, termValue, type Fit, type Term } from '../analysis/regression'
import { isNumeric, modelFields, modelRules, numericFields, numericLabel } from '../analysis/regressionFields'
import { parishStyle } from '../config'
import type { Land } from '../types'
import { ChartConclusion, DataTable, Details, ParishPicker } from './common'

const tickLabel = (value: number) => Math.abs(value) >= 1000 && Math.abs(value) < 1e9
  ? (value < 0 ? '−' : '') + compact(Math.abs(value)) : statistic(value)

const width = 620
const height = 280
const bounds = { left: 78, right: 601, top: 14, bottom: 226 }
const gridSteps = modelRules.lossSteps
const middle = gridSteps / 2
const steps = Array.from({ length: gridSteps + 1 }, (_, i) => (i - middle) / middle)
type Scale = ReturnType<typeof scaleLinear<number, number>>

function Figure({ title, help, children, wide }: { title: string; help: string; children: ReactNode; wide?: boolean }) {
  return <figure className={'card chart-card model-figure' + (wide ? ' model-figure-wide' : '')}>
    <figcaption><h3>{title}</h3><p>{help}</p></figcaption>
    {children}
  </figure>
}

function Plot({ label, x, y, xLabel, yLabel, children, formatX = tickLabel }: {
  label: string; x: Scale; y: Scale; xLabel: string; yLabel: string; children: ReactNode; formatX?: (value: number) => string
}) {
  const { left, right, top, bottom } = bounds
  const ticks = x.ticks(5)
  return <div className="chart-scroll model-scroll" tabIndex={0} role="region" aria-label={label}>
    <svg className="data-chart model-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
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
      {children}
    </svg>
  </div>
}

type ChartPoint = { row: Land; x: number; y: number }

function scatterScale(values: number[], range: [number, number]) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const padding = (max - min || Math.max(Math.abs(max), 1)) * 0.06
  return scaleLinear([min - padding, max + padding], range).nice(5)
}

function FitScatter({ fit, term }: { fit: Fit; term?: Term }) {
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const target = numericFields[fit.target]
  const numeric = term && isNumeric(term.field) ? numericFields[term.field] : null
  const categorical = term && !numeric
  const partial = fit.terms.length > 1 || fit.references.length > 0
  const points: ChartPoint[] = fit.points.map(({ row, observed, fitted }) => {
    if (!term) return { row, x: fitted, y: observed }
    const value = termValue(row, term)
    const expected = fit.mean + term.coefficient * (value - term.mean)
    return { row, x: value, y: partial ? observed - fitted + expected : observed }
  })
  const xValues = points.map(point => point.x)
  const yValues = points.map(point => point.y)
  const extremes = [Math.min(...xValues), Math.max(...xValues)]
  const joint = [...xValues, ...yValues, fit.mean]
  const lineX = term ? extremes : [Math.min(...joint), Math.max(...joint)]
  const lineValues = term ? lineX.map(value => fit.mean + term.coefficient * (value - term.mean)) : lineX
  const x = term ? scatterScale(xValues, [bounds.left, bounds.right])
    : scatterScale(joint, [bounds.left, bounds.right])
  if (categorical) x.domain([-0.15, 1.15])
  const y = term ? scatterScale([...yValues, ...lineValues, fit.mean], [bounds.bottom, bounds.top])
    : scatterScale(joint, [bounds.bottom, bounds.top])
  const xLabel = term ? isNumeric(term.field) ? numericLabel(term.field) : modelFields[term.field].label
    : `Valor estimado (${target.unit})`
  const yLabel = `${term && partial ? 'Valor observado ajustado' : 'Valor observado'} (${target.unit})`
  const title = term ? partial ? 'Efecto de la explicativa seleccionada' : 'Recta ajustada a los registros' : 'Valores observados frente a estimados'
  const help = term ? partial ? 'Los otros términos se mantienen en sus medias. Los puntos se ajustan por sus efectos.'
    : 'Cada punto es un registro. La recta estima la variable objetivo a partir de la explicativa.'
    : 'La diagonal indica coincidencia exacta. La línea horizontal muestra la media de los valores observados.'
  const active = points.find(point => point.row.key === activeKey)
  const xValue = (value: number) => categorical ? value === 1 ? term.level! : 'Otras categorías' : statistic(value)
  const slopeConclusion = term && (categorical
    ? `El modelo estima ${statistic(Math.abs(term.coefficient))} ${target.unit} ${term.coefficient >= 0 ? 'más' : 'menos'} para «${term.level}» respecto de la categoría de referencia.`
    : term.coefficient === 0 ? 'La recta ajustada es horizontal para esta explicativa.'
      : `${partial ? 'Manteniendo fijas las otras explicativas, por' : 'Por'} cada unidad adicional de «${term.label}» (${numeric?.unit}), el modelo estima ${statistic(Math.abs(term.coefficient))} ${target.unit} ${term.coefficient > 0 ? 'más' : 'menos'} en la variable objetivo.`)

  return <Figure title={title} help={help}>
    <Plot label={title} x={x} y={y} xLabel={xLabel} yLabel={yLabel}
      formatX={categorical ? value => value === 0 || value === 1 ? xValue(value) : '' : tickLabel}>
      <line className="model-mean" x1={bounds.left} x2={bounds.right} y1={y(fit.mean)} y2={y(fit.mean)} />
      <line className={term ? 'model-fit' : 'model-diagonal'} x1={x(lineX[0])} x2={x(lineX[1])} y1={y(lineValues[0])} y2={y(lineValues[1])} />
      {points.map(point => <circle className="scatter-point" key={point.row.key} cx={x(point.x)} cy={y(point.y)}
        r={activeKey === point.row.key ? 6 : 3.4} fill={parishStyle(point.row.parish).color}
        onPointerEnter={() => setActiveKey(point.row.key)} onClick={() => setActiveKey(point.row.key)}>
        <title>{`ID ${point.row.id} · ${point.row.parish} · ${xValue(point.x)} / ${statistic(point.y)} ${target.unit}`}</title>
      </circle>)}
    </Plot>
    <div className="model-legend"><span><i className={term ? 'legend-fit' : 'legend-diagonal'} />{term ? 'Recta ajustada' : 'Estimado = observado'}</span>
      <span><i className="legend-mean" />Media de la variable objetivo</span></div>
    <div className="chart-readout">{active ? <><strong>ID {active.row.id} · {active.row.parish}</strong> · X {xValue(active.x)} · Y {statistic(active.y)} {target.unit}</>
      : <>Cada punto representa un registro. Se usaron {integer(fit.n)}.</>}</div>
    <ChartConclusion>{term ? slopeConclusion : fit.rSquared < 1e-8
      ? `En estos ${integer(fit.n)} registros, el ajuste da un error prácticamente igual al de usar solo la media (${statistic(fit.mean)} ${target.unit}).`
      : `En estos ${integer(fit.n)} registros, ajustar el modelo redujo en ${percent(fit.rSquared)} el error cuadrático frente a usar solo la media (${statistic(fit.mean)} ${target.unit}).`}</ChartConclusion>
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

const project = (u: number, v: number, z: number) => [309 + 156 * u - 109 * v, 224 + 46 * u + 36 * v - 128 * z]

function LossSurface({ fit, term, symbol }: { fit: Fit; term: Term; symbol: string }) {
  const [position, setPosition] = useState<[number, number]>([middle, middle])
  const interval = sweep(fit, term)
  const lossUnit = `(${numericFields[fit.target].unit})²`
  const grid = steps.map(u => steps.map(v => ({ u, v, loss: lossAt(fit, term, u * interval.intercept, v * interval.slope) })))
  const spread = Math.max(...grid.flat().map(point => point.loss - fit.loss))
  const normalized = (loss: number) => spread > 0 ? (loss - fit.loss) / spread : 0
  const coords = (i: number, j: number) => project(steps[i], steps[j], normalized(grid[i][j].loss)).join(',')
  const faces = steps.slice(1).flatMap((_, i) => steps.slice(1).map((_, j) => ({ i, j,
    path: [coords(i, j), coords(i + 1, j), coords(i + 1, j + 1), coords(i, j + 1)].join(' '),
    shade: normalized((grid[i][j].loss + grid[i + 1][j + 1].loss) / 2),
  }))).sort((a, b) => 46 * (a.i - b.i) + 36 * (a.j - b.j))
  const active = grid[position[0]][position[1]]
  const [x, y] = project(active.u, active.v, normalized(active.loss))
  const [originX, originY] = project(-1, 1, 0)
  const value0 = statistic(fit.intercept + active.u * interval.intercept)
  const value1 = statistic(term.coefficient + active.v * interval.slope)
  const title = 'Superficie de error de los coeficientes'

  return <Figure title={title} help="La altura representa el error J cuando se mueven juntos el intercepto y el coeficiente indicado. Los demás términos quedan fijos." wide>
    <div className="chart-scroll model-scroll" tabIndex={0} role="region" aria-label="Superficie con ejes θ₀, coeficiente y error J">
      <svg className="data-chart model-chart surface-chart" viewBox={`0 0 ${width} 335`} role="img" aria-label={title}>
        <polygon className="surface-floor" points={[project(-1, -1, 0), project(1, -1, 0), project(1, 1, 0), project(-1, 1, 0)].join(' ')} />
        <line className="model-axis" x1={originX} x2={originX} y1={originY} y2={originY - 128} />
        <text className="axis-title" transform={`translate(${originX - 14} ${originY - 64}) rotate(-90)`} textAnchor="middle">J ({lossUnit})</text>
        {faces.map(({ i, j, path, shade }) => <polygon key={`${i}-${j}`} className="surface-face" points={path}
          fill={`hsl(${217 + 122 * shade} 59% ${79 - 40 * shade}%)`}
          onPointerEnter={() => setPosition([i, j])} onClick={() => setPosition([i, j])}>
          <title>{`J ≈ ${statistic(grid[i][j].loss)} ${lossUnit}`}</title>
        </polygon>)}
        <text className="axis-title" x={530} y={277} textAnchor="middle">θ₀ · Intercepto</text>
        <text className="axis-title" x={140} y={282} textAnchor="middle">{symbol} · Coeficiente</text>
        <circle className="loss-optimum" cx={309} cy={224} r={5}><title>Mínimo de la superficie</title></circle>
        <circle className="loss-selection" cx={x} cy={y} r={7} />
      </svg>
    </div>
    <div className="surface-controls">
      <label className="loss-slider"><span>θ₀ · Intercepto</span><input type="range" min={0} max={gridSteps} value={position[0]}
        aria-valuetext={value0} onChange={event => setPosition([Number(event.target.value), position[1]])} /></label>
      <label className="loss-slider"><span>{symbol} · Coeficiente</span><input type="range" min={0} max={gridSteps} value={position[1]}
        aria-valuetext={value1} onChange={event => setPosition([position[0], Number(event.target.value)])} /></label>
    </div>
    <div className="chart-readout">θ₀ = {value0} · {symbol} = {value1} · J = {statistic(active.loss)} {lossUnit}</div>
    <ChartConclusion>El punto más bajo tiene error {statistic(fit.loss)} {lossUnit} con θ₀ = {statistic(fit.intercept)} y {symbol} = {statistic(term.coefficient)}.</ChartConclusion>
    <Details title="Ver valores de la superficie">
      <DataTable rows={grid.flat()} keyOfRow={point => `${point.u},${point.v}`} label={title} paginate columns={[
        { label: 'θ₀', render: point => statistic(fit.intercept + point.u * interval.intercept) },
        { label: symbol, render: point => statistic(term.coefficient + point.v * interval.slope) },
        { label: `J (${lossUnit})`, render: point => statistic(point.loss) },
      ]} />
    </Details>
  </Figure>
}

export function RegressionCharts({ fit, parishes, selected, toggleParish }: {
  fit: Fit; parishes: string[]; selected: string[]; toggleParish: (parish: string) => void
}) {
  const [termIndex, setTermIndex] = useState(0)
  const index = Math.min(termIndex, fit.terms.length - 1)
  const term = fit.terms[index]
  const symbol = `θ${String(index + 1).replace(/\d/g, digit => '₀₁₂₃₄₅₆₇₈₉'[Number(digit)])}`
  return <div className="model-graphs">
    <div className="model-graph-controls card">
      <label>Coeficiente en las gráficas de ajuste y error<select value={index} onChange={event => setTermIndex(Number(event.target.value))}>
        {fit.terms.map(({ label }, i) => <option key={i} value={i}>{label}</option>)}
      </select></label>
      <div><p className="field-help">Selecciona parroquias para filtrar el dashboard.</p>
        <ParishPicker parishes={parishes} selected={selected} onToggle={toggleParish} name="Filtrar por parroquia desde el ajuste" /></div>
    </div>
    <div className="charts-grid model-charts-grid" key={`${term.field}/${term.level ?? ''}`}>
      <FitScatter fit={fit} term={term} />
      <FitScatter fit={fit} />
      <LossCurve fit={fit} term={term} symbol={symbol} intercept />
      <LossCurve fit={fit} term={term} symbol={symbol} />
      <LossSurface fit={fit} term={term} symbol={symbol} />
    </div>
  </div>
}
