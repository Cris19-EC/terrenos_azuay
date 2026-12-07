import type { Land } from '../types'
import { nameOrder } from './format'
import { isNumeric, modelFields, modelRules, type ModelField, type NumericField } from './regressionFields'

interface SampleSize {
  n: number
  excluded: number
}

type Failure = SampleSize & { ok: false; message: string }
export type Pearson = Failure | (SampleSize & { ok: true; r: number })

export interface Term {
  field: ModelField
  level?: string
  label: string
  mean: number
  scale: number
  coefficient: number
}

export interface Fit extends SampleSize {
  ok: true
  target: NumericField
  mean: number
  scale: number
  intercept: number
  terms: Term[]
  references: { field: ModelField; level: string }[]
  rSquared: number
  adjustedR2: number
  loss: number
  baselineLoss: number
  points: { row: Land; observed: number; fitted: number }[]
}

type TermSpec = Pick<Term, 'field' | 'label' | 'level'>
type Regression = Failure | Fit

function numericValue(row: Land, field: NumericField) {
  const value = row[field]
  return value !== null && Number.isFinite(value) && value > 0 ? value : null
}

function complete(row: Land, field: ModelField) {
  return isNumeric(field) ? numericValue(row, field) !== null : Boolean(row[field] && row[field] !== 'Sin dato')
}

export function termValue(row: Land, { field, level }: TermSpec) {
  return isNumeric(field) ? row[field]! : Number(row[field] === level)
}

function dot(a: number[], b: number[]) {
  return a.reduce((sum, value, index) => sum + value * b[index], 0)
}

function standardize(values: number[]) {
  if (values.every(value => value === values[0])) return null
  const mean = values.reduce((sum, value) => sum + value / values.length, 0)
  const deviations = values.map(value => value - mean)
  const extent = deviations.reduce((max, value) => Math.max(max, Math.abs(value)), 0)
  const scaled = deviations.map(value => value / extent)
  const rms = Math.sqrt(dot(scaled, scaled) / scaled.length)
  const scale = extent * rms
  if (!Number.isFinite(scale) || scale === 0) return null
  return { mean, scale, normalized: scaled.map(value => value / rms) }
}

const bounded = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const invalid = (message: string, size: SampleSize): Failure => ({ ok: false, message, ...size })

export function correlate(rows: Land[], x: NumericField, y: NumericField): Pearson {
  if (x === y) return invalid('Elige dos variables numéricas distintas.', { n: 0, excluded: 0 })
  const pairs = rows.filter(row => complete(row, x) && complete(row, y))
  const size = { n: pairs.length, excluded: rows.length - pairs.length }
  if (size.n < modelRules.minimumRows) {
    return invalid(`Se necesitan al menos ${modelRules.minimumRows} pares completos para mostrar Pearson.`, size)
  }
  const a = standardize(pairs.map(row => row[x]!))
  const b = standardize(pairs.map(row => row[y]!))
  if (!a || !b) return invalid('Pearson requiere variación en las dos variables.', size)
  return { ok: true, ...size, r: bounded(dot(a.normalized, b.normalized) / size.n, -1, 1) }
}

export function pearsonDescription(r: number) {
  const magnitude = Math.abs(r)
  if (magnitude < 0.1) return 'Asociación lineal casi nula'
  const intensity = magnitude < 0.3 ? 'débil' : magnitude < 0.7 ? 'moderada' : 'fuerte'
  return `Asociación lineal ${r > 0 ? 'positiva' : 'negativa'} ${intensity}`
}

function buildTerms(rows: Land[], predictors: ModelField[]) {
  const terms: TermSpec[] = []
  const references: Fit['references'] = []
  for (const field of predictors) {
    const label = modelFields[field].label
    if (isNumeric(field)) {
      terms.push({ field, label })
    } else {
      const [reference, ...levels] = [...new Set(rows.map(row => row[field]))].sort(nameOrder.compare)
      if (!levels.length) return { constant: label } as const
      references.push({ field, level: reference })
      terms.push(...levels.map(level => ({ field, level, label: `${label} · ${level}` })))
    }
  }
  return { terms, references }
}

