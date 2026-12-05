import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { CloudOff, Pencil, RefreshCw, ReceiptText } from 'lucide-react'
import { fmtDateBr, fmtYmdBr } from '@/features/agenda/lib/time'
import { RegistrarPagamentoDialog } from '@/features/financeiro/components/RegistrarPagamentoDialog'
import { RegistrarParcelaDialog } from '@/features/financeiro/components/RegistrarParcelaDialog'
import { EditarValorPacoteDialog } from '@/features/financeiro/components/EditarValorPacoteDialog'
import { StatusBadge } from '@/features/financeiro/components/FinanceiroHeader'
import { financeiroService } from '@/features/financeiro/services/financeiro.service'
import { FORMA_PAGAMENTO_LABEL, type PacotePaciente, type PagamentoSessao, type Parcela, type StatusPagamento } from '@/features/financeiro/types'
import { Button } from '@/shared/components/ui/Button'
import { StateCard } from '@/shared/components/StateCard'
import { formatBRL } from '@/shared/lib/format'
import { maskCpf, maskPhone } from '@/shared/lib/masks'
import type { PatientOutletContext } from './PatientShell'

interface Cobranca {
  id: string
  descricao: string
  detalhe: string
  vencimento: string
  valor: number
  status: StatusPagamento
  pagoEm: string | null
  forma: string | null
  sessao?: PagamentoSessao
  parcela?: Parcela
}

const formatPaymentDate = (date: string) => new Date(date).toLocaleDateString('pt-BR')

export function PatientFinancePage() {
  const { patient } = useOutletContext<PatientOutletContext>()
  const [sessoes, setSessoes] = useState<PagamentoSessao[]>([])
  const [pacotes, setPacotes] = useState<PacotePaciente[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [editingSession, setEditingSession] = useState<PagamentoSessao | null>(null)
  const [editingInstallment, setEditingInstallment] = useState<Parcela | null>(null)
  const [editingPackage, setEditingPackage] = useState<PacotePaciente | null>(null)

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    Promise.all([financeiroService.pagamentos(patient.id), financeiroService.pacotesDoPaciente(patient.id)])
      .then(([pagamentos, atribuicoes]) => {
        if (cancelled) return
        setSessoes(pagamentos)
        setPacotes(atribuicoes)
        setStatus('ready')
      })
      .catch(() => !cancelled && setStatus('error'))
    return () => { cancelled = true }
  }, [patient.id, reloadKey])

  const cobrancas = useMemo<Cobranca[]>(() => [
    ...sessoes.filter((sessao) => !sessao.coberta_por_pacote).flatMap((sessao) => (sessao.parcelas.length ? sessao.parcelas : [{ id: sessao.id, numero: 1, vencimento: sessao.inicio.slice(0, 10), valor: sessao.valor, status: sessao.status === 'PAGA' ? 'PAGA' as const : 'PENDENTE' as const, pago_em: sessao.pago_em, forma_pagamento: sessao.forma_pagamento }]).map((parcela) => ({
      id: `sessao-${sessao.id}-${parcela.id}`,
      descricao: `Sessão avulsa · parcela ${parcela.numero}`,
      detalhe: fmtDateBr(sessao.inicio),
      vencimento: parcela.vencimento,
      valor: parcela.valor,
      status: parcela.status,
      pagoEm: parcela.pago_em,
      forma: parcela.forma_pagamento ? FORMA_PAGAMENTO_LABEL[parcela.forma_pagamento] : null,
      sessao
    }))),
    ...pacotes.flatMap((pacote) => pacote.parcelas.map((parcela) => ({
      id: `parcela-${parcela.id}`,
      descricao: `${pacote.nome} · parcela ${parcela.numero}/${pacote.parcelas.length}`,
      detalhe: `${pacote.quantidade_sessoes} sessões no pacote`,
      vencimento: parcela.vencimento,
      valor: parcela.valor,
      status: parcela.status,
      pagoEm: parcela.pago_em,
      forma: parcela.forma_pagamento ? FORMA_PAGAMENTO_LABEL[parcela.forma_pagamento] : null,
      parcela
    })))
  ], [sessoes, pacotes])

  const pendentes = cobrancas.filter((item) => item.status === 'PENDENTE').sort((a, b) => a.vencimento.localeCompare(b.vencimento))
  const pagas = cobrancas.filter((item) => item.status === 'PAGA').sort((a, b) => (b.pagoEm ?? '').localeCompare(a.pagoEm ?? ''))
  const totalPendente = pendentes.reduce((total, item) => total + item.valor, 0)
  const totalPago = pagas.reduce((total, item) => total + item.valor, 0)
  const sessoesDoPacote = sessoes.filter((sessao) => sessao.coberta_por_pacote)
  const canEdit = patient.status === 'ATIVO'

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lead font-bold text-ink">Financeiro de {patient.nome}</h2>
            <p className="mt-1 text-body text-muted">CPF: {patient.cpf ? maskCpf(patient.cpf) : 'Não informado'} · Telefone: {patient.telefone ? maskPhone(patient.telefone) : 'Não informado'}</p>
          </div>
          <Link to={`/pacientes/${patient.id}`} className="text-body font-semibold text-brand-700 hover:underline">Ver dados pessoais</Link>
        </div>
      </section>

      {status === 'loading' && <p aria-busy="true" className="text-body text-muted">Carregando histórico financeiro…</p>}
      {status === 'error' && (
        <StateCard icon={CloudOff} tone="danger" title="Não foi possível carregar o financeiro" actions={<Button onClick={() => setReloadKey((key) => key + 1)}><RefreshCw className="size-4" aria-hidden /> Tentar novamente</Button>}>
          Tente consultar os pagamentos novamente.
        </StateCard>
      )}

      {status === 'ready' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Summary label="A receber" value={totalPendente} count={pendentes.length} />
            <Summary label="Recebido" value={totalPago} count={pagas.length} />
          </div>

          {cobrancas.length === 0 && <StateCard icon={ReceiptText} title="Nenhum pagamento encontrado">Este paciente ainda não tem sessões avulsas ou parcelas de pacotes para cobrar.</StateCard>}

          {pacotes.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-5">
              <h3 className="text-body font-bold text-ink">Pacotes atribuídos</h3>
              <div className="mt-3 space-y-3">
                {pacotes.map((pacote) => {
                  const pago = pacote.parcelas.filter((parcela) => parcela.status === 'PAGA').reduce((total, parcela) => total + parcela.valor, 0)
                  return <div key={pacote.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
                    <div><p className="font-semibold text-ink">{pacote.nome}</p><p className="text-caption text-muted">{pacote.quantidade_sessoes} sessões · Total {formatBRL(pacote.valor_total)} · Pago {formatBRL(pago)}</p></div>
                    {canEdit && <Button variant="outline" size="sm" onClick={() => setEditingPackage(pacote)} disabled={pacote.parcelas.every((parcela) => parcela.status === 'PAGA')}><Pencil className="size-4" aria-hidden /> Editar valor</Button>}
                  </div>
                })}
              </div>
            </section>
          )}

          <PaymentList title="Pagamentos pendentes" items={pendentes} empty="Nenhum pagamento pendente." canEdit={canEdit} onSession={setEditingSession} onInstallment={setEditingInstallment} />
          <PaymentList title="Histórico de pagamentos" items={pagas} empty="Nenhum pagamento registrado." canEdit={canEdit} onSession={setEditingSession} onInstallment={setEditingInstallment} />

          {sessoesDoPacote.length > 0 && (
            <section className="rounded-2xl border border-line bg-white p-5">
              <h3 className="text-body font-bold text-ink">Atendimentos incluídos nos pacotes</h3>
              <p className="mt-1 text-caption text-muted">Os valores desses atendimentos são cobrados nas parcelas dos pacotes.</p>
              <ul className="mt-3 divide-y divide-line">
                {sessoesDoPacote.map((sessao) => <li key={sessao.id} className="py-2 text-body text-ink">{fmtDateBr(sessao.inicio)} · {sessao.local}</li>)}
              </ul>
            </section>
          )}
        </>
      )}

      <RegistrarPagamentoDialog sessao={editingSession} pacienteNome={patient.nome} onClose={() => setEditingSession(null)} onSaved={(saved) => { setEditingSession((current) => current?.id === saved.id ? saved : current); setSessoes((current) => current.map((sessao) => sessao.id === saved.id ? saved : sessao)) }} />
      <RegistrarParcelaDialog parcela={editingInstallment} onClose={() => setEditingInstallment(null)} onSaved={() => setReloadKey((key) => key + 1)} />
      <EditarValorPacoteDialog pacote={editingPackage} onClose={() => setEditingPackage(null)} onSaved={(atualizado) => setPacotes((current) => current.map((item) => item.id === atualizado.id ? atualizado : item))} />
    </div>
  )
}

