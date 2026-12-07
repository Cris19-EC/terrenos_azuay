import { ArrowDown, ArrowUp, ChevronDown, MapPin, SearchX } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { copy, parishStyle, rules } from '../config'

export function Dot({ parish }: { parish: string }) {
  return <span aria-hidden="true" className="parish-dot" style={{ '--parish': parishStyle(parish).color } as CSSProperties} />
}

export function SectionTitle({ eyebrow, title, description, id, action }: {
  eyebrow: string; title: string; description: string; id: string; action?: ReactNode
}) {
  return <div className="section-heading">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      <p className="section-description">{description}</p>
    </div>
    {action}
  </div>
}

export function ParishPicker({ parishes, selected, onToggle, onAll, onClear, name = 'Seleccionar parroquias' }: {
  parishes: string[]; selected: string[]; onToggle: (name: string) => void; onAll?: () => void; onClear?: () => void; name?: string
}) {
  return <div className="parish-picker">
    <div className="parish-pills" role="group" aria-label={name}>
      {parishes.map(parish => <button
        key={parish} type="button" className="parish-pill" aria-pressed={selected.includes(parish)}
        onClick={() => onToggle(parish)} style={{ '--parish': parishStyle(parish).color } as CSSProperties}
      ><Dot parish={parish} />{parish}</button>)}
    </div>
    {onAll && onClear && <div className="picker-actions">
      <button type="button" className="text-button" onClick={onAll}>Seleccionar todas</button>
      {selected.length > 0 && <button type="button" className="text-button" onClick={onClear}>Quitar selección</button>}
    </div>}
  </div>
}

export function Empty({ title = copy.empty, description = copy.emptyHelp, action }: {
  title?: string; description?: string; action?: ReactNode
}) {
  return <div className="empty-state"><SearchX aria-hidden="true" size={27} /><strong>{title}</strong><p>{description}</p>{action}</div>
}

export function ChartConclusion({ children }: { children: ReactNode }) {
  return <p className="chart-conclusion"><strong>Lectura rápida</strong> {children}</p>
}

export function Details({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return <details className={'details ' + (className ?? '')}>
    <summary>{title}<ChevronDown aria-hidden="true" size={16} /></summary>
    <div className="details-inner">{children}</div>
  </details>
}

export function DataTable<Row>({ rows, columns, label, keyOfRow, paginate = false }: {
  rows: Row[]
  columns: { label: string; render: (row: Row) => ReactNode; align?: 'left' | 'right' }[]
  label: string
  keyOfRow: (row: Row) => string
  paginate?: boolean
}) {
  const [page, setPage] = useState(0)
  const last = Math.max(0, Math.ceil(rows.length / rules.chartPageSize) - 1)
  const current = Math.min(last, page)
  const view = paginate ? rows.slice(current * rules.chartPageSize, (current + 1) * rules.chartPageSize) : rows
  return <>
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table aria-label={label}>
        <thead><tr>{columns.map(column => <th key={column.label} scope="col" className={column.align === 'right' ? 'numeric' : ''}>{column.label}</th>)}</tr></thead>
        <tbody>
          {view.map(row => <tr key={keyOfRow(row)}>{columns.map(column => <td key={column.label} className={column.align === 'right' ? 'numeric' : ''}>{column.render(row)}</td>)}</tr>)}
          {!view.length && <tr><td colSpan={columns.length}>No hay valores que mostrar.</td></tr>}
        </tbody>
      </table>
    </div>
    {paginate && last > 0 && <Pagination page={current} last={last} onChange={setPage} />}
  </>
}

export function Pagination({ page, last, onChange }: { page: number; last: number; onChange: (page: number) => void }) {
  return <nav className="pagination" aria-label="Paginación">
    <button type="button" className="button ghost small" onClick={() => onChange(page - 1)} disabled={page === 0}>Anterior</button>
    <span aria-live="polite">Página {page + 1} de {last + 1}</span>
    <button type="button" className="button ghost small" onClick={() => onChange(page + 1)} disabled={page >= last}>Siguiente</button>
  </nav>
}

export function SortMark({ active, direction }: { active: boolean; direction: 'asc' | 'desc' }) {
  return !active || direction === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />
}

export function Location({ parish }: { parish: string }) {
  return <span className="location"><MapPin size={14} aria-hidden="true" />{parish}</span>
}
