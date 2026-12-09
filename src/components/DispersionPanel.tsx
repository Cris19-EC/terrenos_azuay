import { compact, integer, percent, statistic } from '../analysis/format'
import { dispersion, type DispersionStats } from '../analysis/statistics'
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
}

function DispersionCard({ item }: { item: VariableSummary }) {
  const { stats, unit } = item
  const level = cvLevel(stats.cv)
  const highCv = stats.cv !== null && stats.cv >= 0.60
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
        <dt>Coeficiente de variación</dt>
        <dd>{percent(stats.cv)}</dd>
        <span className="dispersion-cv-tag" data-high={highCv}>Dispersión {level.toLowerCase()}</span>
      </div>
    </dl>
    <p className="model-sample">
      {stats.cv === null ? 'Se requieren al menos dos registros válidos para medir la dispersión.'
        : stats.cv >= 0.60
          ? `La desviación estándar equivale al ${percent(stats.cv)} de la media, lo que evidencia terrenos muy heterogéneos en ${item.label.toLowerCase()}.`
          : `La desviación estándar representa el ${percent(stats.cv)} de la media (variabilidad ${level.toLowerCase()}).`}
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
      <p>Cada pista normaliza los valores entre su mínimo y máximo para visualizar la concentración alrededor de la media (± 1 s).</p>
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
      Tanto el rango como ±1 desviación estándar muestran cuánto se alejan los lotes extremos respecto a la media y por qué la mediana difiere cuando hay valores altos.
    </ChartConclusion>
  </figure>
}

function CvComparisonChart({ x, y }: { x: VariableSummary; y: VariableSummary }) {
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
      <h3>Dispersión relativa: Coeficiente de variación (CV)</h3>
      <p>Al dividir la desviación estándar entre la media, permite comparar la variabilidad entre variables con distintas unidades.</p>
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
        Referencia: &lt; 15 % baja · 15–30 % moderada · 30–60 % alta · &gt; 60 % muy alta
      </text>
    </svg>
    <ChartConclusion>
      {higher
        ? `«${higher.label}» presenta mayor dispersión relativa (${percent(higher.stats.cv)}), lo que explica parte de la dispersión alrededor de la recta de regresión.`
        : 'Ambas variables muestran exactamente el mismo coeficiente de variación en los registros filtrados.'}
    </ChartConclusion>
  </figure>
}

export function DispersionPanel({ rows, xField, yField }: { rows: Land[]; xField: NumericField; yField: NumericField }) {
  const xValues = validValues(rows, xField)
  const yValues = validValues(rows, yField)
  const xSummary: VariableSummary = {
    role: 'X · Variable explicativa',
    shortRole: 'X',
    field: xField,
    label: numericFields[xField].label,
    unit: numericFields[xField].unit,
    values: xValues,
    stats: dispersion(xValues),
  }
  const ySummary: VariableSummary = {
    role: 'Y · Variable respuesta',
    shortRole: 'Y',
    field: yField,
    label: numericFields[yField].label,
    unit: numericFields[yField].unit,
    values: yValues,
    stats: dispersion(yValues),
  }

  return <section className="dispersion-section" aria-label="Medidas de dispersión de las variables">
    {rows.length < 2 ? <p className="model-warning card">Se necesitan al menos 2 registros filtrados para calcular rango, varianza, desviación estándar y CV.</p> : <>
      <div className="dispersion-grid">
        <DispersionCard item={xSummary} />
        <DispersionCard item={ySummary} />
      </div>
      <div className="charts-grid">
        <RangeSpreadChart x={xSummary} y={ySummary} />
        <CvComparisonChart x={xSummary} y={ySummary} />
      </div>
      <Details className="card model-method" title="Fórmulas y tabla resumen de dispersión">
        <ul>
          <li><strong>Rango:</strong> máx − mín. Mide la amplitud total entre el valor más bajo y el más alto observados.</li>
          <li><strong>Varianza muestral (s²):</strong> Σ(xᵢ − x̄)² / (n − 1). Promedia las desviaciones cuadráticas respecto a la media.</li>
          <li><strong>Desviación estándar (s):</strong> √s². Expresa la dispersión típica en la misma unidad de la variable.</li>
          <li><strong>Coeficiente de variación (CV):</strong> (s / x̄) × 100 %. Permite comparar la variabilidad relativa entre metraje y precio.</li>
        </ul>
        <DataTable rows={[xSummary, ySummary]} keyOfRow={item => item.role} label="Resumen numérico de dispersión" columns={[
          { label: 'Variable', render: item => `${item.shortRole} · ${item.label} (${item.unit})` },
          { label: 'n', render: item => integer(item.stats.n), align: 'right' },
          { label: 'Media', render: item => fmtStat(item.stats.mean), align: 'right' },
          { label: 'Rango', render: item => fmtStat(item.stats.range), align: 'right' },
          { label: 'Varianza (s²)', render: item => fmtStat(item.stats.variance), align: 'right' },
          { label: 'Desv. estándar (s)', render: item => fmtStat(item.stats.stdDev), align: 'right' },
          { label: 'CV', render: item => percent(item.stats.cv), align: 'right' },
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
