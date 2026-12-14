import type { FilterContext } from '../analysis/filters'
import { integer, percent, statistic } from '../analysis/format'
import { fitRegression, pearsonDescription, type Pearson } from '../analysis/regression'
import { ChartConclusion, Details } from './common'

type RegressionResult = ReturnType<typeof fitRegression>

function explainR(r: number, xLabel: string, yLabel: string) {
  const abs = Math.abs(r)
  const dir = r >= 0 ? 'positiva' : 'negativa'
  const move = r >= 0 ? 'subir' : 'bajar'
  if (abs < 0.1) return `Prácticamente no hay relación lineal entre «${xLabel}» y «${yLabel}»: conocer una casi no ayuda a anticipar la otra con una recta.`
  if (abs < 0.3) return `Tendencia lineal ${dir} débil: cuando sube «${xLabel}» tiende a ${move} «${yLabel}», pero con mucha dispersión alrededor de la recta.`
  if (abs < 0.7) return `Tendencia lineal ${dir} moderada: «${xLabel}» explica una parte visible de cómo cambia «${yLabel}», aunque influyen otros factores.`
  return `Tendencia lineal ${dir} fuerte: ambas variables se mueven de forma muy consistente a lo largo de la recta.`
}

function FilterBaselineComparison({
  pearson,
  fit,
  basePearson,
  baseFit,
  filterContext,
}: {
  pearson: Pearson
  fit: RegressionResult
  basePearson: Pearson | null
  baseFit: RegressionResult | null
  filterContext: FilterContext
}) {
  if (!filterContext.isFiltered) return null
  const parts: string[] = []
  if (pearson.ok && basePearson?.ok) {
    const diffR = pearson.r - basePearson.r
    const trendR = Math.abs(diffR) < 0.01 ? 'prácticamente igual que' : Math.abs(pearson.r) > Math.abs(basePearson.r) ? 'más fuerte que' : 'más débil que'
    parts.push(`correlación r = ${statistic(pearson.r)} (${trendR} en toda la base: ${statistic(basePearson.r)})`)
  }
  if (fit.ok && baseFit?.ok) {
    const pp = (fit.rSquared - baseFit.rSquared) * 100
    const sign = pp >= 0 ? '+' : '−'
    const ppText = Math.abs(pp) < 0.1 ? 'sin cambio apreciable' : `${sign}${statistic(Math.abs(pp))} puntos porcentuales`
    parts.push(`R² = ${percent(fit.rSquared)} (${ppText} frente al global de ${percent(baseFit.rSquared)})`)
  }
  if (!parts.length) return null
  return <> Frente a toda la base sin filtros, con «{filterContext.label}» se observa {parts.join(' y ')}.</>
}

