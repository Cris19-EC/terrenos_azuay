import { ClipboardCheck, Database, FileSearch } from 'lucide-react'
import { copy, rules } from '../config'
import { integer } from '../analysis/format'
import type { Dataset } from '../types'
import { Details, SectionTitle } from './common'

export function Quality({ dataset }: { dataset: Dataset }) {
  const { audit } = dataset
  return <section id="calidad" aria-labelledby="quality-title" className="dashboard-section">
    <SectionTitle id="quality-title" eyebrow="Metodología" title={copy.auditTitle}
      description="Las filas son registros de anuncios. La base no permite estimar el mercado inmobiliario completo ni confirmar cuántos lotes únicos hay." />
    <div className="quality-grid">
      <article className="card quality-card">
        <Database size={21} aria-hidden="true" /><h3>Datos de la base</h3>
        <p>{integer(dataset.rawRows.length)} registros de la hoja {dataset.sheet}. {integer(dataset.records.length)} tienen ID, parroquia, precio y superficie válidos para el análisis.</p>
        <p>Zona, topografía y servicios son datos declarados. El archivo no indica si los anuncios siguen disponibles o si el precio ha cambiado.</p>
      </article>
      <article className="card quality-card">
        <FileSearch size={21} aria-hidden="true" /><h3>Datos calculados</h3>
        <p>El precio por m² se obtiene al dividir el precio total para la superficie. Se contrasta con el valor reportado.</p>
        <p>La mediana es el punto medio de los valores ordenados. Los percentiles y puntajes se calculan en la aplicación.</p>
      </article>
      <article className="card quality-card">
        <ClipboardCheck size={21} aria-hidden="true" /><h3>Por verificar antes de comprar</h3>
        <ul>{copy.checkBeforePurchase.map(item => <li key={item}>{item}</li>)}</ul>
      </article>
    </div>
    <div className="card audit-panel">
      <Details title="Ver revisión de filas, precios y enlaces">
        <ul className="audit-list">
          <li><strong>{audit.rejected.length}</strong> filas fuera de los cálculos por datos indispensables inválidos. {audit.rejected.length > 0 && 'Filas: ' + audit.rejected.map(item => item.row).join(', ') + '.'}</li>
          <li><strong>{audit.repeatedIds.length}</strong> grupos de ID repetidos. {audit.repeatedIds.length > 0 && 'ID: ' + audit.repeatedIds.map(row => row.label).join(', ') + '.'}</li>
          <li><strong>{audit.repeatedLinks.length}</strong> grupos de URL repetidas, tras quitar parámetros habituales de seguimiento. Se conservan sus registros porque un anuncio puede ofrecer varios lotes.</li>
          <li><strong>{audit.mismatchedUnitPrices.length}</strong> registros con diferencia de precio por m² superior a la tolerancia (el mayor entre USD {rules.unitPriceToleranceUSD} y {rules.unitPriceToleranceRatio * 100} % del calculado).
            {audit.mismatchedUnitPrices.length > 0 && ' ID: ' + audit.mismatchedUnitPrices.join(', ') + '.'}</li>
          <li><strong>{audit.missingUnitPrices.length}</strong> precios por m² reportados vacíos o inválidos. <strong>{audit.invalidLinks.length}</strong> enlaces no válidos. <strong>{audit.unknownCategories.length}</strong> registros con alguna categoría sin dato.</li>
        </ul>
        {audit.repeatedLinks.length > 0 && <p><strong>ID con URL coincidente por grupo</strong><br />
          {audit.repeatedLinks.map(group => group.ids.map((id, index) => id || 'Fila ' + group.rows[index]).join(' / ')).join(' · ')}</p>}
        <p>Los nombres de quienes recopilaron los datos se omiten de la interfaz, los CSV y la copia pública del archivo de datos.</p>
      </Details>
    </div>
  </section>
}
