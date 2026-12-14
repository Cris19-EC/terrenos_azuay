import { useMemo, useState } from 'react'
import type { FilterContext } from '../analysis/filters'
import { compact, integer, percent, statistic } from '../analysis/format'
import { dispersion, quantile, sorted, type DispersionStats } from '../analysis/statistics'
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
}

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
        <small>Media {fmtStat(stats.mean)} vs. Mediana {fmtStat(stats.median)}</small>
      </div>
      <div>
        <dt>Coeficiente de variación (CV)</dt>
        <dd>{percent(stats.cv)}</dd>
        <span className="dispersion-cv-tag" data-high={highCv}>Dispersión {level.toLowerCase()}</span>
      </div>
    </dl>
    <div className="shape-strip" aria-label={`Medidas de forma de ${item.label}`}>
      <div>
        <span className="shape-label">Asimetría de Pearson</span>
        <strong>{fmtStat(stats.pearsonSkewness)}</strong>
        <span className="shape-tag">{skewLabel(stats.pearsonSkewness)}</span>
      </div>
      <div>
        <span className="shape-label">Curtosis (exceso)</span>
        <strong>{fmtStat(stats.kurtosis)}</strong>
        <span className="shape-tag">{kurtosisLabel(stats.kurtosis)}</span>
      </div>
    </div>
    <p className="model-sample">
      {stats.cv === null ? 'Se requieren al menos dos registros válidos para medir la dispersión.'
        : stats.cv >= 0.60
          ? `La desviación estándar equivale al ${percent(stats.cv)} de la media; por la cola derecha, la mediana (${fmtStat(stats.median)} ${unit}) representa mejor al lote típico que la media (${fmtStat(stats.mean)} ${unit}).`
          : `La desviación estándar representa el ${percent(stats.cv)} de la media (variabilidad ${level.toLowerCase()}).`}
      {cvShift && ' ' + cvShift}
    </p>
  </article>
}

function RangeSpreadChart({ x, y }: { x: VariableSummary; y: VariableSummary }) {
  const x0 = 28
  const x1 = 532
  const width = x1 - x0
  const tracks = [
    { item: x, y: 56, color: '#214d81' },
    { item: y, y: 146, color: '#a5283e' },
  ]
  return <figure className="card chart-card model-figure">
    <figcaption>
      <h3>Rango y desviación estándar respecto a la media</h3>
      <p>Cada pista normaliza los valores entre su mínimo y máximo para visualizar la concentración alrededor de la media (± 1 s) frente a la mediana.</p>
    </figcaption>
    <svg className="dispersion-chart" viewBox="0 0 560 222" role="img" aria-label="Rango, banda de desviación estándar, media y mediana de ambas variables">
      {tracks.map(({ item, y: cy, color }) => {
        const { stats, unit } = item
        const span = stats.range ?? 0
        const canDraw = span > 0 && stats.min !== null && stats.max !== null && stats.mean !== null && stats.stdDev !== null && stats.median !== null
        const pos = (v: number) => x0 + ((v - stats.min!) / span) * width
        const bandLow = canDraw ? pos(Math.max(stats.min!, stats.mean! - stats.stdDev!)) : x0
        const bandHigh = canDraw ? pos(Math.min(stats.max!, stats.mean! + stats.stdDev!)) : x0
        const meanX = canDraw ? pos(stats.mean!) : x0
        const medianX = canDraw ? pos(stats.median!) : x0
        const meanLabelX = Math.min(Math.max(meanX, x0 + 95), x1 - 95)
        return <g key={item.role}>
          <text x={x0} y={cy - 27} fontSize="12.5" fontWeight="700" fill="#102b4e">
            {item.shortRole} · {item.label} ({unit})
          </text>
          <rect x={x0} y={cy - 3} width={width} height={6} rx={3} fill="#dce5f1" />
          {canDraw && <>
            {item.values.map((v, idx) => <line key={idx} x1={pos(v)} x2={pos(v)} y1={cy - 7} y2={cy + 7}
              stroke={color} strokeOpacity="0.22" strokeWidth="1.2" />)}
            <rect x={bandLow} y={cy - 11} width={Math.max(4, bandHigh - bandLow)} height={22} rx={4}
              fill={color} fillOpacity="0.16" stroke={color} strokeOpacity="0.55" strokeWidth="1.2" />
            <line x1={meanX} x2={meanX} y1={cy - 15} y2={cy + 15} stroke="#102b4e" strokeWidth="2.6" />
            <polygon points={`${medianX},${cy - 6} ${medianX + 6},${cy} ${medianX},${cy + 6} ${medianX - 6},${cy}`}
              fill="#a5283e" stroke="#ffffff" strokeWidth="1.2" />
            <text x={x0} y={cy + 29} fontSize="11" fill="#4b5e74">Mín: {fmtCompact(stats.min)}</text>
            <text x={meanLabelX} y={cy + 29} fontSize="11" fontWeight="650" textAnchor="middle" fill="#102b4e">
              Media: {fmtCompact(stats.mean)} (±{fmtCompact(stats.stdDev)})
            </text>
            <text x={x1} y={cy + 29} fontSize="11" textAnchor="end" fill="#4b5e74">Máx: {fmtCompact(stats.max)}</text>
          </>}
        </g>
      })}
      <g transform="translate(28 206)" fontSize="11" fill="#4b5e74">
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
      Cuando la asimetría es positiva, los valores altos jalan la media por encima de la mediana y amplían la banda ± 1 DE.
    </ChartConclusion>
  </figure>
}

