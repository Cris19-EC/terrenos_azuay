export const numericFields = {
  price: { label: 'Precio total', unit: 'USD' },
  area: { label: 'Superficie', unit: 'm²' },
  unitPrice: { label: 'Precio por m² calculado', unit: 'USD/m²' },
  reportedUnitPrice: { label: 'Precio por m² del Excel', unit: 'USD/m²' },
} as const

export const categoryFields = {
  parish: { label: 'Parroquia' },
  zone: { label: 'Zona del registro' },
  services: { label: 'Servicios básicos' },
  sewer: { label: 'Alcantarillado' },
  topography: { label: 'Topografía' },
} as const

export const modelFields = { ...numericFields, ...categoryFields }
export type NumericField = keyof typeof numericFields
export type ModelField = keyof typeof modelFields
export const numericKeys = Object.keys(numericFields) as NumericField[]
export const categoryKeys = Object.keys(categoryFields) as (keyof typeof categoryFields)[]

export const isNumeric = (field: ModelField): field is NumericField => Object.hasOwn(numericFields, field)
export const numericLabel = (field: NumericField) => `${numericFields[field].label} (${numericFields[field].unit})`

export interface AnalysisSelection {
  pearsonX: NumericField
  pearsonY: NumericField
  target: NumericField
  predictors: ModelField[]
}

export const initialAnalysis: AnalysisSelection = { pearsonX: 'area', pearsonY: 'price', target: 'price', predictors: ['area'] }

export const modelRules = {
  minimumRows: 8,
  residualDegrees: 2,
  maxTerms: 24,
  rankTolerance: 1e-10,
  lossSteps: 20,
} as const
