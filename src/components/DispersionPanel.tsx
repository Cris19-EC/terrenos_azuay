import { useMemo, useState } from 'react'
import type { FilterContext } from '../analysis/filters'
import { compact, integer, percent, statistic } from '../analysis/format'
import {
  centralTendency, dispersion, histogram, quantile, sorted,
  type CentralTendency, type DispersionStats, type ExactMode, type Histogram,
} from '../analysis/statistics'
import { numericFields, type NumericField } from '../analysis/regressionFields'
import type { Land } from '../types'
import { ChartConclusion, DataTable, Details } from './common'

function fmtStat(value: number | null) {
  return value === null ? '—' : statistic(value)
}

function fmtCompact(value: number | null) {
  return value === null ? '—' : compact(value)
}

function cvLevel(cv: number | null) {
  if (cv === null) return 'Sin dato'
  if (cv < 0.15) return 'Baja'
  if (cv < 0.30) return 'Moderada'
  if (cv < 0.60) return 'Alta'
  return 'Muy alta'
}

export function skewLabel(as: number | null) {
  if (as === null) return 'Sin dato'
  if (Math.abs(as) < 0.15) return 'Aproximadamente simétrica'
  return as > 0 ? 'Asimetría positiva (cola derecha)' : 'Asimetría negativa (cola izquierda)'
}

export function kurtosisLabel(k: number | null) {
  if (k === null) return 'Sin dato'
  if (Math.abs(k) < 0.3) return 'Mesocúrtica (normal)'
  return k > 0 ? 'Leptocúrtica (concentrada)' : 'Platicúrtica (aplanada)'
}

function formatExactMode(mode: ExactMode, unit: string) {
  if (mode.kind === 'none') return 'Sin moda exacta (valores únicos)'
  if (mode.kind === 'single') return `${fmtStat(mode.value)} ${unit} (${mode.count} veces)`
  return `${mode.values.slice(0, 2).map(v => fmtStat(v)).join(' · ')}${mode.values.length > 2 ? '…' : ''} (${mode.count} c/u · multimodal)`
}

function validValues(rows: Land[], field: NumericField) {
  return rows.map(row => row[field]).filter((v): v is number => v !== null && Number.isFinite(v) && v > 0)
}

type VariableSummary = {
  role: string
  shortRole: string
  field: NumericField
  label: string
  unit: string
  values: number[]
  stats: DispersionStats
  baseStats: DispersionStats | null
  central: CentralTendency
  hist: Histogram
}

type SubTab = 'dispersion' | 'central' | 'percentiles'

function DispersionCard({ item, filterContext }: { item: VariableSummary; filterContext: FilterContext }) {
  const { stats, baseStats, unit } = item
  const level = cvLevel(stats.cv)
  const highCv = stats.cv !== null && stats.cv >= 0.60
  const cvShift = filterContext.isFiltered && stats.cv !== null && baseStats?.cv != null
    ? stats.cv < baseStats.cv - 0.02
      ? `Con este filtro los datos son más homogéneos y controlados que en toda la base (${percent(baseStats.cv)}).`
      : stats.cv > baseStats.cv + 0.02
        ? `Con este filtro la dispersión relativa sube frente a toda la base (${percent(baseStats.cv)}).`
        : `La homogeneidad relativa se mantiene similar a toda la base (${percent(baseStats.cv)}).`
    : ''

  return <article className="card dispersion-card">
    <div className="dispersion-card-head">
      <div>
        <span className="eyebrow">{item.role}</span>
        <h3>{item.label} ({unit})</h3>
      </div>
      <span className="dispersion-badge">n = {integer(stats.n)}</span>
    </div>
    <dl className="dispersion-metrics">
      <div>
        <dt>Rango</dt>
        <dd>{fmtStat(stats.range)} {unit}</dd>
        <small>Mín {fmtCompact(stats.min)} · Máx {fmtCompact(stats.max)}</small>
      </div>
      <div>
        <dt>Varianza muestral (s²)</dt>
        <dd>{fmtStat(stats.variance)}</dd>
        <small>({unit})²</small>
      </div>
      <div>
        <dt>Desviación estándar (s)</dt>
        <dd>{fmtStat(stats.stdDev)} {unit}</dd>
        <small>Media {fmtStat(stats.mean)} {unit}</small>
      </div>
      <div>
        <dt>Coeficiente de variación (CV)</dt>
        <dd>{percent(stats.cv)}</dd>
        <span className="dispersion-cv-tag" data-high={highCv}>Dispersión {level.toLowerCase()}</span>
      </div>
    </dl>
    <p className="model-sample">
      {stats.cv === null ? 'Se requieren al menos dos registros válidos para medir la dispersión.'
        : stats.cv >= 0.60
          ? `La desviación estándar equivale al ${percent(stats.cv)} de la media, lo que indica una dispersión amplia alrededor del promedio.`
          : `La desviación estándar representa el ${percent(stats.cv)} de la media (variabilidad ${level.toLowerCase()}).`}
      {cvShift && ' ' + cvShift}
    </p>
  </article>
}