// Solve the centered and scaled system via QR with reorthogonalization.
// A nearly zero diagonal means the selected columns do not identify separate effects.
function leastSquares(columns: number[][], target: number[]) {
  const p = columns.length
  const orthogonal: number[][] = []
  const upper = columns.map(() => Array<number>(p).fill(0))
  for (const [j, column] of columns.entries()) {
    const work = [...column]
    for (let pass = 0; pass < 2; pass++) {
      orthogonal.forEach((basis, i) => {
        const projection = dot(basis, work)
        upper[i][j] += projection
        for (let k = 0; k < work.length; k++) work[k] -= projection * basis[k]
      })
    }
    const norm = Math.sqrt(dot(work, work))
    if (norm <= modelRules.rankTolerance * Math.sqrt(target.length)) return null
    upper[j][j] = norm
    orthogonal.push(work.map(value => value / norm))
  }
  const solution = orthogonal.map(basis => dot(basis, target))
  for (let i = p - 1; i >= 0; i--) {
    for (let j = i + 1; j < p; j++) solution[i] -= upper[i][j] * solution[j]
    solution[i] /= upper[i][i]
  }
  return solution
}

export function fitRegression(rows: Land[], target: NumericField, predictors: ModelField[]): Regression {
  if (!predictors.length || predictors.includes(target) || new Set(predictors).size !== predictors.length) {
    return invalid('Selecciona al menos una explicativa distinta de la variable objetivo.', { n: 0, excluded: 0 })
  }
  const cases = rows.filter(row => complete(row, target) && predictors.every(field => complete(row, field)))
  const size = { n: cases.length, excluded: rows.length - cases.length }
  if (size.n < modelRules.minimumRows) {
    return invalid(`Se necesitan al menos ${modelRules.minimumRows} registros completos para ajustar un modelo.`, size)
  }
  const design = buildTerms(cases, predictors)
  if ('constant' in design) return invalid(`«${design.constant}» tiene una sola categoría en estos registros. Quítala del modelo o amplía los filtros.`, size)
  const { terms, references } = design
  if (terms.length > modelRules.maxTerms) {
    return invalid(`La selección genera más de ${modelRules.maxTerms} coeficientes explicativos. Elige menos variables o filtra las categorías.`, size)
  }
  const minimum = Math.max(modelRules.minimumRows, terms.length + 1 + modelRules.residualDegrees)
  if (size.n < minimum) {
    return invalid(`Este modelo requiere al menos ${minimum} registros completos para ${terms.length} coeficientes y el intercepto.`, size)
  }
  const y = standardize(cases.map(row => row[target]!))
  if (!y) return invalid('La variable objetivo debe variar entre los registros para calcular R².', size)

  const columns = terms.map(term => standardize(cases.map(row => termValue(row, term))))
  const constant = columns.findIndex(column => !column)
  if (constant !== -1) return invalid(`«${terms[constant].label}» no varía con los filtros actuales.`, size)
  const features = columns.map(column => column!)
  const betas = leastSquares(features.map(column => column.normalized), y.normalized)
  if (!betas) return invalid('Hay explicativas redundantes en estos registros. Retira alguna para poder distinguir sus efectos.', size)

  const fittedTerms = terms.map((term, i): Term => ({ ...term, mean: features[i].mean, scale: features[i].scale,
    coefficient: betas[i] * (y.scale / features[i].scale) }))
  const intercept = y.mean - fittedTerms.reduce((sum, term) => sum + term.mean * term.coefficient, 0)
  let residualEnergy = 0
  const points = cases.map((row, i) => {
    const fitted = betas.reduce((sum, beta, j) => sum + beta * features[j].normalized[i], 0)
    residualEnergy += (y.normalized[i] - fitted) ** 2
    return { row, observed: row[target]!, fitted: y.mean + y.scale * fitted }
  })
  const rSquared = bounded(1 - residualEnergy / dot(y.normalized, y.normalized), 0, 1)
  const adjustedR2 = 1 - (1 - rSquared) * (size.n - 1) / (size.n - terms.length - 1)
  const baselineLoss = (y.scale / 2) * y.scale
  const loss = residualEnergy / size.n * baselineLoss
  if (!Number.isFinite(8 * baselineLoss) || baselineLoss === 0 || !Number.isFinite(intercept) ||
    fittedTerms.some(term => !Number.isFinite(term.coefficient)) || points.some(point => !Number.isFinite(point.fitted))) {
    return invalid('Las magnitudes de la selección quedan fuera del rango numérico del modelo.', size)
  }
  return { ok: true, ...size, target, terms: fittedTerms, references, intercept, mean: y.mean, scale: y.scale,
    rSquared, adjustedR2, loss, baselineLoss, points }
}

// When the other coefficients stay fixed, residual orthogonality gives this loss section.
export function lossAt(fit: Fit, term: Term, interceptDelta: number, coefficientDelta: number) {
  const shift = interceptDelta + term.mean * coefficientDelta
  const spread = term.scale * coefficientDelta
  return fit.loss + (shift / 2) * shift + (spread / 2) * spread
}