export function AssociationVisual({
  pearson,
  fit,
  basePearson,
  baseFit,
  pearsonXLabel,
  pearsonYLabel,
  targetLabel,
  simplePair,
  filterContext,
  compact = false,
}: {
  pearson: Pearson
  fit: RegressionResult
  basePearson: Pearson | null
  baseFit: RegressionResult | null
  pearsonXLabel: string
  pearsonYLabel: string
  targetLabel: string
  simplePair: boolean
  filterContext: FilterContext
  compact?: boolean
}) {
  const x0 = 20
  const x1 = 340
  const width = x1 - x0
  const mid = x0 + width / 2
  const posR = (r: number) => mid + r * (width / 2)
  const posR2 = (r2: number) => x0 + Math.min(1, Math.max(0, r2)) * width
  const count = fit.ok ? fit.n : pearson.ok ? pearson.n : 0

  return <section className="card association-visual" aria-label="Resumen visual de correlación r y determinación R²">
    <div className="association-head">
      <div>
        <span className="eyebrow">Lectura integrada de asociación y ajuste</span>
        <h3>Correlación lineal (r) y Determinación (R²)</h3>
      </div>
      <div className="filter-scope-pill" data-filtered={filterContext.isFiltered}>
        <strong>{filterContext.isFiltered ? 'Filtro activo' : 'Base completa'}</strong>
        <span>{filterContext.label}</span>
        {count > 0 && <em>n = {integer(count)}</em>}
      </div>
    </div>

    <div className="r-visual-grid">
      <div className="r-visual-card">
        <div className="r-visual-top">
          <div>
            <span className="r-visual-label">Correlación de Pearson (r)</span>
            <strong className="r-visual-value" data-testid="visual-r">{pearson.ok ? statistic(pearson.r) : '—'}</strong>
          </div>
          {pearson.ok && <span className="r-strength-badge" data-neg={pearson.r < 0}>{pearsonDescription(pearson.r)}</span>}
        </div>
        {pearson.ok ? <>
          <svg className="r-gauge" viewBox="0 0 360 92" role="img" aria-label={`Gráfica de correlación de Pearson r = ${statistic(pearson.r)} en escala de −1 a +1`}>
            {[
              { from: -1, to: -0.7, fill: '#fbe7eb' },
              { from: -0.7, to: -0.3, fill: '#f7eef2' },
              { from: -0.3, to: -0.1, fill: '#f4f6fa' },
              { from: -0.1, to: 0.1, fill: '#e9eef5' },
              { from: 0.1, to: 0.3, fill: '#f4f6fa' },
              { from: 0.3, to: 0.7, fill: '#edf3fa' },
              { from: 0.7, to: 1, fill: '#dfeaf8' },
            ].map(seg => <rect key={seg.from} x={posR(seg.from)} y={26} width={posR(seg.to) - posR(seg.from)} height={16} fill={seg.fill} />)}
            <rect x={x0} y={26} width={width} height={16} rx={5} fill="none" stroke="#c8d6e8" strokeWidth="1" />
            <line x1={mid} x2={mid} y1={21} y2={47} stroke="#697d96" strokeWidth="1.2" />
            <rect x={Math.min(mid, posR(pearson.r))} y={28} width={Math.max(2, Math.abs(posR(pearson.r) - mid))} height={12} rx={4}
              fill={pearson.r >= 0 ? '#214d81' : '#a5283e'} />
            <circle cx={posR(pearson.r)} cy={34} r={5.8} fill={pearson.r >= 0 ? '#102b4e' : '#a5283e'} stroke="#ffffff" strokeWidth="1.8" />
            {filterContext.isFiltered && basePearson?.ok && (() => {
              const bx = posR(basePearson.r)
              const lx = Math.min(Math.max(bx, 48), 312)
              return <g>
                <line x1={bx} x2={bx} y1={18} y2={50} stroke="#4b5e74" strokeWidth="1.5" strokeDasharray="3 2" />
                <text x={lx} y={13} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#4b5e74">Global ({statistic(basePearson.r)})</text>
              </g>
            })()}
            {[-1, -0.7, -0.3, 0, 0.3, 0.7, 1].map(tick => <text key={tick} x={posR(tick)} y={60} textAnchor="middle" fontSize="9.5" fill="#4b5e74">
              {tick > 0 ? '+' + statistic(tick) : statistic(tick)}
            </text>)}
            <text x={x0} y={80} fontSize="10" fill="#a5283e" fontWeight="650">Negativa</text>
            <text x={mid} y={80} textAnchor="middle" fontSize="10" fill="#4b5e74">Casi nula</text>
            <text x={x1} y={80} textAnchor="end" fontSize="10" fill="#214d81" fontWeight="650">Positiva</text>
          </svg>
          <p className="r-visual-note">{explainR(pearson.r, pearsonXLabel, pearsonYLabel)}</p>
          <p className="r-visual-subnote">r va de −1 a +1, mide solo relación lineal y no prueba causalidad.</p>
        </> : <p className="model-warning">{pearson.message}</p>}
      </div>

      <div className="r-visual-card">
        <div className="r-visual-top">
          <div>
            <span className="r-visual-label">Coeficiente de determinación (R²)</span>
            <strong className="r-visual-value" data-testid="visual-r2">{fit.ok ? percent(fit.rSquared) : '—'}</strong>
          </div>
          <div className="r-visual-badges">
            {fit.ok && <span className="r-adj-badge">R² ajustado: {statistic(fit.adjustedR2)}</span>}
            {simplePair && pearson.ok && fit.ok && pearson.n === fit.n && <span className="r-eq-badge">R² = r²</span>}
          </div>
        </div>
        {fit.ok ? <>
          <svg className="r-gauge" viewBox="0 0 360 92" role="img" aria-label={`Gráfica de R²: ${percent(fit.rSquared)} explicado por el modelo y ${percent(1 - fit.rSquared)} por otros factores`}>
            <rect x={x0} y={26} width={width} height={18} rx={6} fill="#dce6f2" />
            <rect x={x0} y={26} width={Math.max(fit.rSquared > 0 ? 4 : 0, fit.rSquared * width)} height={18} rx={6} fill="#102b4e" />
            {filterContext.isFiltered && baseFit?.ok && (() => {
              const bx = posR2(baseFit.rSquared)
              const lx = Math.min(Math.max(bx, 48), 312)
              return <g>
                <line x1={bx} x2={bx} y1={18} y2={50} stroke="#a5283e" strokeWidth="1.6" strokeDasharray="3 2" />
                <text x={lx} y={13} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#a5283e">Global ({percent(baseFit.rSquared)})</text>
              </g>
            })()}
            {[0, 0.25, 0.5, 0.75, 1].map(tick => <text key={tick} x={posR2(tick)} y={60} textAnchor="middle" fontSize="9.5" fill="#4b5e74">
              {integer(tick * 100)} %
            </text>)}
            <rect x={x0} y={71} width="11" height="11" rx="2.5" fill="#102b4e" />
            <text x={x0 + 16} y={80} fontSize="10" fontWeight="680" fill="#102b4e">Explicado: {percent(fit.rSquared)}</text>
            <rect x={182} y={71} width="11" height="11" rx="2.5" fill="#dce6f2" stroke="#b9c8dc" />
            <text x={198} y={80} fontSize="10" fill="#4b5e74">Otros factores: {percent(1 - fit.rSquared)}</text>
          </svg>
          <p className="r-visual-note">
            La recta explica el <strong>{percent(fit.rSquared)}</strong> de la variación de <strong>{targetLabel}</strong>; el <strong>{percent(1 - fit.rSquared)}</strong> restante se debe a otros factores (parroquia, zona, servicios) o relación no lineal.
          </p>
          <p className="r-visual-subnote">R² ajustado ({statistic(fit.adjustedR2)}) penaliza añadir variables que no mejoran realmente el ajuste.</p>
        </> : <p className="model-warning">{fit.message}</p>}
      </div>
    </div>

    {!compact && (pearson.ok || fit.ok) && <>
      <ChartConclusion>
        {fit.ok ? <>
          Con el alcance <strong>{filterContext.label}</strong> ({integer(fit.n)} registros válidos), el modelo explica el <strong>{percent(fit.rSquared)}</strong> de la variación de «{targetLabel}» y el <strong>{percent(1 - fit.rSquared)}</strong> restante depende de otros factores no incluidos o de relaciones no lineales.
          <FilterBaselineComparison pearson={pearson} fit={fit} basePearson={basePearson} baseFit={baseFit} filterContext={filterContext} />
          {fit.rSquared < 0.3 && ' Como R² está por debajo del 30 %, una recta global por sí sola tiene poder explicativo limitado: prueba desagregar por parroquia/zona o evaluar modelos no lineales.'}
        </> : pearson.ok && <>
          Con el alcance <strong>{filterContext.label}</strong> ({integer(pearson.n)} pares), se observa {pearsonDescription(pearson.r).toLowerCase()} (r = {statistic(pearson.r)}).
          <FilterBaselineComparison pearson={pearson} fit={fit} basePearson={basePearson} baseFit={baseFit} filterContext={filterContext} />
        </>}
      </ChartConclusion>
      <Details title="Guía rápida: cómo interpretar r, R² y la covarianza">
        <ul className="guide-bullets">
          <li><strong>Covarianza muestral:</strong> indica el sentido conjunto en que varían X e Y (positiva si suben juntas, negativa si van en sentidos opuestos), expresada en las unidades originales del producto.</li>
          <li><strong>Correlación de Pearson (r):</strong> estandariza la covarianza entre −1 y +1 para eliminar unidades. Escala: |r| &lt; 0,10 casi nula · 0,10–0,29 débil · 0,30–0,69 moderada · ≥ 0,70 fuerte.</li>
          <li><strong>Determinación (R²):</strong> porcentaje de la variabilidad de Y explicado por la recta (0 % a 100 %). En regresión simple se cumple exactamente R² = r². Referencia: &lt; 30 % limitado · 30–70 % moderado · ≥ 70 % alto.</li>
        </ul>
      </Details>
    </>}
  </section>
}