function CvComparisonChart({ x, y, filterContext }: { x: VariableSummary; y: VariableSummary; filterContext: FilterContext }) {
  const x0 = 152
  const x1 = 482
  const span = x1 - x0
  const xCv = x.stats.cv ?? 0
  const yCv = y.stats.cv ?? 0
  const maxCv = Math.max(0.4, xCv * 1.18, yCv * 1.18)
  const barW = (value: number) => Math.max(2, (value / maxCv) * span)
  const refs = [0.15, 0.30, ...(maxCv >= 0.65 ? [0.60] : [])]
  const higher = xCv === yCv ? null : xCv > yCv ? x : y

  return <figure className="card chart-card model-figure">
    <figcaption>
      <h3>Homogeneidad y control: Coeficiente de variación (CV)</h3>
      <p>Medida adimensional para comparar dispersión entre distintas unidades. Valores más cercanos a 0 % indican datos más homogéneos y controlados.</p>
    </figcaption>
    <svg className="dispersion-chart" viewBox="0 0 560 222" role="img" aria-label="Comparación del coeficiente de variación entre variable explicativa y respuesta">
      {refs.map(ref => {
        const rx = x0 + (ref / maxCv) * span
        return <g key={ref}>
          <line x1={rx} x2={rx} y1={28} y2={166} stroke="#b5c6dc" strokeDasharray="4 3" strokeWidth="1.2" />
          <text x={rx} y={20} fontSize="11" textAnchor="middle" fill="#4b5e74">{integer(ref * 100)} %</text>
        </g>
      })}
      <line x1={x0} x2={x0} y1={28} y2={166} stroke="#8498b1" strokeWidth="1.2" />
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
      <text x={x0} y={196} fontSize="11" fill="#4b5e74">
        Referencia: &lt; 15 % muy controlada · 15–30 % moderada · 30–60 % alta · &gt; 60 % muy heterogénea
      </text>
    </svg>
    <ChartConclusion>
      En <strong>{filterContext.label}</strong>, {higher
        ? `«${higher.label}» presenta mayor dispersión relativa (${percent(higher.stats.cv)}), mientras que la otra variable es más controlada (${percent((higher === x ? y : x).stats.cv)}).`
        : 'ambas variables muestran exactamente el mismo coeficiente de variación.'}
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
  const [percentile, setPercentile] = useState(75)
  const xValues = useMemo(() => validValues(rows, xField), [rows, xField])
  const yValues = useMemo(() => validValues(rows, yField), [rows, yField])
  const baseXStats = useMemo(() => filterContext.isFiltered ? dispersion(validValues(allRows, xField)) : null, [filterContext.isFiltered, allRows, xField])
  const baseYStats = useMemo(() => filterContext.isFiltered ? dispersion(validValues(allRows, yField)) : null, [filterContext.isFiltered, allRows, yField])

  const xSummary: VariableSummary = {
    role: 'X · Variable explicativa',
    shortRole: 'X',
    field: xField,
    label: numericFields[xField].label,
    unit: numericFields[xField].unit,
    values: xValues,
    stats: dispersion(xValues),
    baseStats: baseXStats,
  }
  const ySummary: VariableSummary = {
    role: 'Y · Variable respuesta',
    shortRole: 'Y',
    field: yField,
    label: numericFields[yField].label,
    unit: numericFields[yField].unit,
    values: yValues,
    stats: dispersion(yValues),
    baseStats: baseYStats,
  }

  const orderedX = useMemo(() => sorted(xValues), [xValues])
  const orderedY = useMemo(() => sorted(yValues), [yValues])
  const pkX = quantile(orderedX, percentile / 100)
  const pkY = quantile(orderedY, percentile / 100)

  return <section className="dispersion-section" aria-label="Medidas de dispersión y forma de las variables">
    {rows.length < 2 ? <p className="model-warning card">Se necesitan al menos 2 registros filtrados para calcular rango, varianza, desviación estándar, CV y medidas de forma.</p> : <>
      <div className="dispersion-grid">
        <DispersionCard item={xSummary} filterContext={filterContext} />
        <DispersionCard item={ySummary} filterContext={filterContext} />
      </div>
      <div className="charts-grid">
        <RangeSpreadChart x={xSummary} y={ySummary} />
        <CvComparisonChart x={xSummary} y={ySummary} filterContext={filterContext} />
      </div>
      <Details className="card model-method" title="Explorar percentiles (P₁ a P₉₉) y cuartiles (Q₁, Q₂, Q₃)">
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
      </Details>
      <Details className="card model-method" title="Fórmulas, regla NA ≠ 0 y tabla resumen de dispersión y forma">
        <ul>
          <li><strong>Ausencia de datos (NA ≠ 0):</strong> los registros con «Sin dato» o valores ausentes se excluyen del cálculo y nunca se rellenan con 0, porque 0 sí es un dato y alteraría la media, la varianza y el CV.</li>
          <li><strong>Rango:</strong> máx − mín. <strong>Varianza muestral (s²):</strong> Σ(xᵢ − x̄)² / (n − 1). <strong>Desviación estándar (s):</strong> √s².</li>
          <li><strong>Coeficiente de variación (CV):</strong> (s / x̄) × 100 %. Adimensional; valores menores a 15 % indican datos muy homogéneos y controlados.</li>
          <li><strong>Asimetría de Pearson:</strong> Aₛ = 3(x̄ − Mediana) / s. Valores positivos indican cola hacia la derecha (lotes muy grandes o muy costosos que elevan la media). También se reporta la asimetría muestral g₁.</li>
          <li><strong>Curtosis (exceso g₂):</strong> mide el apuntamiento respecto a la distribución normal (g₂ ≈ 0 mesocúrtica; g₂ &gt; 0 leptocúrtica; g₂ &lt; 0 platicúrtica).</li>
        </ul>
        <DataTable rows={[xSummary, ySummary]} keyOfRow={item => item.role} label="Resumen numérico de dispersión, cuartiles y forma" columns={[
          { label: 'Variable', render: item => `${item.shortRole} · ${item.label} (${item.unit})` },
          { label: 'n', render: item => integer(item.stats.n), align: 'right' },
          { label: 'Media', render: item => fmtStat(item.stats.mean), align: 'right' },
          { label: 'Mediana (Q₂)', render: item => fmtStat(item.stats.median), align: 'right' },
          { label: 'Q₁', render: item => fmtStat(item.stats.q1), align: 'right' },
          { label: 'Q₃', render: item => fmtStat(item.stats.q3), align: 'right' },
          { label: 'RIC', render: item => fmtStat(item.stats.iqr), align: 'right' },
          { label: 'Rango', render: item => fmtStat(item.stats.range), align: 'right' },
          { label: 'Desv. est. (s)', render: item => fmtStat(item.stats.stdDev), align: 'right' },
          { label: 'CV', render: item => percent(item.stats.cv), align: 'right' },
          { label: 'Asim. Pearson', render: item => fmtStat(item.stats.pearsonSkewness), align: 'right' },
          { label: 'Asim. (g₁)', render: item => fmtStat(item.stats.skewness), align: 'right' },
          { label: 'Curtosis (g₂)', render: item => fmtStat(item.stats.kurtosis), align: 'right' },
        ]} />
      </Details>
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