function CentralShapeCard({ item }: { item: VariableSummary }) {
  const { central, stats, unit } = item
  const gapRatio = central.mean !== null && central.median !== null && central.median > 0
    ? central.mean / central.median : null

  return <article className="card dispersion-card">
    <div className="dispersion-card-head">
      <div>
        <span className="eyebrow">{item.role}</span>
        <h3>{item.label} ({unit})</h3>
      </div>
      <span className="dispersion-badge">n = {integer(stats.n)}</span>
    </div>
    <dl className="dispersion-metrics">
      <div>
        <dt>Media aritmética (x̄)</dt>
        <dd>{fmtStat(central.mean)} {unit}</dd>
        <small>Sensible a valores extremos</small>
      </div>
      <div>
        <dt>Mediana (Q₂)</dt>
        <dd>{fmtStat(central.median)} {unit}</dd>
        <small>Centro robusto (50 % debajo)</small>
      </div>
      <div>
        <dt>Media geométrica (G)</dt>
        <dd>{fmtStat(central.geometricMean)} {unit}</dd>
        <small>Escala multiplicativa</small>
      </div>
      <div>
        <dt>Media armónica (H)</dt>
        <dd>{fmtStat(central.harmonicMean)} {unit}</dd>
        <small>Razones y tasas (exige xᵢ &gt; 0)</small>
      </div>
      <div className="metric-wide">
        <dt>Clase modal / Moda</dt>
        <dd>{central.modalClass ? `${fmtCompact(central.modalClass.low)}–${fmtCompact(central.modalClass.high)} ${unit}` : '—'}</dd>
        <small>{formatExactMode(central.exactMode, unit)}{central.groupedMode !== null ? ` · Agrupada: ${fmtStat(central.groupedMode)} ${unit}` : ''}</small>
      </div>
    </dl>
    <div className="shape-strip" aria-label={`Medidas de forma de ${item.label}`}>
      <div>
        <span className="shape-label">Asimetría de Pearson (Aₛ)</span>
        <strong>{fmtStat(stats.pearsonSkewness)}</strong>
        <span className="shape-tag">{skewLabel(stats.pearsonSkewness)}</span>
      </div>
      <div>
        <span className="shape-label">Curtosis (exceso g₂)</span>
        <strong>{fmtStat(stats.kurtosis)}</strong>
        <span className="shape-tag">{kurtosisLabel(stats.kurtosis)}</span>
      </div>
    </div>
    <p className="model-sample">
      {gapRatio !== null && gapRatio > 1.15
        ? `La media (${fmtStat(central.mean)} ${unit}) supera ampliamente a la mediana (${fmtStat(central.median)} ${unit}) por efecto de valores altos en la cola derecha, por lo que la mediana, la media geométrica (${fmtStat(central.geometricMean)} ${unit}) y la armónica (${fmtStat(central.harmonicMean)} ${unit}; H ≤ G ≤ x̄) describen mejor el lote típico.`
        : gapRatio !== null && gapRatio < 0.85
          ? `La media (${fmtStat(central.mean)} ${unit}) queda por debajo de la mediana (${fmtStat(central.median)} ${unit}) por efecto de valores bajos en la cola izquierda, por lo que la mediana describe mejor el lote típico.`
          : `La media (${fmtStat(central.mean)} ${unit}) y la mediana (${fmtStat(central.median)} ${unit}) se mantienen cercanas en esta selección.`}
    </p>
  </article>
}

