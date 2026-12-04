import { useEffect, useState, type ReactElement } from 'react'
import { CloudOff, ReceiptText, RefreshCw, UserSearch } from 'lucide-react'
import { PatientCombobox, type PatientOption } from '@/features/agenda/components/PatientCombobox'
import { fmtDateBr, fmtRange, fmtYmdBr } from '@/features/agenda/lib/time'
import { useBreadcrumbs } from '@/layout/breadcrumbContext'
import { Button } from '@/shared/components/ui/Button'
import { StateCard } from '@/shared/components/StateCard'
import { formatBRL } from '@/shared/lib/format'
import { FinanceiroHeader, StatusBadge } from '../components/FinanceiroHeader'
import { RegistrarPagamentoDialog } from '../components/RegistrarPagamentoDialog'
import { RegistrarParcelaDialog } from '../components/RegistrarParcelaDialog'
import { PendenciasFinanceiras } from '../components/PendenciasFinanceiras'
import { financeiroService } from '../services/financeiro.service'
import type { PacotePaciente, PagamentoSessao, Parcela } from '../types'

export function PagamentosPage(): ReactElement {
  useBreadcrumbs([{ label: 'Financeiro', to: '/financeiro' }, { label: 'Pagamentos' }])
  const [visao, setVisao] = useState<'pendencias' | 'paciente'>('pendencias')
  return (
    <div className="mx-auto max-w-[1100px]">
      <FinanceiroHeader title="Pagamentos" subtitle="Acompanhe cobranças vencidas, pagamentos futuros e o financeiro de cada paciente." />
      <div role="group" aria-label="Visualização dos pagamentos" className="mt-5 flex flex-wrap gap-2">
        <Button variant={visao === 'pendencias' ? 'primary' : 'outline'} aria-pressed={visao === 'pendencias'} onClick={() => setVisao('pendencias')}>Pendências</Button>
        <Button variant={visao === 'paciente' ? 'primary' : 'outline'} aria-pressed={visao === 'paciente'} onClick={() => setVisao('paciente')}>Por paciente</Button>
      </div>
      {visao === 'pendencias' ? <PendenciasFinanceiras /> : <PagamentosPorPaciente />}
    </div>
  )
}

