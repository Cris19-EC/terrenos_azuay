import { useMemo, useState } from 'react'
import type { FilterContext } from '../analysis/filters'
import { integer, number, percent, statistic } from '../analysis/format'
import { correlate, fitRegression, pearsonDescription, validateSimpleRegression, type Fit } from '../analysis/regression'
import { categoryKeys, initialAnalysis, isNumeric, modelFields, modelRules, numericFields, numericKeys, numericLabel, type AnalysisSelection, type ModelField, type NumericField } from '../analysis/regressionFields'
import type { Land } from '../types'
import { AssociationVisual } from './AssociationVisual'
import { DataTable, Details, SectionTitle } from './common'
import { DispersionPanel } from './DispersionPanel'
import { coefficientUnit, describeCoefficient, linearEquation, RegressionCharts } from './RegressionCharts'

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
    { id: 'emc', label: 'Error Medio Cuadrático (EMC)', conclusion: `El promedio de los residuos al cuadrado es ${statistic(2 * fit.loss)} (${target.unit})². Su raíz da ${number(rmse)} ${target.unit} en la unidad original.` },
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

function Equation({ fit }: { fit: Fit }) {
  const term = fit.terms[0]
  if (fit.terms.length !== 1 || !isNumeric(term.field)) return null
  const unit = numericFields[fit.target].unit
  return <div className="model-equation">
    <p data-testid="regression-equation"><strong>{linearEquation(fit.intercept, term.coefficient)}</strong></p>
    <p>Ŷ estima {numericFields[fit.target].label.toLocaleLowerCase('es-EC')} ({unit}) a partir de X, {numericFields[term.field].label.toLocaleLowerCase('es-EC')} ({numericFields[term.field].unit}).</p>
    <dl className="equation-terms">
      <div><dt>θ₀ · Intercepto</dt><dd>{number(fit.intercept)} {unit} si X = 0, fuera del rango observado.</dd></div>
      <div><dt>θ₁ · Pendiente</dt><dd>{describeCoefficient(fit, term)}</dd></div>
    </dl>
  </div>
}

function isUnitPrice(field: ModelField) {
  return field === 'unitPrice' || field === 'reportedUnitPrice'
}

function relatedByConstruction(fields: ModelField[]) {
  return fields.some(isUnitPrice) && (fields.includes('price') || fields.includes('area') || fields.filter(isUnitPrice).length > 1)
}