function RangeSpreadChart({ x, y }: { x: VariableSummary; y: VariableSummary }) {
  const x0 = 24
  const x1 = 536
  const width = x1 - x0
  const tracks = [
    { item: x, y: 58, color: '#214d81' },
    { item: y, y: 148, color: '#a5283e' },
  ]
  return <figure className="card chart-card model-figure">
    <figcaption>
      <h3>Rango y desviación estándar respecto a la media</h3>
      <p>Cada pista normaliza los valores entre mínimo y máximo para visualizar la banda media ± 1 DE frente a la mediana.</p>
    </figcaption>
    <svg className="dispersion-chart" viewBox="0 0 560 226" role="img" aria-label="Rango, banda de desviación estándar, media y mediana de ambas variables">
      {tracks.map(({ item, y: cy, color }) => {
        const { stats, unit } = item
        const span = stats.range ?? 0
        const canDraw = span > 0 && stats.min !== null && stats.max !== null && stats.mean !== null && stats.stdDev !== null && stats.median !== null
        const pos = (v: number) => x0 + ((v - stats.min!) / span) * width
        const bandLow = canDraw ? pos(Math.max(stats.min!, stats.mean! - stats.stdDev!)) : x0
        const bandHigh = canDraw ? pos(Math.min(stats.max!, stats.mean! + stats.stdDev!)) : x0
        const meanX = canDraw ? pos(stats.mean!) : x0
        const medianX = canDraw ? pos(stats.median!) : x0
        return <g key={item.role}>
          <text x={x0} y={cy - 27} fontSize="12" fontWeight="700" fill="#102b4e">
            {item.shortRole} · {item.label} ({unit})
          </text>
          {canDraw && <text x={x1} y={cy - 27} fontSize="11" fontWeight="650" textAnchor="end" fill="#102b4e">
            Media: {fmtCompact(stats.mean)} (±{fmtCompact(stats.stdDev)})
          </text>}
          <rect x={x0} y={cy - 3} width={width} height={6} rx={3} fill="#dce5f1" />
          {canDraw && <>
            {item.values.map((v, idx) => <line key={idx} x1={pos(v)} x2={pos(v)} y1={cy - 7} y2={cy + 7}
              stroke={color} strokeOpacity="0.22" strokeWidth="1.2" />)}
            <rect x={bandLow} y={cy - 11} width={Math.max(4, bandHigh - bandLow)} height={22} rx={4}
              fill={color} fillOpacity="0.16" stroke={color} strokeOpacity="0.55" strokeWidth="1.2" />
            <line x1={meanX} x2={meanX} y1={cy - 15} y2={cy + 15} stroke="#102b4e" strokeWidth="2.6" />
            <polygon points={`${medianX},${cy - 6} ${medianX + 6},${cy} ${medianX},${cy + 6} ${medianX - 6},${cy}`}
              fill="#a5283e" stroke="#ffffff" strokeWidth="1.2" />
            <text x={x0} y={cy + 27} fontSize="10.5" fill="#4b5e74">Mín: {fmtCompact(stats.min)}</text>
            <text x={(x0 + x1) / 2} y={cy + 27} fontSize="10.5" fontWeight="650" textAnchor="middle" fill="#a5283e">
              Mediana: {fmtCompact(stats.median)}
            </text>
            <text x={x1} y={cy + 27} fontSize="10.5" textAnchor="end" fill="#4b5e74">Máx: {fmtCompact(stats.max)}</text>
          </>}
        </g>
      })}
      <g transform="translate(24 208)" fontSize="11" fill="#4b5e74">
        <rect x="0" y="-6" width="16" height="5" rx="2" fill="#dce5f1" />
        <text x="22" y="0">Rango (mín–máx)</text>
        <rect x="134" y="-9" width="16" height="10" rx="2" fill="#214d81" fillOpacity="0.2" stroke="#214d81" strokeOpacity="0.6" />
        <text x="156" y="0">Media ± 1 DE</text>
        <line x1="248" x2="248" y1="-10" y2="2" stroke="#102b4e" strokeWidth="2.6" />
        <text x="256" y="0">Media</text>
        <polygon points="312,-9 317,-4 312,1 307,-4" fill="#a5283e" />
        <text x="323" y="0">Mediana</text>
      </g>
    </svg>
    <ChartConclusion>
      Cuando existen terrenos extremos hacia arriba, la banda ± 1 DE se ensancha y la media queda claramente a la derecha de la mediana.
    </ChartConclusion>
  </figure>
}