function Summary({ label, value, count }: { label: string; value: number; count: number }) {
  return <div className="rounded-2xl border border-line bg-white p-5"><p className="text-caption text-muted">{label} · {count} {count === 1 ? 'cobrança' : 'cobranças'}</p><p className="mt-1 text-[24px] font-bold text-ink">{formatBRL(value)}</p></div>
}

function PaymentList({ title, items, empty, canEdit, onSession, onInstallment }: { title: string; items: Cobranca[]; empty: string; canEdit: boolean; onSession: (item: PagamentoSessao) => void; onInstallment: (item: Parcela) => void }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5">
      <h3 className="text-body font-bold text-ink">{title}</h3>
      {items.length === 0 ? <p className="mt-3 text-body text-muted">{empty}</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-body">
            <thead className="border-b border-line text-caption text-muted"><tr><th className="py-2 font-medium">Cobrança</th><th className="py-2 font-medium">Vencimento / sessão</th><th className="py-2 font-medium">Valor</th><th className="py-2 font-medium">Pagamento</th>{canEdit && <th className="py-2 font-medium">Ação</th>}</tr></thead>
            <tbody className="divide-y divide-line">{items.map((item) => (
              <tr key={item.id}>
                <td className="py-3 pr-3"><p className="font-semibold text-ink">{item.descricao}</p><p className="text-caption text-muted">{item.detalhe}</p></td>
                <td className="py-3 pr-3 text-ink">{fmtYmdBr(item.vencimento)}</td>
                <td className="py-3 pr-3 font-semibold text-ink">{formatBRL(item.valor)}</td>
                <td className="py-3 pr-3"><StatusBadge status={item.status} />{item.pagoEm && <p className="mt-1 text-caption text-muted">{formatPaymentDate(item.pagoEm)}{item.forma ? ` · ${item.forma}` : ''}</p>}</td>
                {canEdit && <td className="py-3"><Button variant="outline" size="sm" onClick={() => item.sessao ? onSession(item.sessao) : item.parcela && onInstallment(item.parcela)}>Registrar status</Button></td>}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}
