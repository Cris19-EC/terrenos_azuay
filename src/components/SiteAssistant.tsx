import { MessageCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { applyFilters, type FilterContext } from '../analysis/filters'
import { integer, meters, unit, usd } from '../analysis/format'
import { bestUnitFirst, cheapestFirst, type RankedLand } from '../analysis/recommend'
import { describe, type ParishSummary } from '../analysis/statistics'
import { emptyFilters, keyOf } from '../config'
import type { Filters, Land } from '../types'

interface SiteAssistantProps {
  allRecords: Land[]
  records: Land[]
  summaries: ParishSummary[]
  allSummaries: ParishSummary[]
  ranking: RankedLand[]
  parishes: string[]
  filterContext: FilterContext
  onApplyFilters: (patch: Partial<Filters>) => void
  onResetFilters: () => void
  onSelectCompare: (keys: string[]) => void
  onNavigate: (hash: string) => void
}

type Action = {
  label: string
  primary?: boolean
  run: () => void
}

type ChatMessage = {
  id: number
  sender: 'user' | 'bot'
  text: string
  lands?: Land[]
  actions?: Action[]
}

const quickPrompts = [
  'Menos de $100.000 con servicios',
  '¿Qué parroquia es más económica?',
  'Mejores según mis prioridades',
  'Resumen de mi selección actual',
]

const welcomeMessage: ChatMessage = {
  id: 0,
  sender: 'bot',
  text: 'Hola, te ayudo a explorar Terrenos Azuay. Puedes pedir terrenos por presupuesto, metraje, parroquia o servicios (ej. "menos de $90 mil en Tarqui plano"), consultar parroquias más económicas o ir directo a una gráfica.',
}

function parseAmount(rawNumber: string, suffix?: string) {
  let clean = rawNumber.replace(/\s+/g, '')
  if (clean.includes(',') && clean.includes('.')) {
    clean = clean.lastIndexOf(',') > clean.lastIndexOf('.')
      ? clean.replace(/\./g, '').replace(',', '.')
      : clean.replace(/,/g, '')
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(clean)) {
    clean = clean.replace(/\./g, '')
  } else if (/^\d{1,3}(?:,\d{3})+$/.test(clean)) {
    clean = clean.replace(/,/g, '')
  } else {
    clean = clean.replace(',', '.')
  }
  const value = Number(clean)
  if (!Number.isFinite(value) || value <= 0) return null
  const mod = (suffix ?? '').toLowerCase()
  if (mod === 'k' || mod === 'mil') return value * 1000
  if (mod.startsWith('ha') || mod.startsWith('hect')) return value * 10000
  return value
}

function extractSearchCriteria(text: string, parishes: string[]) {
  const norm = keyOf(text)
  const patch: Partial<Filters> = {}
  const tags: string[] = []

  const matchedParishes = parishes.filter(name => norm.includes(keyOf(name)))
  if (matchedParishes.length) {
    patch.parishes = matchedParishes
    tags.push(matchedParishes.join(', '))
  }

  if (/\burban[oa]s?\b/.test(norm) && !/\brural(es)?\b/.test(norm)) {
    patch.zones = ['Urbano']
    tags.push('zona urbana')
  } else if (/\brural(es)?\b/.test(norm) && !/\burban[oa]s?\b/.test(norm)) {
    patch.zones = ['Rural']
    tags.push('zona rural')
  }

  if (/\bservicios?\b|\bbasic[oa]s?\b|\bagua\b|\bluz\b/.test(norm)) {
    patch.services = 'Sí'
    tags.push('con servicios básicos')
  }
  if (/\balcantarillado\b/.test(norm)) {
    patch.sewer = 'Sí'
    tags.push('con alcantarillado')
  }
  if (/\bplan[oa]s?\b/.test(norm) && !/\birregular(es)?\b/.test(norm)) {
    patch.topography = 'Plano'
    tags.push('topografía plana')
  } else if (/\birregular(es)?\b/.test(norm) && !/\bplan[oa]s?\b/.test(norm)) {
    patch.topography = 'Irregular'
    tags.push('topografía irregular')
  }

  // Area limits (e.g. "desde 500 m2", "mínimo 1000 metros", "1 hectárea")
  const areaRegex = /(?:(desde|mas de|mayor(?:es)? a|minimo|al menos|entre)|(?:hasta|menos de|menor(?:es)? a|maximo))?\s*(\d[\d.,]*)\s*(k|mil|m2|m²|metros?(?:\s*cuadrados?)?|ha|hectareas?)\b/gi
  let areaMin: number | null = null
  let areaMax: number | null = null
  for (const match of norm.matchAll(areaRegex)) {
    const unitToken = match[3].toLowerCase()
    if (unitToken === 'k' || unitToken === 'mil') continue
    const amount = parseAmount(match[2], unitToken)
    if (amount === null) continue
    const prefix = norm.slice(Math.max(0, (match.index ?? 0) - 18), match.index ?? 0) + ' ' + (match[1] ?? '')
    if (/hasta|menos de|menor|maximo|tope/.test(prefix)) areaMax = Math.round(amount)
    else areaMin = Math.round(amount)
  }
  if (areaMin !== null || areaMax !== null) {
    patch.area = [areaMin !== null ? String(areaMin) : '', areaMax !== null ? String(areaMax) : '']
    if (areaMin !== null && areaMax !== null) tags.push(`${integer(areaMin)}–${integer(areaMax)} m²`)
    else if (areaMin !== null) tags.push(`≥ ${integer(areaMin)} m²`)
    else if (areaMax !== null) tags.push(`≤ ${integer(areaMax)} m²`)
  }

  // Price limits (e.g. "menos de $100.000", "100 mil", "100k")
  const priceRegex = /(?:\$|usd)?\s*(\d[\d.,]*)\s*(k|mil)?(?:\s*(?:usd|dolares))?\b/gi
  let priceMin: number | null = null
  let priceMax: number | null = null
  for (const match of norm.matchAll(priceRegex)) {
    const start = match.index ?? 0
    const after = norm.slice(start + match[0].length, start + match[0].length + 14)
    if (/^\s*(m2|m²|metros|ha|hect|%|por ciento)/.test(after)) continue
    const mod = match[2]?.toLowerCase()
    let amount = parseAmount(match[1], mod)
    if (amount === null) continue
    if (!mod && amount < 500 && !match[0].includes('$') && !/usd|dolar|presupuesto|precio|cuest|vale|gast/.test(norm)) continue
    if (!mod && amount >= 10 && amount < 500 && /presupuesto|precio|usd|\$|mil|barat|economic/.test(norm) && !after.includes('m2')) {
      amount *= 1000
    }
    const prefix = norm.slice(Math.max(0, start - 20), start)
    if (/mas de|desde|mayor|minimo|al menos/.test(prefix)) priceMin = Math.round(amount)
    else priceMax = Math.round(amount)
  }
  if (priceMin !== null || priceMax !== null) {
    patch.price = [priceMin !== null ? String(priceMin) : '', priceMax !== null ? String(priceMax) : '']
    if (priceMin !== null && priceMax !== null) tags.push(`entre ${usd(priceMin)} y ${usd(priceMax)}`)
    else if (priceMax !== null) tags.push(`hasta ${usd(priceMax)}`)
    else if (priceMin !== null) tags.push(`desde ${usd(priceMin)}`)
  }

  const sortMode = /\bm2\b|\bmetro cuadrado\b/.test(norm)
    ? 'unit'
    : /\bgrandes?\b|\bamplios?\b|\bmayor superficie\b|\bmas espacio\b/.test(norm)
      ? 'area'
      : 'price'

  return { patch, tags, sortMode }
}

export function SiteAssistant({
  allRecords,
  records,
  allSummaries,
  ranking,
  parishes,
  filterContext,
  onApplyFilters,
  onResetFilters,
  onSelectCompare,
  onNavigate,
}: SiteAssistantProps) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([welcomeMessage])
  const panelId = useId()
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)

  useEffect(() => {
    if (!open) return
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, open])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  function answerQuery(rawQuery: string): Omit<ChatMessage, 'id' | 'sender'> {
    const norm = keyOf(rawQuery)

    // 1. Limpiar filtros
    if (/\b(limpiar|quitar|reiniciar|borrar|reset)\b.*\b(filtro|filtros|seleccion|busqueda)\b/.test(norm)) {
      return {
        text: `La base completa tiene ${integer(allRecords.length)} terrenos en ${parishes.length} parroquias. Puedes restablecer los filtros activos con un clic.`,
        actions: filterContext.isFiltered
          ? [{ label: 'Limpiar filtros ahora', primary: true, run: () => { onResetFilters(); onNavigate('#explorar') } }]
          : [{ label: 'Ver listado completo', primary: true, run: () => onNavigate('#explorar') }],
      }
    }

    // 2. Estado de selección actual
    if (/\b(resumen|seleccion actual|filtros actuales|cuantos hay|cuantos terrenos|que tengo seleccionado)\b/.test(norm)) {
      const priceMedian = describe(records.map(r => r.price)).median
      const areaMedian = describe(records.map(r => r.area)).median
      const unitMedian = describe(records.map(r => r.unitPrice)).median
      const actions: Action[] = [{ label: 'Ver listado filtrado', primary: true, run: () => onNavigate('#explorar') }]
      if (filterContext.isFiltered) {
        actions.push({ label: 'Limpiar filtros', run: onResetFilters })
      }
      return {
        text: `Selección actual (${filterContext.label}): ${integer(records.length)} terrenos. Mediana de precio ${usd(priceMedian)}, superficie ${meters(areaMedian)} y costo ${unit(unitMedian)}.`,
        actions,
      }
    }

    // 3. Prioridades / recomendaciones
    if (/\b(prioridad|prioridades|peso|pesos|recomend|conviene|puntaje|scoring|top)\b/.test(norm)) {
      const top3 = ranking.slice(0, 3)
      if (!top3.length) {
        return {
          text: 'Con los filtros actuales no quedan candidatos para puntuar. Prueba ampliar el presupuesto o limpiar filtros.',
          actions: [{ label: 'Ir a Mis prioridades', primary: true, run: () => onNavigate('#recomendaciones') }],
        }
      }
      const summary = top3.map((item, i) => `${i + 1}. ID ${item.land.id} (${item.land.parish}): ${item.score ?? '—'}/100`).join(' · ')
      return {
        text: `Según tus prioridades actuales dentro de «${filterContext.label}», los mejor puntuados son: ${summary}.`,
        lands: top3.map(item => item.land),
        actions: [
          { label: 'Ajustar prioridades', primary: true, run: () => onNavigate('#recomendaciones') },
          ...(top3.length >= 2 ? [{ label: 'Comparar top 3', run: () => { onSelectCompare(top3.map(t => t.land.key)); onNavigate('#comparacion') } }] : []),
        ],
      }
    }

    // 4. Consulta sobre parroquias / mapa / más barata o cara
    if (/\bparroquia|mapa|sector|zona mas (barat|economic|car)|donde es mas\b/.test(norm) && !/\b(terreno|lote|lotes)\b/.test(norm)) {
      const valid = allSummaries.filter(g => g.count > 0 && g.unit.median !== null).sort((a, b) => a.unit.median! - b.unit.median!)
      const cheapest = valid.slice(0, 3).map(g => `${g.name} (${unit(g.unit.median)}, ${g.count})`).join(', ')
      const priciest = [...valid].reverse().slice(0, 2).map(g => `${g.name} (${unit(g.unit.median)}, ${g.count})`).join(', ')
      return {
        text: `Por mediana de USD/m² en toda la base: las más económicas son ${cheapest}. Las más costosas son ${priciest}.`,
        actions: [
          { label: 'Comparar parroquias', primary: true, run: () => onNavigate('#parroquias') },
          { label: 'Abrir mapa interactivo', run: () => onNavigate('#mapa') },
        ],
      }
    }

    // 5. Comparación de terrenos
    if (/\bcompar(ar|acion)|lado a lado\b/.test(norm)) {
      return {
        text: 'En la pestaña Comparar puedes enfrentar hasta 3 terrenos lado a lado, ver sus ventajas y ajustar pesos personalizados para decidir cuál te conviene más.',
        actions: [
          { label: 'Ir a Comparar terrenos', primary: true, run: () => onNavigate('#comparacion') },
          { label: 'Comparar parroquias', run: () => onNavigate('#parroquias') },
        ],
      }
    }

    // 6. Búsqueda de terrenos por criterios (presupuesto, metraje, parroquia, servicios, etc.)
    const { patch, tags, sortMode } = extractSearchCriteria(rawQuery, parishes)
    const hasSearchIntent = tags.length > 0 || /\b(busc|terreno|lote|encontr|necesit|quiero|barat|economic|caro|metro|m2|presupuesto|precio|hectarea)\b/.test(norm)
    if (hasSearchIntent) {
      const merged: Filters = { ...emptyFilters(), ...patch }
      const matches = applyFilters(allRecords, merged)
      const ordered = [...matches].sort((a, b) => {
        if (sortMode === 'unit') return bestUnitFirst(a, b)
        if (sortMode === 'area') return b.area - a.area || cheapestFirst(a, b)
        return cheapestFirst(a, b)
      })
      const criteriaText = tags.length ? tags.join(', ') : 'toda la base'
      if (!ordered.length) {
        return {
          text: `No encontré terrenos que cumplan exactamente con: ${criteriaText}. Prueba ampliar el presupuesto, bajar el metraje o quitar algún servicio.`,
          actions: [{ label: 'Explorar filtros manualmente', primary: true, run: () => onNavigate('#explorar') }],
        }
      }
      const top = ordered.slice(0, 3)
      const orderNote = sortMode === 'unit' ? 'menor precio por m²' : sortMode === 'area' ? 'mayor superficie' : 'menor precio total'
      return {
        text: `Encontré ${integer(ordered.length)} terreno${ordered.length === 1 ? '' : 's'} con «${criteriaText}». Te muestro los 3 primeros por ${orderNote}:`,
        lands: top,
        actions: [
          { label: 'Aplicar filtros y ver listado', primary: true, run: () => { onApplyFilters(patch); onNavigate('#explorar') } },
          ...(top.length >= 2 ? [{
            label: `Comparar estos ${top.length}`,
            run: () => { onApplyFilters(patch); onSelectCompare(top.map(l => l.key)); onNavigate('#comparacion') },
          }] : []),
        ],
      }
    }

    // 7. Guía de navegación a secciones del dashboard
    if (/\b(dispersion|varianza|desviacion|coeficiente de variacion|cv|rango|tendencia|media|mediana|moda|armonica|geometrica|curtosis|asimetria|percentil|cuartil)\b/.test(norm)) {
      return {
        text: `Puedes ver todas las medidas de tendencia central (incluidas geométrica y armónica), dispersión, forma y percentiles para tu selección actual (n = ${integer(records.length)}) en la pestaña Dispersión y forma.`,
        actions: [{ label: 'Ir a Dispersión y forma', primary: true, run: () => onNavigate('#dispersion') }],
      }
    }

    if (/\b(correlacion|pearson|covarianza|regresion|ecuacion|pendiente|intercepto|r2|r²|determinacion|residuo|emc|costo|superficie 3d|validacion|grafica|estadistica)\b/.test(norm)) {
      const targetHash = /residuo|recta/.test(norm) ? '#simulador-regresion'
        : /costo|3d|theta/.test(norm) ? '#funcion-costo'
          : /validacion|conclusion/.test(norm) ? '#validacion'
            : '#estadisticas'
      return {
        text: `El análisis estadístico está calculado en vivo para tus ${integer(records.length)} terrenos visibles. Elige a qué vista del modelo ir:`,
        actions: [
          { label: 'Variables y modelo', primary: targetHash === '#estadisticas', run: () => onNavigate('#estadisticas') },
          { label: 'Recta y residuos', primary: targetHash === '#simulador-regresion', run: () => onNavigate('#simulador-regresion') },
          { label: 'Costo 3D', primary: targetHash === '#funcion-costo', run: () => onNavigate('#funcion-costo') },
          { label: 'Validación', primary: targetHash === '#validacion', run: () => onNavigate('#validacion') },
        ],
      }
    }

    // 8. Respaldo fuera de alcance
    return {
      text: 'Solo puedo ayudarte a buscar terrenos en la base de Azuay, aplicar filtros, comparar parroquias o prioridades y navegar por las secciones del dashboard. Prueba una de las sugerencias de abajo.',
      actions: [
        { label: 'Ver listado', primary: true, run: () => onNavigate('#explorar') },
        { label: 'Comparar parroquias', run: () => onNavigate('#parroquias') },
      ],
    }
  }

  function send(text: string) {
    const trimmed = text.trim()
    if (!trimmed) return
    const userMsg: ChatMessage = { id: nextId.current++, sender: 'user', text: trimmed }
    const reply = answerQuery(trimmed)
    const botMsg: ChatMessage = { id: nextId.current++, sender: 'bot', ...reply }
    setMessages(current => [...current, userMsg, botMsg])
    setInput('')
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    send(input)
  }

  return <>
    {open && <section id={panelId} className="assistant-panel card" role="dialog" aria-label="Asistente de Terrenos Azuay">
      <header className="assistant-head">
        <div>
          <Sparkles size={16} aria-hidden="true" />
          <strong>Asistente de Terrenos Azuay</strong>
        </div>
        <div className="assistant-head-actions">
          <button type="button" className="icon-button" aria-label="Reiniciar conversación" title="Reiniciar conversación"
            onClick={() => setMessages([welcomeMessage])}><RotateCcw size={15} aria-hidden="true" /></button>
          <button type="button" className="icon-button" aria-label="Cerrar asistente" title="Cerrar"
            onClick={() => setOpen(false)}><X size={16} aria-hidden="true" /></button>
        </div>
      </header>

      <div className="assistant-messages" ref={scrollRef} aria-live="polite">
        {messages.map(msg => <div key={msg.id} className={`assistant-msg ${msg.sender === 'user' ? 'is-user' : 'is-bot'}`}>
          <p>{msg.text}</p>
          {msg.lands && msg.lands.length > 0 && <ul className="assistant-results">
            {msg.lands.map(land => <li key={land.key}>
              <strong>ID {land.id} · {land.parish}</strong>
              <span>{usd(land.price)} · {meters(land.area)} · {unit(land.unitPrice)}</span>
            </li>)}
          </ul>}
          {msg.actions && msg.actions.length > 0 && <div className="assistant-actions">
            {msg.actions.map(action => <button key={action.label} type="button"
              className={`button small ${action.primary ? '' : 'ghost'}`}
              onClick={action.run}>{action.label}</button>)}
          </div>}
        </div>)}
      </div>

      <div className="assistant-chips" role="group" aria-label="Preguntas sugeridas">
        {quickPrompts.map(prompt => <button key={prompt} type="button" className="assistant-chip" onClick={() => send(prompt)}>
          {prompt}
        </button>)}
      </div>

      <form className="assistant-form" onSubmit={onSubmit}>
        <input ref={inputRef} type="text" value={input} onChange={e => setInput(e.target.value)}
          placeholder="Ej: terreno plano en Tarqui hasta $80 mil…" aria-label="Escribe qué terreno o sección buscas" />
        <button type="submit" className="button small" aria-label="Enviar consulta" disabled={!input.trim()}>
          <Send size={15} aria-hidden="true" />
        </button>
      </form>
    </section>}

    <button type="button" className="assistant-fab button" aria-expanded={open} aria-controls={panelId}
      onClick={() => setOpen(current => !current)}>
      {open ? <X size={18} aria-hidden="true" /> : <MessageCircle size={18} aria-hidden="true" />}
      <span>{open ? 'Cerrar ayuda' : '¿Qué buscas?'}</span>
    </button>
  </>
}