function CvComparisonChart({ x, y, filterContext }: { x: VariableSummary; y: VariableSummary; filterContext: FilterContext }) {
  const x0 = 148
  const x1 = 480
  const span = x1 - x0
  const xCv = x.stats.cv ?? 0
  const yCv = y.stats.cv ?? 0
  const maxCv = Math.max(0.4, xCv * 1.18, yCv * 1.18)
  const barW = (value: number) => Math.max(2, (value / maxCv) * span)
  const higher = xCv === yCv ? null : xCv > yCv ? x : y

  // Only render reference ticks that stay well spaced inside the plot
  const drawnRefs: number[] = []
  let lastPx = -Infinity
  for (const ref of [0.15, 0.30, 0.60]) {
    const px = x0 + (ref / maxCv) * span
    if (px <= x1 && px - lastPx >= 42) {
      drawnRefs.push(ref)
      lastPx = px
    }
  }

  return <figure className="card chart-card model-figure">
    <figcaption>
      <h3>Homogeneidad y control: Coeficiente de variación (CV)</h3>
      <p>Medida adimensional para comparar dispersión entre distintas unidades. Valores más cercanos a 0 % indican datos más homogéneos y controlados.</p>
    </figcaption>
    <svg className="dispersion-chart" viewBox="0 0 560 228" role="img" aria-label="Comparación del coeficiente de variación entre variable explicativa y respuesta">
      {drawnRefs.map(ref => {
        const rx = x0 + (ref / maxCv) * span
        return <g key={ref}>
          <line x1={rx} x2={rx} y1={28} y2={168} stroke="#b5c6dc" strokeDasharray="4 3" strokeWidth="1.2" />
          <text x={rx} y={20} fontSize="11" textAnchor="middle" fill="#4b5e74">{integer(ref * 100)} %</text>
        </g>
      })}
      <line x1={x0} x2={x0} y1={28} y2={168} stroke="#8498b1" strokeWidth="1.2" />
      {[
        { item: x, y: 48, cv: xCv, color: '#214d81' },
        { item: y, y: 112, cv: yCv, color: '#a5283e' },
      ].map(({ item, y: by, cv, color }) => {
        const w = barW(cv)
        return <g key={item.role}>
          <text x={x0 - 10} y={by + 14} textAnchor="end" fontSize="12.5" fontWeight="700" fill="#102b4e">
            {item.shortRole} · {item.label}
          </text>
          <text x={x0 - 10} y={by + 29} textAnchor="end" fontSize="11" fill="#4b5e74">
            ({item.unit})
          </text>
          <rect x={x0} y={by + 3} width={w} height={30} rx={6} fill={color} />
          <text x={x0 + w + 8} y={by + 23} fontSize="12.5" fontWeight="750" fill="#102b4e">
            {percent(item.stats.cv)}
          </text>
        </g>
      })}
      <text x={24} y={204} fontSize="10.5" fill="#4b5e74">
        Referencia CV: &lt; 15 % muy controlada · 15–30 % moderada · 30–60 % alta · &gt; 60 % heterogénea
      </text>
    </svg>
    <ChartConclusion>
      En <strong>{filterContext.label}</strong>, {higher
        ? `«${higher.label}» presenta mayor dispersión relativa (${percent(higher.stats.cv)}), mientras que la otra variable es más controlada (${percent((higher === x ? y : x).stats.cv)}).`
        : 'ambas variables muestran exactamente el mismo coeficiente de variación.'}
    </ChartConclusion>
  </figure>
}