export function StatisticalAnalysis({ rows, allRows, filterContext, rejected, parishes, selected, toggleParish, active, page, selection, update, duplicateGroups }: {
  rows: Land[]; allRows: Land[]; filterContext: FilterContext; rejected: number; parishes: string[]; selected: string[]; toggleParish: (parish: string) => void; active: boolean; page: string; duplicateGroups: number[][]
  selection: AnalysisSelection; update: (selection: Partial<AnalysisSelection>) => void
}) {
  const { pearsonX, pearsonY, target, predictors } = selection
  const pearson = useMemo(() => active ? correlate(rows, pearsonX, pearsonY) : null, [active, rows, pearsonX, pearsonY])
  const fit = useMemo(() => active ? fitRegression(rows, target, predictors) : null, [active, rows, target, predictors])
  const basePearson = useMemo(() => active && filterContext.isFiltered ? correlate(allRows, pearsonX, pearsonY) : null, [active, filterContext.isFiltered, allRows, pearsonX, pearsonY])
  const baseFit = useMemo(() => active && filterContext.isFiltered ? fitRegression(allRows, target, predictors) : null, [active, filterContext.isFiltered, allRows, target, predictors])
  const validation = useMemo(() => fit?.ok ? validateSimpleRegression(fit, duplicateGroups) : null, [fit, duplicateGroups])
  const simplePair = Boolean(fit?.ok && predictors.length === 1 &&
    ((predictors[0] === pearsonX && target === pearsonY) || (predictors[0] === pearsonY && target === pearsonX)))
  const usesLinkedFields = relatedByConstruction([target, ...predictors])
  const studySelected = pearsonX === 'area' && pearsonY === 'price' && target === 'price' && predictors.length === 1 && predictors[0] === 'area'
  if (!active || !fit || !pearson) return null

  function changeTarget(field: NumericField) {
    update({ target: field, predictors: predictors.filter(key => key !== field) })
  }

  function togglePredictor(field: ModelField) {
    update({ predictors: predictors.includes(field) ? predictors.filter(key => key !== field) : [...predictors, field] })
  }

  const firstStep = page === 'estadisticas'
  const sectionMeta: Record<string, { eyebrow: string; title: string; description: string }> = {
    estadisticas: {
      eyebrow: 'Relación entre variables',
      title: studySelected ? 'Metraje y valor económico: correlación y modelo' : 'Correlación y regresión lineal',
      description: studySelected
        ? '¿Cuánto cambia el valor anunciado según la superficie del terreno?'
        : 'Compara dos medidas o estudia otras explicativas con los filtros activos.',
    },
    dispersion: {
      eyebrow: 'Tendencia central, dispersión y forma',
      title: 'Medidas descriptivas y forma de los datos',
      description: 'Explora dispersión, promedio, mediana, moda, asimetría, curtosis y percentiles sobre la selección activa.',
    },
    'simulador-regresion': {
      eyebrow: 'Ajuste interactivo',
      title: 'Recta de regresión y análisis de residuos',
      description: 'Mueve los controles para ver cómo cambia la recta. Un residuo positivo indica que el valor observado supera la estimación.',
    },
    'funcion-costo': {
      eyebrow: 'Optimización de parámetros',
      title: 'Función de costo y superficie 3D (θ₀, θ₁)',
      description: 'El punto más bajo indica los parámetros que minimizan el error. Arrastra la superficie para girarla o usa las flechas del teclado.',
    },
    validacion: {
      eyebrow: 'Evaluación del modelo',
      title: 'Capacidad predictiva y conclusiones',
      description: 'Compara el error de la recta con el de usar solo el promedio. Un error menor en datos reservados indica una mejor estimación en esta prueba.',
    },
  }
  const meta = sectionMeta[page] ?? sectionMeta.estadisticas
  return <section className="model-section" aria-labelledby="model-title">
    <SectionTitle id="model-title" eyebrow={meta.eyebrow} title={meta.title}
      description={meta.description}
      action={!studySelected && <button type="button" className="button ghost small" onClick={() => update(initialAnalysis)}>Volver a metraje y precio</button>} />
    <div hidden={!firstStep}>
    {studySelected && <dl className="study-variables">
      <div><dt>X · Explicativa cuantitativa</dt><dd>Metraje del terreno (m²)</dd></div>
      <div><dt>Y · Respuesta cuantitativa</dt><dd>Precio total anunciado (USD)</dd></div>
    </dl>}
    <AssociationVisual
      pearson={pearson}
      fit={fit}
      basePearson={basePearson}
      baseFit={baseFit}
      pearsonXLabel={numericFields[pearsonX].label}
      pearsonYLabel={numericFields[pearsonY].label}
      targetLabel={numericFields[target].label}
      simplePair={simplePair}
      filterContext={filterContext}
    />
    <p className="model-note model-primer">Pearson resume la dirección y la fuerza de la relación. La regresión estima cuánto cambia el valor elegido. Ninguna prueba que una variable cause la otra.</p>
    <div className="model-panels">
      <article className="card model-card" aria-labelledby="pearson-title">
        <h3 id="pearson-title">Covarianza y correlación de Pearson</h3>
        <p className="model-card-help">Elige dos medidas numéricas. Parroquia, zona y demás categorías se pueden usar en la regresión.</p>
        <div className="pearson-layout">
          <div>
            <div className="model-selects">
              <NumericSelect label="Variable X" value={pearsonX} omit={pearsonY} onChange={field => update({ pearsonX: field })} />
              <NumericSelect label="Variable Y" value={pearsonY} omit={pearsonX} onChange={field => update({ pearsonY: field })} />
            </div>
            {relatedByConstruction([pearsonX, pearsonY]) && <p className="model-note">El precio por m² calculado se obtiene al dividir el precio total por la superficie. La columna del Excel mide esa misma relación.</p>}
            <Details title="Cómo se calculan la covarianza y r">
              <p>Covarianza muestral = Σ[(X − media de X) × (Y − media de Y)] / (n − 1). Pearson divide por el producto de las desviaciones estándar y expresa la asociación lineal en una escala de −1 a 1.</p>
              <p>La guía usa |r| de menos de 0,10 como casi nula, desde 0,10 como débil, desde 0,30 como moderada y desde 0,70 como fuerte.</p>
            </Details>
          </div>
          <div className="model-result" role="status" aria-live="polite">
            {pearson.ok ? <>
              <div className="model-metrics"><p className="model-stat"><span>Coeficiente r</span><strong data-testid="pearson-r">{statistic(pearson.r)}</strong></p>
                <p className="model-stat"><span>Covarianza muestral</span><strong data-testid="sample-covariance">{pearson.covariance === null ? '—' : statistic(pearson.covariance)}</strong>
                  <small>{numericFields[pearsonX].unit} · {numericFields[pearsonY].unit}</small></p></div>
              {pearson.covariance !== null && <p className="model-sample">{pearson.covariance === 0 ? 'La covarianza es cero en estos registros.'
                : `La covarianza ${pearson.covariance > 0 ? 'positiva' : 'negativa'} indica que las variables tienden a variar en ${pearson.covariance > 0 ? 'el mismo sentido' : 'sentidos opuestos'}.`}</p>}
              <p><strong>{pearsonDescription(pearson.r)}.</strong>{Math.abs(pearson.r) >= 0.1 && (pearson.r > 0
                ? ' En estos registros, ambas medidas tienden a aumentar juntas.'
                : ' En estos registros, al aumentar una medida la otra tiende a disminuir.')}</p>
            </> : <p className="model-warning">{pearson.message}</p>}
            <SampleNote n={pearson.n} excluded={pearson.excluded} label={pearson.ok ? 'pares usados' : 'pares completos'} />
          </div>
        </div>
      </article>
      <article className="card model-card" aria-labelledby="regression-title">
        <h3 id="regression-title">Regresión lineal</h3>
        <p className="model-card-help">Elige una medida objetivo y marca las variables que quieres incluir en el ajuste.</p>
        <div className="regression-settings">
          <NumericSelect label="Variable objetivo" value={target} onChange={changeTarget} />
          <fieldset className="predictor-fields">
            <legend>Variables explicativas</legend>
            <div className="predictor-list">{[...numericKeys, ...categoryKeys].filter(key => key !== target).map(key => <label key={key}>
              <input type="checkbox" checked={predictors.includes(key)} onChange={() => togglePredictor(key)} />{modelFields[key].label}
            </label>)}</div>
          </fieldset>
        </div>
        <div className="model-result" role="status" aria-live="polite">
          {fit.ok ? <>
            <div className="model-metrics"><p className="model-stat"><span>R²</span><strong data-testid="regression-r2">{statistic(fit.rSquared)}</strong></p>
              <p className="model-stat"><span>R² ajustado</span><strong data-testid="regression-adjusted-r2">{statistic(fit.adjustedR2)}</strong></p>
              <p className="model-stat"><span>EMC mínimo del ajuste</span><strong data-testid="optimal-emc">{statistic(2 * fit.loss)}</strong>
                <small>({numericFields[target].unit})²</small></p></div>
            <div className="regression-readout">
              <Equation fit={fit} />
              <div>
                <RegressionReading fit={fit} />
                {simplePair && pearson.ok && pearson.n === fit.n && <p className="r-squared-equality"><strong>R² = r²</strong> en esta regresión simple con intercepto y los mismos {integer(fit.n)} registros.</p>}
              </div>
            </div>
            <p className="model-sample">El Error Medio Cuadrático promedia los residuos al cuadrado. Su raíz, el RMSE, es {number(Math.sqrt(2 * fit.loss))} {numericFields[target].unit} en el ajuste.</p>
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
        <li>EMC = Σ(observado − estimado)² / n. La superficie muestra J = EMC / 2. Los dos alcanzan su mínimo con los mismos coeficientes.</li>
        <li>En validación cruzada, las coincidencias de ID o URL detectadas se mantienen en el mismo grupo. La recta y la media de referencia se calculan usando solo los otros grupos. <a href="https://online.stat.psu.edu/stat462/node/200/" target="_blank" rel="noreferrer">Referencia del método</a></li>
        <li>Los resultados describen los registros filtrados. La causalidad requiere otro diseño de estudio y la capacidad predictiva requiere datos de validación.</li>
      </ul>
    </Details>
    <div className="next-action">
      <span className="next-hint">Siguiente paso del análisis</span>
      <div className="next-buttons">
        <a className="button" href="#dispersion">Ver dispersión, tendencia y forma →</a>
        {fit.ok && <a className="button ghost" href="#simulador-regresion">Probar la recta y ver los residuos →</a>}
      </div>
    </div>
    </div>
    <div hidden={page !== 'dispersion'}>
      <DispersionPanel rows={rows} allRows={allRows} xField={pearsonX} yField={pearsonY} filterContext={filterContext} />
    </div>
    {!firstStep && page !== 'dispersion' && !fit.ok && <p className="model-warning card">{fit.message} <a href="#estadisticas">Revisar variables y modelo</a></p>}
    {fit.ok && validation ? <div hidden={firstStep || page === 'dispersion'}><RegressionCharts page={page} fit={fit} validation={validation}
      rows={rows} allRows={allRows} pearson={pearson} baseFit={baseFit}
      pearsonX={pearsonX} filterContext={filterContext}
      parishes={parishes} selected={selected} toggleParish={toggleParish} /></div>
      : !firstStep && page !== 'dispersion' && <p className="model-graphs-empty">Cuando la selección permita ajustar un modelo, aquí aparecerán la recta, las curvas de error y la superficie.</p>}
  </section>
}
