import { useMemo, useState } from 'react'
import { integer, percent, statistic } from '../analysis/format'
import { correlate, fitRegression, pearsonDescription, type Fit } from '../analysis/regression'
import { categoryKeys, modelFields, modelRules, numericFields, numericKeys, numericLabel, type AnalysisSelection, type ModelField, type NumericField } from '../analysis/regressionFields'
import type { Land } from '../types'
import { DataTable, Details, SectionTitle } from './common'
import { coefficientUnit, describeCoefficient, RegressionCharts } from './RegressionCharts'

function NumericSelect({ label, value, omit, onChange }: {
  label: string; value: NumericField; omit?: NumericField; onChange: (field: NumericField) => void
}) {
  return <label className="model-select">{label}<select value={value} onChange={event => onChange(event.target.value as NumericField)}>
    {numericKeys.filter(key => key !== omit).map(key => <option key={key} value={key}>{numericLabel(key)}</option>)}
  </select></label>
}

function SampleNote({ n, excluded, label }: { n: number; excluded: number; label: string }) {
  return <p className="model-sample"><strong>{integer(n)} {label}</strong> · {integer(excluded)} filas excluidas por datos faltantes o inválidos en las variables elegidas.</p>
}

function Coefficients({ fit }: { fit: Fit }) {
  const targetUnit = numericFields[fit.target].unit
  const coefficients = [{ label: 'θ₀ · Intercepto', value: fit.intercept, unit: targetUnit }, ...fit.terms.map((term, index) => ({
    label: `θ${index + 1} · ${term.label}`, value: term.coefficient,
    unit: coefficientUnit(fit, term),
  }))]
  return <Details title="Ver coeficientes y categorías de referencia">
    <p>El modelo suma el intercepto y el producto de cada explicativa por su coeficiente.</p>
    {fit.references.length > 0 && <p>La categoría indicada en cada término vale 1 cuando aparece y 0 en las demás filas. La referencia se elige por orden de nombre entre las categorías con datos completos. {fit.references.map(reference => `${modelFields[reference.field].label} → ${reference.level}`).join(' · ')}.</p>}
    <DataTable rows={coefficients} keyOfRow={row => row.label} label="Coeficientes de la regresión" columns={[
      { label: 'Término', render: row => row.label },
      { label: 'Coeficiente', render: row => statistic(row.value), align: 'right' },
      { label: 'Unidad', render: row => row.unit },
    ]} />
  </Details>
}

