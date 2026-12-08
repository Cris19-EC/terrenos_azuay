import type { Filters, Preferences, RangeKey } from './types'

export const copy = {
  brand: 'Terrenos Azuay',
  subtitle: 'Explorador inmobiliario',
  heroTitle: 'Encuentra tu terreno en Azuay',
  heroDescription: 'Elige dónde buscar y cuánto gastar. Compara hasta tres terrenos y descubre qué cambia si priorizas el espacio, el precio o los servicios.',
  heroHelp: 'Tus filtros se mantienen al cambiar de sección.',
  mapTitle: 'Explora por parroquia',
  mapHelp: 'Selecciona zonas en el mapa para comparar. Cada área muestra los datos agregados de su parroquia.',
  comparisonTitle: 'Compara las parroquias',
  statsTitle: 'Entender los precios',
  browseTitle: 'Listado de terrenos',
  recommendTitle: 'Encuentra terrenos según tus prioridades',
  auditTitle: 'Calidad y límites de los datos',
  empty: 'No hay registros que coincidan con estos filtros.',
  emptyHelp: 'Prueba ampliar el rango o quitar algún filtro.',
  checkBeforePurchase: [
    'Ubicación exacta', 'Acceso vial', 'Disponibilidad real de servicios',
    'Documentos de propiedad', 'Uso permitido del suelo', 'Condiciones del terreno',
  ],
} as const

export const parishStyles: Record<string, { name: string; color: string; canton: string }> = {
  'el batan': { name: 'El Batán', color: '#8954b3', canton: 'Cuenca' },
  'el valle': { name: 'El Valle', color: '#287cb3', canton: 'Cuenca' },
  ricaurte: { name: 'Ricaurte', color: '#be5b30', canton: 'Cuenca' },
  'san joaquin': { name: 'San Joaquín', color: '#178675', canton: 'Cuenca' },
  'santa isabel': { name: 'Santa Isabel', color: '#b14e78', canton: 'Santa Isabel' },
  tarqui: { name: 'Tarqui', color: '#488143', canton: 'Cuenca' },
  turi: { name: 'Turi', color: '#a57515', canton: 'Cuenca' },
}

const fallbackColors = ['#5068a0', '#9a5455', '#757738', '#217881', '#8c5594']

export function keyOf(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ')
}

export function parishStyle(name: string) {
  const key = keyOf(name)
  const index = Array.from(key).reduce((total, character) => total + character.charCodeAt(0), 0) % fallbackColors.length
  return parishStyles[key] ?? { name, color: fallbackColors[index], canton: '' }
}

export const headerNames = [
  'ID', 'Nombre', 'Metraje', 'Valor', 'Rural - Urbano', 'Alcantarillado',
  'Servicios Basicos', 'Plano - Irregular', 'Parroquia', 'Valor por m2', 'URL',
] as const

export const rules = {
  sheet: 'Datos_Limpios',
  uploadLimitBytes: 8 * 1024 * 1024,
  maxRows: 15000,
  unitPriceToleranceUSD: 0.02,
  unitPriceToleranceRatio: 0.01,
  minimumGroup: 8,
  outlierMultiplier: 1.5,
  meanDifference: 0.2,
  winsorLow: 0.10,
  winsorHigh: 0.90,
  compareLimit: 3,
  pageSize: 9,
  chartPageSize: 12,
  histogramLimits: [50000, 100000, 200000, 400000, 800000, 1500000],
  defaultHistogramBudget: 150000,
} as const

export const ranges: { key: RangeKey; label: string; unit: string }[] = [
  { key: 'price', label: 'Precio total', unit: 'USD' },
  { key: 'area', label: 'Superficie', unit: 'm²' },
  { key: 'unitPrice', label: 'Precio por m²', unit: 'USD/m²' },
]

export const weightLabels = {
  price: 'Precio total bajo',
  unitPrice: 'Precio por m² bajo',
  area: 'Mayor superficie',
  services: 'Servicios básicos',
  sewer: 'Alcantarillado',
  flat: 'Topografía plana',
}

export type Criterion = keyof typeof weightLabels
export type Weights = Record<Criterion, number>
export const criteria = Object.keys(weightLabels) as Criterion[]

export const profiles = {
  balance: {
    label: 'Equilibrado',
    weights: { price: 25, unitPrice: 20, area: 25, services: 12, sewer: 10, flat: 8 },
  },
  spend: {
    label: 'Menor gasto',
    weights: { price: 55, unitPrice: 25, area: 5, services: 7, sewer: 5, flat: 3 },
  },
  unit: {
    label: 'Menor costo por m²',
    weights: { price: 15, unitPrice: 55, area: 10, services: 10, sewer: 7, flat: 3 },
  },
  amenities: {
    label: 'Más servicios',
    weights: { price: 15, unitPrice: 10, area: 10, services: 32, sewer: 28, flat: 5 },
  },
  space: {
    label: 'Más espacio',
    weights: { price: 15, unitPrice: 15, area: 50, services: 8, sewer: 7, flat: 5 },
  },
} satisfies Record<string, { label: string; weights: Weights }>

export const mapColors = {
  count: ['#e1f5ed', '#93d7c0', '#43a58f', '#17705f'],
  unitPrice: ['#efebfa', '#c4b4e7', '#8e71c6', '#5e3895'],
  missing: '#e8ece7',
  outside: '#f0f2ed',
}

export const mapSources = {
  cuenca: {
    title: 'Prefectura del Azuay · Parroquias urbanas y rurales de Cuenca',
    url: 'https://www.arcgis.com/home/item.html?id=3ca2e6a8fd434013b258b41b0bdc00b2',
    detail: 'Capa publicada en octubre de 2026. Escala de compilación sin indicar. Referencia municipal para parroquias urbanas: PDOT, enero de 2024, 1:10.000.',
  },
  azuay: {
    title: 'CONALI / Geoportal EEQ · División político-administrativa',
    url: 'https://geoportal.eeq.com.ec/arcgis/rest/services/WEBGIS/Visor_cartografia/MapServer/24',
    detail: 'Santa Isabel: DPA 010850, año 2023. Servicio visible entre 1:199.000 y 1:4.001, sin escala de compilación indicada. Contorno provincial de 2019. Límites referenciales.',
  },
}

export function emptyFilters(): Filters {
  return { parishes: [], zones: [], price: ['', ''], area: ['', ''], unitPrice: ['', ''], services: '', sewer: '', topography: '' }
}

export function emptyPreferences(): Preferences {
  return { maxPrice: '', minArea: '', parishes: [], services: false, sewer: false, flat: false }
}
