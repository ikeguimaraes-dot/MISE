import { formatLabelExpiry, inspectionText, labelExpiryFormat } from '@/lib/label-expiry'
import type { EtiquetaTsplData } from '@/lib/etiqueta-tspl'
import styles from './label-preview.module.css'

type PreviewLabel = Partial<EtiquetaTsplData> & { nome: string }

export function LabelPreview({ label }: { label: PreviewLabel }) {
  const { nome, metodo, marca, lote, sif, selo, dataManipulacao, validade, respNome, id } = label
  const format = dataManipulacao && validade ? labelExpiryFormat(dataManipulacao, validade, false, label) : 'date'
  const inspection = inspectionText(sif, selo)
  return (
    <article className={styles.label} aria-label={`Etiqueta de ${nome || 'produto'}`}>
      <div className={styles.content} data-compact={nome.length > 36 || undefined}>
        <header>
          <div className={styles.name}>{nome || 'Nome do produto'}</div>
          {metodo && <div className={styles.method}>{metodo}</div>}
        </header>
        {(marca || lote || inspection) && <div className={styles.details}>
          {marca && <div>Marca: {marca}</div>}
          {lote && <div>Lote: {lote}</div>}
          {inspection && <div>{inspection}</div>}
        </div>}
        <div className={styles.dates} data-format={format}>
          <div><b>MANIPULAÇÃO:</b><span>{dataManipulacao ? formatLabelExpiry(dataManipulacao, format) : '—'}</span></div>
          <div><b>VALIDADE:</b><strong>{validade ? formatLabelExpiry(validade, format) : '—'}</strong></div>
        </div>
        <div className={styles.responsible}><b>RESP.:</b> {respNome || '—'}</div>
        {id && <div className={styles.details}>#{id.slice(0, 6).toUpperCase()}</div>}
      </div>
    </article>
  )
}