function RegressionReading({ fit }: { fit: Fit }) {
  const [selection, setSelection] = useState('r2')
  const target = numericFields[fit.target]
  const rmse = Math.sqrt(fit.loss) * Math.SQRT2
  const measures = [
    { id: 'r2', label: 'R²', conclusion: `El modelo explica el ${percent(fit.rSquared)} de la variación observada de «${target.label}».` },
    { id: 'adjusted', label: 'R² ajustado', conclusion: fit.adjustedR2 < 0
      ? `R² ajustado de ${statistic(fit.adjustedR2)}. Tras penalizar los coeficientes, el ajuste queda por debajo de la referencia de la media.`
      : `R² ajustado de ${statistic(fit.adjustedR2)} tras penalizar la cantidad de coeficientes.` },
    { id: 'rmse', label: 'Error del ajuste (RMSE)', conclusion: `El error del ajuste, medido con RMSE, es de ${statistic(rmse)} ${target.unit}.` },
  ]
  const terms = fit.terms.map(term => ({ id: `coefficient:${term.field}:${term.level ?? ''}`, label: term.label,
    conclusion: describeCoefficient(fit, term) }))
  const current = [...measures, ...terms].find(item => item.id === selection) ?? measures[0]

  return <div className="regression-reading">
    <label className="model-select">Estadístico para interpretar
      <select value={current.id} onChange={event => setSelection(event.target.value)} aria-describedby="regression-reading-summary">
        {measures.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        <optgroup label="Coeficientes">{terms.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>
      </select>
    </label>
    <p id="regression-reading-summary" data-testid="regression-conclusion" className="chart-conclusion"><strong>Conclusión</strong> {current.conclusion}</p>
  </div>
}

function isUnitPrice(field: ModelField) {
  return field === 'unitPrice' || field === 'reportedUnitPrice'
}

function relatedByConstruction(fields: ModelField[]) {
  return fields.some(isUnitPrice) && (fields.includes('price') || fields.includes('area') || fields.filter(isUnitPrice).length > 1)
}

export function StatisticalAnalysis({ rows, rejected, parishes, selected, toggleParish, active, selection, update }: {
  rows: Land[]; rejected: number; parishes: string[]; selected: string[]; toggleParish: (parish: string) => void; active: boolean
  selection: AnalysisSelection; update: (selection: Partial<AnalysisSelection>) => void
}) {
  const { pearsonX, pearsonY, target, predictors } = selection
  const pearson = useMemo(() => active ? correlate(rows, pearsonX, pearsonY) : null, [active, rows, pearsonX, pearsonY])
  const fit = useMemo(() => active ? fitRegression(rows, target, predictors) : null, [active, rows, target, predictors])
  const simplePair = fit?.ok && predictors.length === 1 &&
    ((predictors[0] === pearsonX && target === pearsonY) || (predictors[0] === pearsonY && target === pearsonX))
  const usesLinkedFields = relatedByConstruction([target, ...predictors])
  if (!active || !fit || !pearson) return null

  function changeTarget(field: NumericField) {
    update({ target: field, predictors: predictors.filter(key => key !== field) })
  }

  function togglePredictor(field: ModelField) {
    update({ predictors: predictors.includes(field) ? predictors.filter(key => key !== field) : [...predictors, field] })
  }

  return <section className="model-section" aria-labelledby="model-title">
    <SectionTitle id="model-title" eyebrow="Modelo lineal" title="Explora la relación entre variables"
      description="Compara dos medidas con Pearson o ajusta un modelo para estudiar una variable con varias explicativas. Ambas herramientas usan los filtros activos." />
    <div className="model-panels">
      <article className="card model-card" aria-labelledby="pearson-title">
        <h3 id="pearson-title">Correlación de Pearson</h3>
        <p className="model-card-help">Elige dos medidas numéricas. Parroquia, zona y demás categorías se pueden usar en la regresión.</p>
        <div className="model-selects">
          <NumericSelect label="Variable X" value={pearsonX} omit={pearsonY} onChange={field => update({ pearsonX: field })} />
          <NumericSelect label="Variable Y" value={pearsonY} omit={pearsonX} onChange={field => update({ pearsonY: field })} />
        </div>
        <div className="model-result" role="status" aria-live="polite">
          {pearson.ok ? <>
            <p className="model-stat"><span>Coeficiente r</span><strong data-testid="pearson-r">{statistic(pearson.r)}</strong></p>
            <p><strong>{pearsonDescription(pearson.r)}.</strong>{Math.abs(pearson.r) >= 0.1 && (pearson.r > 0
              ? ' En estos registros, ambas medidas tienden a aumentar juntas.'
              : ' En estos registros, al aumentar una medida la otra tiende a disminuir.')}</p>
          </> : <p className="model-warning">{pearson.message}</p>}
          <SampleNote n={pearson.n} excluded={pearson.excluded} label={pearson.ok ? 'pares usados' : 'pares completos'} />
        </div>
        {relatedByConstruction([pearsonX, pearsonY]) && <p className="model-note">El precio por m² calculado se obtiene al dividir el precio total por la superficie. La columna del Excel mide esa misma relación.</p>}
        <Details title="Cómo interpretar r">
          <p>r va de −1 a 1. El signo indica la dirección y el valor absoluto indica la intensidad lineal. La guía usa |r| de menos de 0,10 como casi nula, desde 0,10 como débil, desde 0,30 como moderada y desde 0,70 como fuerte. Las relaciones curvas pueden tener un r cercano a cero.</p>
        </Details>
      </article>
      <article className="card model-card" aria-labelledby="regression-title">
        <h3 id="regression-title">Regresión lineal</h3>
        <p className="model-card-help">Elige una medida objetivo y marca las variables que quieres incluir en el ajuste.</p>
        <NumericSelect label="Variable objetivo" value={target} onChange={changeTarget} />
        <fieldset className="predictor-fields">
          <legend>Variables explicativas</legend>
          <div className="predictor-list">{[...numericKeys, ...categoryKeys].filter(key => key !== target).map(key => <label key={key}>
            <input type="checkbox" checked={predictors.includes(key)} onChange={() => togglePredictor(key)} />{modelFields[key].label}
          </label>)}</div>
        </fieldset>
        <div className="model-result" role="status" aria-live="polite">
          {fit.ok ? <>
            <div className="model-metrics"><p className="model-stat"><span>R²</span><strong data-testid="regression-r2">{statistic(fit.rSquared)}</strong></p>
              <p className="model-stat"><span>R² ajustado</span><strong data-testid="regression-adjusted-r2">{statistic(fit.adjustedR2)}</strong></p></div>
            <RegressionReading fit={fit} />
            {simplePair && pearson.ok && pearson.n === fit.n && <p className="r-squared-equality"><strong>R² = r²</strong> en esta regresión simple con intercepto y los mismos {integer(fit.n)} registros.</p>}
          </> : <p className="model-warning">{fit.message}</p>}
          {predictors.length > 0 && <SampleNote n={fit.n} excluded={fit.excluded} label={fit.ok ? 'registros usados' : 'registros completos'} />}
        </div>
        {usesLinkedFields && <p className="model-note">Precio total, superficie y precio por m² están ligados por cálculo. Si se usan juntos, parte del ajuste puede deberse a esa relación matemática.</p>}
        {fit.ok && <Coefficients fit={fit} />}
      </article>
    </div>
    <Details className="card model-method" title="Cómo se calculan los resultados">
      <ul>
        <li>Pearson usa las filas completas para el par elegido. La regresión usa filas completas en la variable objetivo y todas las explicativas. Se excluyen «Sin dato» y los importes por m² del Excel ausentes o no positivos.</li>
        <li>Los cálculos parten de {integer(rows.length)} registros filtrados. {integer(rejected)} filas de la base completa se rechazaron al validar los campos requeridos, antes de aplicar filtros.</li>
        <li>Se requieren al menos {modelRules.minimumRows} registros completos, variación y, para la regresión, {modelRules.residualDegrees} grados de libertad residuales como mínimo. Las categorías se representan con indicadores frente a una referencia, solo para el modelo.</li>
        <li>R² compara el ajuste por mínimos cuadrados con estimar siempre la media. R² ajustado penaliza los términos añadidos y puede ser negativo. Para comparar modelos, usa la misma variable objetivo y las mismas filas.</li>
        <li>En las gráficas, J = Σ(observado − estimado)² / (2n), la mitad del error cuadrático medio. RMSE = √(2J) y se expresa en unidades de la variable objetivo.</li>
        <li>Los resultados describen los registros filtrados. La causalidad requiere otro diseño de estudio y la capacidad predictiva requiere datos de validación.</li>
      </ul>
    </Details>
    {fit.ok ? <RegressionCharts fit={fit} parishes={parishes} selected={selected} toggleParish={toggleParish} />
      : <p className="model-graphs-empty">Cuando la selección permita ajustar un modelo, aquí aparecerán la recta, las curvas de error y la superficie.</p>}
  </section>
}