function PagamentosPorPaciente(): ReactElement {
  const [paciente, setPaciente] = useState<PatientOption | null>(null)
  const [items, setItems] = useState<PagamentoSessao[]>([])
  const [pacotes, setPacotes] = useState<PacotePaciente[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<PagamentoSessao | null>(null)
  const [editingParcela, setEditingParcela] = useState<Parcela | null>(null)

  useEffect(() => {
    if (!paciente) return
    let cancelled = false
    setStatus('loading')
    Promise.all([financeiroService.pagamentos(paciente.id), financeiroService.pacotesDoPaciente(paciente.id)])
      .then(([result, atribuicoes]) => {
        if (cancelled) return
        setItems(result)
        setPacotes(atribuicoes)
        setStatus('ready')
      })
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
    }
  }, [paciente, reloadKey])

  const onSaved = (saved: PagamentoSessao) => {
    setItems((list) => list.map((s) => (s.id === saved.id ? saved : s)))
    setEditing((current) => current?.id === saved.id ? saved : current)
  }
  const onPacienteChange = (selecionado: PatientOption) => {
    setItems([])
    setPacotes([])
    setStatus('loading')
    setPaciente(selecionado)
  }
  const parcelas = pacotes.flatMap((pacote) => pacote.parcelas.map((parcela) => ({ pacote, parcela })))

  return (
    <div>
      <section aria-label="Paciente" className="mt-5 rounded-2xl border border-line bg-surface p-5">
        <div className="max-w-[380px]">
          <PatientCombobox value={paciente} onChange={onPacienteChange} />
        </div>
      </section>

      <div className="mt-6">
        {status === 'idle' && (
          <StateCard icon={UserSearch} title="Selecione um paciente">
            Escolha um paciente para ver as sessões pagas e os pagamentos pendentes.
          </StateCard>
        )}

        {status === 'loading' && items.length === 0 && (
          <ul aria-busy="true" aria-label="Carregando pagamentos" className="space-y-3">
            {[0, 1, 2].map((i) => <li key={i} className="h-[56px] animate-pulse rounded-2xl border border-line bg-slate-100/70" />)}
          </ul>
        )}

        {status === 'error' && (
          <StateCard icon={CloudOff} tone="danger" title="Não foi possível carregar os pagamentos"
            actions={<Button onClick={() => setReloadKey((k) => k + 1)}><RefreshCw className="size-4" aria-hidden /> Tentar novamente</Button>}>
            Não conseguimos consultar os pagamentos agora. Tente novamente.
          </StateCard>
        )}

        {status === 'ready' && items.length === 0 && parcelas.length === 0 && (
          <StateCard icon={ReceiptText} title="Nenhuma cobrança encontrada">
            {paciente?.nome} ainda não tem sessões ou parcelas de pacotes.
          </StateCard>
        )}

        {paciente && status !== 'error' && status !== 'idle' && items.length > 0 && (
          <section aria-label={`Sessões de ${paciente.nome}`} className={status === 'loading' ? 'opacity-60 transition-opacity' : undefined}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-body font-bold text-ink">Sessões de {paciente.nome}</h2>
              <span className="text-caption text-muted">{items.length} {items.length === 1 ? 'sessão' : 'sessões'}</span>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              <table className="w-full text-left">
                <thead className="bg-brand-100/60 text-caption text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Sessão</th>
                    <th className="px-5 py-3 font-medium">Valor da sessão</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Registro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((s) => (
                    <tr key={s.id}>
                      <td className="px-5 py-3">
                        <p className="text-body font-semibold text-ink">{fmtDateBr(s.inicio)}</p>
                        <p className="text-caption text-muted">{fmtRange(s)} · {s.local}</p>
                      </td>
                      <td className="px-5 py-3 text-body font-semibold text-ink">{s.coberta_por_pacote ? 'Incluída no pacote' : <>{formatBRL(s.valor)}<span className="block text-caption font-normal text-muted">Recebido: {formatBRL(s.total_pago)} · Saldo: {formatBRL(s.saldo)}</span></>}</td>
                      <td className="px-5 py-3">{s.coberta_por_pacote ? <span className="text-caption text-brand-700">Coberta pelo pacote</span> : <StatusBadge status={s.status} />}</td>
                      <td className="px-5 py-3">
                        <Button variant="outline" size="sm" onClick={() => setEditing(s)} disabled={s.coberta_por_pacote}>Registrar pagamento</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {status === 'ready' && parcelas.length > 0 && (
          <section aria-label="Parcelas de pacotes" className="mt-8">
            <h2 className="mb-3 text-body font-bold text-ink">Parcelas de pacotes</h2>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              <table className="w-full text-left">
                <thead className="bg-brand-100/60 text-caption text-muted"><tr>
                  <th className="px-5 py-3 font-medium">Pacote e vencimento</th><th className="px-5 py-3 font-medium">Valor</th><th className="px-5 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Registro</th>
                </tr></thead>
                <tbody className="divide-y divide-line">
                  {parcelas.map(({ pacote, parcela }) => (
                    <tr key={parcela.id}>
                      <td className="px-5 py-3 text-body text-ink">{pacote.nome} · parcela {parcela.numero}<span className="block text-caption text-muted">Vence em {fmtYmdBr(parcela.vencimento)}</span></td>
                      <td className="px-5 py-3 font-semibold text-ink">{formatBRL(parcela.valor)}</td>
                      <td className="px-5 py-3"><StatusBadge status={parcela.status} /></td>
                      <td className="px-5 py-3"><Button variant="outline" size="sm" onClick={() => setEditingParcela(parcela)}>Registrar status</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      <RegistrarPagamentoDialog sessao={editing} pacienteNome={paciente?.nome ?? ''} onClose={() => setEditing(null)} onSaved={onSaved} />
      <RegistrarParcelaDialog parcela={editingParcela} onClose={() => setEditingParcela(null)} onSaved={() => setReloadKey((key) => key + 1)} />
    </div>
  )
}