function ShapeHistogram({ item, color }: { item: VariableSummary; color: string }) {
  const { hist, central, stats, label, unit } = item
  const x0 = 42
  const x1 = 534
  const yTop = 26
  const yBase = 166
  const totalSlots = hist.bins.length + (hist.overflow && hist.overflow.count > 0 ? 1 : 0)
  const slotW = totalSlots > 0 ? (x1 - x0) / totalSlots : 1
  const maxCount = Math.max(1, ...hist.bins.map(b => b.count), hist.overflow?.count ?? 0)
  const mainSpan = hist.bins.length ? (hist.bins[hist.bins.length - 1].high - hist.bins[0].low) : 1
  const mainLeft = hist.bins[0]?.low ?? 0
  const mainWidthPx = hist.bins.length * slotW
  const posInMain = (value: number | null) => value !== null && mainSpan > 0 && value >= mainLeft && value <= mainLeft + mainSpan
    ? x0 + ((value - mainLeft) / mainSpan) * mainWidthPx : null
  const meanX = posInMain(central.mean)
  const medianX = posInMain(central.median)
  const shapeNote = stats.pearsonSkewness === null
    ? 'No hay variación suficiente para evaluar la simetría.'
    : Math.abs(stats.pearsonSkewness) < 0.15
      ? 'Las barras se reparten de forma equilibrada y la media se mantiene muy cercana a la mediana.'
      : stats.pearsonSkewness > 0
        ? 'La mayoría de los terrenos se concentra en las barras bajas mientras que la cola derecha arrastra la media hacia arriba.'
        : 'La mayoría de los terrenos se concentra en las barras altas mientras que la cola izquierda tira de la media hacia abajo.'

  return <figure className="card chart-card model-figure">
    <figcaption>
      <h3>Forma de la distribución: {label} ({unit})</h3>
      <p>{hist.overflow && hist.overflow.count > 0
        ? 'Barras por intervalos de Sturges hasta el P95 (clase final agrupa el 5 % superior) con marcas de mediana y media.'
        : 'Barras por intervalos de Sturges sobre todo el rango con marcas de mediana y media.'}</p>
    </figcaption>
    <svg className="shape-hist" viewBox="0 0 560 226" role="img" aria-label={`Histograma de frecuencia de ${label}`}>
      <line x1={x0} x2={x1} y1={yBase} y2={yBase} stroke="#8498b1" strokeWidth="1.2" />
      {hist.bins.map((bin, i) => {
        const bx = x0 + i * slotW + 2
        const bw = Math.max(4, slotW - 4)
        const bh = (bin.count / maxCount) * (yBase - yTop)
        return <g key={i}>
          <rect x={bx} y={yBase - bh} width={bw} height={bh} rx={3} fill={color} fillOpacity="0.82">
            <title>{`${fmtCompact(bin.low)}–${fmtCompact(bin.high)} ${unit}: ${bin.count} registros`}</title>
          </rect>
          {bin.count > 0 && <text x={bx + bw / 2} y={yBase - bh - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#102b4e">{bin.count}</text>}
          {(i === 0 || i === hist.bins.length - 1 || i === Math.floor(hist.bins.length / 2)) && (
            <text x={bx + bw / 2} y={yBase + 15} textAnchor="middle" fontSize="9.5" fill="#4b5e74">
              {fmtCompact(bin.low)}
            </text>
          )}
        </g>
      })}
      {hist.overflow && hist.overflow.count > 0 && (() => {
        const bx = x0 + hist.bins.length * slotW + 4
        const bw = Math.max(4, slotW - 6)
        const bh = (hist.overflow.count / maxCount) * (yBase - yTop)
        return <g>
          <rect x={bx} y={yBase - bh} width={bw} height={bh} rx={3} fill="#c0761b" fillOpacity="0.85">
            <title>{`> ${fmtCompact(hist.overflow.low)} ${unit}: ${hist.overflow.count} registros extremos`}</title>
          </rect>
          <text x={bx + bw / 2} y={yBase - bh - 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#854b08">{hist.overflow.count}</text>
          <text x={bx + bw / 2} y={yBase + 15} textAnchor="middle" fontSize="9.5" fontWeight="650" fill="#854b08">
            &gt;{fmtCompact(hist.overflow.low)}
          </text>
        </g>
      })()}
      {medianX !== null && <line x1={medianX} x2={medianX} y1={yTop - 6} y2={yBase} stroke="#a5283e" strokeWidth="2.2" strokeDasharray="4 3" />}
      {meanX !== null && <line x1={meanX} x2={meanX} y1={yTop - 6} y2={yBase} stroke="#102b4e" strokeWidth="2.2" />}
      <g transform="translate(42 206)" fontSize="10.5" fill="#4b5e74">
        <line x1="0" x2="18" y1="-4" y2="-4" stroke="#a5283e" strokeWidth="2.2" strokeDasharray="4 3" />
        <text x="23" y="0">Mediana ({fmtCompact(central.median)})</text>
        <line x1="168" x2="186" y1="-4" y2="-4" stroke="#102b4e" strokeWidth="2.2" />
        <text x="191" y="0">Media ({fmtCompact(central.mean)})</text>
        {hist.overflow && hist.overflow.count > 0 && <>
          <rect x="330" y="-9" width="12" height="9" rx="2" fill="#c0761b" fillOpacity="0.85" />
          <text x="347" y="0">Cola superior (&gt; P95)</text>
        </>}
      </g>
    </svg>
    <ChartConclusion>
      <strong>{skewLabel(stats.pearsonSkewness)} · {kurtosisLabel(stats.kurtosis)}.</strong> {shapeNote}
    </ChartConclusion>
  </figure>
}

export function DispersionPanel({
  rows,
  allRows,
  xField,
  yField,
  filterContext,
}: {
  rows: Land[]
  allRows: Land[]
  xField: NumericField
  yField: NumericField
  filterContext: FilterContext
}) {
  const [subTab, setSubTab] = useState<SubTab>('dispersion')
  const [percentile, setPercentile] = useState(75)
  const xValues = useMemo(() => validValues(rows, xField), [rows, xField])
  const yValues = useMemo(() => validValues(rows, yField), [rows, yField])
  const baseXStats = useMemo(() => filterContext.isFiltered ? dispersion(validValues(allRows, xField)) : null, [filterContext.isFiltered, allRows, xField])
  const baseYStats = useMemo(() => filterContext.isFiltered ? dispersion(validValues(allRows, yField)) : null, [filterContext.isFiltered, allRows, yField])

  const xSummary: VariableSummary = useMemo(() => ({
    role: 'X · Variable explicativa',
    shortRole: 'X',
    field: xField,
    label: numericFields[xField].label,
    unit: numericFields[xField].unit,
    values: xValues,
    stats: dispersion(xValues),
    baseStats: baseXStats,
    central: centralTendency(xValues),
    hist: histogram(xValues),
  }), [xField, xValues, baseXStats])

  const ySummary: VariableSummary = useMemo(() => ({
    role: 'Y · Variable respuesta',
    shortRole: 'Y',
    field: yField,
    label: numericFields[yField].label,
    unit: numericFields[yField].unit,
    values: yValues,
    stats: dispersion(yValues),
    baseStats: baseYStats,
    central: centralTendency(yValues),
    hist: histogram(yValues),
  }), [yField, yValues, baseYStats])

  const orderedX = useMemo(() => sorted(xValues), [xValues])
  const orderedY = useMemo(() => sorted(yValues), [yValues])
  const pkX = quantile(orderedX, percentile / 100)
  const pkY = quantile(orderedY, percentile / 100)

  return <section className="dispersion-section" aria-label="Medidas de dispersión, tendencia central y forma">
    {rows.length < 2 ? <p className="model-warning card">Se necesitan al menos 2 registros filtrados para calcular dispersión, tendencia central, forma y percentiles.</p> : <>
      <div className="panel-tabs" role="group" aria-label="Vistas de medidas descriptivas">
        <button type="button" aria-pressed={subTab === 'dispersion'} onClick={() => setSubTab('dispersion')}>Dispersión (Rango, s², s, CV)</button>
        <button type="button" aria-pressed={subTab === 'central'} onClick={() => setSubTab('central')}>Tendencia central y forma</button>
        <button type="button" aria-pressed={subTab === 'percentiles'} onClick={() => setSubTab('percentiles')}>Percentiles y tabla</button>
      </div>

      {subTab === 'dispersion' && <>
        <div className="dispersion-grid">
          <DispersionCard item={xSummary} filterContext={filterContext} />
          <DispersionCard item={ySummary} filterContext={filterContext} />
        </div>
        <div className="charts-grid">
          <RangeSpreadChart x={xSummary} y={ySummary} />
          <CvComparisonChart x={xSummary} y={ySummary} filterContext={filterContext} />
        </div>
      </>}

      {subTab === 'central' && <>
        <div className="dispersion-grid">
          <CentralShapeCard item={xSummary} />
          <CentralShapeCard item={ySummary} />
        </div>
        <div className="charts-grid">
          <ShapeHistogram item={xSummary} color="#214d81" />
          <ShapeHistogram item={ySummary} color="#a5283e" />
        </div>
      </>}

      {subTab === 'percentiles' && <>
        <div className="card dispersion-card">
          <h3>Explorar percentiles (P₁ a P₉₉) y cuartiles (Q₁, Q₂, Q₃)</h3>
          <div className="percentile-box">
            <div className="percentile-controls">
              <label className="loss-slider">
                <span>Percentil seleccionado: <strong>P{percentile}</strong> ({percentile} % de los datos)</span>
                <input type="range" min={1} max={99} value={percentile} aria-label="Seleccionar percentil P_k"
                  onChange={event => setPercentile(Number(event.target.value))} />
              </label>
              <div className="percentile-presets" role="group" aria-label="Cuartiles y percentiles clave">
                {[
                  { k: 25, label: 'Q₁ · P₂₅' },
                  { k: 50, label: 'Q₂ · Mediana (P₅₀)' },
                  { k: 75, label: 'Q₃ · P₇₅' },
                  { k: 90, label: 'P₉₀' },
                ].map(preset => <button key={preset.k} type="button" className="button ghost small"
                  aria-pressed={percentile === preset.k} onClick={() => setPercentile(preset.k)}>{preset.label}</button>)}
              </div>
            </div>
            <div className="percentile-readout">
              <div><span>{xSummary.label} (P{percentile})</span><strong>{fmtStat(pkX)} {xSummary.unit}</strong></div>
              <div><span>{ySummary.label} (P{percentile})</span><strong>{fmtStat(pkY)} {ySummary.unit}</strong></div>
            </div>
            <p className="model-sample">
              Con el alcance <strong>{filterContext.label}</strong>, el <strong>{percentile} %</strong> de los registros tiene a lo sumo <strong>{fmtStat(pkX)} {xSummary.unit}</strong> y <strong>{fmtStat(pkY)} {ySummary.unit}</strong>. Recuerda que solo existen tres cuartiles (Q₁ = P₂₅, Q₂ = P₅₀, Q₃ = P₇₅; no existe Q₄) y el rango intercuartílico (RIC = Q₃ − Q₁) reúne al 50 % central.
            </p>
          </div>
        </div>
        <div className="card dispersion-card">
          <h3>Tabla completa de estadísticos ({filterContext.label})</h3>
          <DataTable rows={[xSummary, ySummary]} keyOfRow={item => item.role} label="Resumen numérico de tendencia central, dispersión y forma" columns={[
            { label: 'Variable', render: item => `${item.shortRole} · ${item.label} (${item.unit})` },
            { label: 'n', render: item => integer(item.stats.n), align: 'right' },
            { label: 'Media', render: item => fmtStat(item.central.mean), align: 'right' },
            { label: 'Mediana (Q₂)', render: item => fmtStat(item.central.median), align: 'right' },
            { label: 'Moda ag.', render: item => fmtStat(item.central.groupedMode), align: 'right' },
            { label: 'Media geom.', render: item => fmtStat(item.central.geometricMean), align: 'right' },
            { label: 'Media arm.', render: item => fmtStat(item.central.harmonicMean), align: 'right' },
            { label: 'Q₁', render: item => fmtStat(item.stats.q1), align: 'right' },
            { label: 'Q₃', render: item => fmtStat(item.stats.q3), align: 'right' },
            { label: 'RIC', render: item => fmtStat(item.stats.iqr), align: 'right' },
            { label: 'Rango', render: item => fmtStat(item.stats.range), align: 'right' },
            { label: 'Varianza (s²)', render: item => fmtStat(item.stats.variance), align: 'right' },
            { label: 'Desv. est. (s)', render: item => fmtStat(item.stats.stdDev), align: 'right' },
            { label: 'CV', render: item => percent(item.stats.cv), align: 'right' },
            { label: 'Asim. Pearson', render: item => fmtStat(item.stats.pearsonSkewness), align: 'right' },
            { label: 'Asim. (g₁)', render: item => fmtStat(item.stats.skewness), align: 'right' },
            { label: 'Curtosis (g₂)', render: item => fmtStat(item.stats.kurtosis), align: 'right' },
          ]} />
          <Details title="Fórmulas y criterio metodológico (NA ≠ 0)">
            <ul>
              <li><strong>Ausencia de datos (NA ≠ 0):</strong> los registros con «Sin dato» o valores ausentes se excluyen del cálculo y nunca se rellenan con 0, porque 0 sí es un dato y alteraría la media, la varianza y el CV.</li>
              <li><strong>Tendencia central:</strong> Media aritmética x̄ = Σxᵢ/n; Mediana = valor central (50 %); Moda = valor o clase más frecuente (puede no existir en datos continuos sin agrupar o ser multimodal; la moda agrupada aplica Czuber sobre clases de Sturges hasta P₉₅ para evitar que los extremos aplasten el histograma); Media geométrica = (∏xᵢ)^(1/n), útil en escalas asimétricas positivas; Media armónica H = n / Σ(1/xᵢ), útil en razones y tasas (como USD/m²) y válida solo cuando todos los valores son positivos (sin ceros).</li>
              <li><strong>Dispersión:</strong> Rango = máx − mín; Varianza muestral s² = Σ(xᵢ − x̄)²/(n − 1); Desviación estándar s = √s²; CV = (s/x̄)×100 % (&lt; 15 % indica datos muy controlados y homogéneos).</li>
              <li><strong>Forma:</strong> Asimetría de Pearson Aₛ = 3(x̄ − Mediana)/s; Asimetría por momentos (sin ajuste muestral) g₁ = Σ(xᵢ − x̄)³ / (n · s³); Curtosis (exceso sin ajuste muestral) g₂ = [Σ(xᵢ − x̄)⁴ / (n · s⁴)] − 3 (≈ 0 mesocúrtica; &gt; 0 leptocúrtica; &lt; 0 platicúrtica).</li>
            </ul>
          </Details>
        </div>
      </>}
    </>}
    <div className="next-action">
      <span className="next-hint">Siguiente paso del análisis</span>
      <div className="next-buttons">
        <a className="button ghost" href="#estadisticas">← Variables y modelo</a>
        <a className="button" href="#simulador-regresion">Probar la recta y ver los residuos →</a>
      </div>
    </div>
  </section>
}
