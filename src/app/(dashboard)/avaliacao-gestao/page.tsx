import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ClipboardCheck, Plus, ArrowUpRight } from 'lucide-react'
import { accessibleSites, evaluationAccess } from '@/lib/management-evaluation/server'
import { percentage, type Evaluation } from '@/lib/management-evaluation/model'
import '@/components/management-evaluation/evaluation.css'

export default async function EvaluationPage({ searchParams }: { searchParams: Promise<{ site?: string; page?: string }> }) {
  const access = await evaluationAccess()
  if (!access) redirect('/login')
  const sites = await accessibleSites(access)
  const params = await searchParams
  const selected = sites.find(s => s.id === params.site)
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.page ?? '1') || 1))
  const siteIds = selected ? [selected.id] : sites.map(s => s.id)
  const { data, error, count } = siteIds.length ? await access.db.schema('mise').from('management_evaluations').select('*', { count: 'exact' }).in('site_id', siteIds).order('created_at', { ascending: false }).range((page - 1) * 20, page * 20 - 1) : { data: [], error: null, count: 0 }
  const visits = (data ?? []) as Evaluation[]
  return <div className="evaluation-page">
    <header className="evaluation-heading"><div><p className="section-eyebrow">GESTÃO HOS · VISITAS ÀS CASAS</p><h1>Avaliação Gestão</h1><p>Fiscalização, conformidade e acompanhamento da gestão em cada visita.</p></div><ClipboardCheck size={36} className="text-ember" /></header>
    <section className="evaluation-panel"><h2>Escolha a casa</h2><div className="evaluation-sites">{sites.map(site => <article key={site.id} className="evaluation-site"><p className="section-eyebrow">{site.template_key === 'support' ? '92 CRITÉRIOS · 10 PILARES' : '120 CRITÉRIOS · 14 PILARES'}</p><h3>{site.name}</h3><p>{site.template_key === 'support' ? 'Produção, abastecimento e estrutura de apoio.' : 'Operação, experiência e liderança. Eventos com nota complementar.'}</p><div className="evaluation-site-actions">{access.canWrite && <Link href={`/avaliacao-gestao/nova?site=${site.id}`} className="evaluation-button primary"><Plus size={16} /> Nova visita</Link>}<Link href={`?site=${site.id}`} className="evaluation-button">Histórico <ArrowUpRight size={14} /></Link></div></article>)}</div>{!sites.length && <p>Nenhum local de avaliação está vinculado ao seu acesso.</p>}</section>
    <section className="evaluation-panel"><div className="evaluation-heading"><div><h2>Histórico de visitas{selected ? ` · ${selected.name}` : ''}</h2><p>Rascunhos podem ser retomados pelo autor. Visitas concluídas preservam o registro da fiscalização.</p></div>{selected && <Link href="/avaliacao-gestao" className="evaluation-button">Todas as casas</Link>}</div>
      {error ? <p role="alert">Não foi possível carregar o histórico. Atualize a página para tentar novamente.</p> : !visits.length ? <p className="evaluation-empty">Nenhuma visita registrada{selected ? ' nesta casa' : ''}. A primeira avaliação começa em “Nova visita”.</p> : <div className="evaluation-history">{visits.map(v => <Link className="evaluation-history-row" key={v.id} href={`/avaliacao-gestao/${v.id}`}><div><strong>{sites.find(s => s.id === v.site_id)?.name}</strong><p>{v.data.date.split('-').reverse().join('/')} · {v.visitor_name} · {v.data.modality}</p></div><div><span className="evaluation-badge">{v.status === 'draft' ? 'Rascunho' : v.summary.classification}</span><p>Nota {percentage(v.summary.score)} · cobertura {percentage(v.summary.coverage)} · {v.summary.pending} pendências</p></div><ArrowUpRight size={18} /></Link>)}</div>}
      {(count ?? 0) > 20 && <nav className="evaluation-site-actions" aria-label="Páginas do histórico">{page > 1 && <Link className="evaluation-button" href={`?page=${page - 1}${selected ? `&site=${selected.id}` : ''}`}>Anterior</Link>}<span>Página {page} de {Math.ceil((count ?? 0) / 20)}</span>{page * 20 < (count ?? 0) && <Link className="evaluation-button" href={`?page=${page + 1}${selected ? `&site=${selected.id}` : ''}`}>Próxima</Link>}</nav>}
    </section>
  </div>
}
