import { useEffect, useState } from 'react'
import { CloudOff, Layers, Pencil, RefreshCw, UserSearch, Trash2 } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { PatientCombobox, type PatientOption } from '@/features/agenda/components/PatientCombobox'
import { fmtYmdBr } from '@/features/agenda/lib/time'
import { useBreadcrumbs } from '@/layout/breadcrumbContext'
import { Button } from '@/shared/components/ui/Button'
import { SelectField } from '@/shared/components/ui/SelectField'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { StateCard } from '@/shared/components/StateCard'
import { cn } from '@/shared/lib/cn'
import { formatBRL } from '@/shared/lib/format'
import { FinanceiroHeader, StatusBadge } from '../components/FinanceiroHeader'
import { EditarValorPacoteDialog } from '../components/EditarValorPacoteDialog'
import { pacoteLabel } from '../lib/format'
import { financeiroService } from '../services/financeiro.service'
import type { PacotePaciente } from '../types'

export function ParcelasPage() {
  useBreadcrumbs([{ label: 'Financeiro', to: '/financeiro' }, { label: 'Pacotes', to: '/financeiro/pacotes' }, { label: 'Parcelas' }])
  const [paciente, setPaciente] = useState<PatientOption | null>(null)
  const [pacotes, setPacotes] = useState<PacotePaciente[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [reloadKey, setReloadKey] = useState(0)
  const [removing, setRemoving] = useState(false)
  const [editing, setEditing] = useState<PacotePaciente | null>(null)
  const [busy, setBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)

  useEffect(() => {
    if (!paciente) return
    let cancelled = false
    setStatus('loading')
    financeiroService
      .pacotesDoPaciente(paciente.id)
      .then((result) => {
        if (cancelled) return
        setPacotes(result)
        setSelectedId(result[0]?.id ?? '')
        setStatus('ready')
      })
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
    }
  }, [paciente, reloadKey])

  const pacote = pacotes.find((p) => p.id === selectedId)
  const onPacienteChange = (selecionado: PatientOption) => {
    setPacotes([])
    setSelectedId('')
    setStatus('loading')
    setPaciente(selecionado)
  }
  const pago = pacote?.parcelas.filter((p) => p.status === 'PAGA').reduce((s, p) => s + p.valor, 0) ?? 0
  const pendente = pacote?.parcelas.filter((p) => p.status === 'PENDENTE').reduce((s, p) => s + p.valor, 0) ?? 0
  const desatribuir = async () => {
    if (!pacote) return
    setBusy(true)
    setRemoveError(null)
    try {
      await financeiroService.desatribuirPacote(pacote.id)
      const restantes = pacotes.filter((item) => item.id !== pacote.id)
      setPacotes(restantes)
      setSelectedId(restantes[0]?.id ?? '')
      setRemoving(false)
    } catch (cause) {
      setRemoveError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="@container/page w-full">
      <FinanceiroHeader title="Parcelas do pacote" subtitle="Acompanhe os valores pagos e pendentes do pacote selecionado." />

      <section aria-label="Paciente e pacote" className="mt-5 grid gap-4 rounded-2xl border border-line bg-surface p-5 @min-[640px]/page:grid-cols-2">
        <PatientCombobox value={paciente} onChange={onPacienteChange} />
        <SelectField
          label="Pacote selecionado"
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          disabled={status !== 'ready' || pacotes.length === 0}
          placeholder={pacotes.length === 0 ? 'Nenhum pacote' : undefined}
          options={pacotes.map((p) => ({ value: p.id, label: pacoteLabel(p) }))}
        />
      </section>

      <div className="mt-6">
        {status === 'idle' && (
          <StateCard icon={UserSearch} title="Selecione um paciente">
            Escolha um paciente para ver os pacotes e as parcelas dele.
          </StateCard>
        )}

        {status === 'loading' && (
          <ul aria-busy="true" aria-label="Carregando parcelas" className="grid gap-4 @min-[640px]/page:grid-cols-3">
            {[0, 1, 2].map((i) => <li key={i} className="h-[92px] animate-pulse rounded-2xl border border-line bg-slate-100/70" />)}
          </ul>
        )}

        {status === 'error' && (
          <StateCard icon={CloudOff} tone="danger" title="Não foi possível carregar as parcelas"
            actions={<Button onClick={() => setReloadKey((k) => k + 1)}><RefreshCw className="size-4" aria-hidden /> Tentar novamente</Button>}>
            Não conseguimos consultar os pacotes do paciente agora. Tente novamente.
          </StateCard>
        )}

        {status === 'ready' && !pacote && (
          <StateCard icon={Layers} title="Nenhum pacote para este paciente">
            {paciente?.nome} não tem pacote de sessões com parcelas.
          </StateCard>
        )}

        {status === 'ready' && pacote && (
          <>
            <div className="grid gap-4 @min-[640px]/page:grid-cols-3">
              <Total label="Valor total do pacote" value={pacote.valor_total} className="text-brand-700" />
              <Total label="Total pago" value={pago} className="text-emerald-700" />
              <Total label="Total pendente" value={pendente} className="text-ink" />
            </div>

            <div className="mt-6 mb-3 flex items-center justify-between">
              <h2 className="text-body font-bold text-ink">
                {pacote.nome} · {pacote.parcelas.length} parcelas
              </h2>
              <span className="text-caption text-muted">{pacote.quantidade_sessoes} sessões no pacote</span>
            </div>
            <div className="mb-3 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(pacote)} disabled={pacote.parcelas.every((parcela) => parcela.status === 'PAGA')}>
                <Pencil className="size-4" aria-hidden /> Editar valor do pacote
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { setRemoveError(null); setRemoving(true) }}>
                <Trash2 className="size-4" aria-hidden /> Desatribuir pacote
              </Button>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              <table className="w-full text-left">
                <thead className="bg-brand-100/60 text-caption text-muted">
                  <tr>
                    <th className="px-5 py-3 font-medium">Parcela</th>
                    <th className="px-5 py-3 font-medium">Vencimento</th>
                    <th className="px-5 py-3 font-medium">Valor</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pacote.parcelas.map((p) => (
                    <tr key={p.numero} className="text-body text-ink">
                      <td className="px-5 py-4 font-semibold">{p.numero} de {pacote.parcelas.length}</td>
                      <td className="px-5 py-4">{fmtYmdBr(p.vencimento)}</td>
                      <td className="px-5 py-4 font-semibold">{formatBRL(p.valor)}</td>
                      <td className="px-5 py-4"><StatusBadge status={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-caption text-muted">Parcelas pagas entram no faturamento do mês do recebimento.</p>
          </>
        )}
      </div>
      <Modal open={removing && !!pacote} onClose={() => !busy && setRemoving(false)} labelledBy="desatribuir-title" className="max-w-[460px]">
        <h2 id="desatribuir-title" className="text-lead font-bold text-ink">Desatribuir este pacote?</h2>
        <p className="mt-2 text-body text-muted">O pacote será removido de {paciente?.nome}. Consultas, parcelas e recebimentos associados serão apagados permanentemente.</p>
        {removeError && <Notice tone="error" className="mt-4"><p>{removeError}</p></Notice>}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="outline" onClick={() => setRemoving(false)} disabled={busy}>Manter pacote</Button>
          <Button variant="danger" onClick={() => void desatribuir()} loading={busy}>Desatribuir</Button>
        </div>
      </Modal>
      <EditarValorPacoteDialog pacote={editing} onClose={() => setEditing(null)} onSaved={(atualizado) => setPacotes((current) => current.map((item) => item.id === atualizado.id ? atualizado : item))} />
    </div>
  )
}

function Total({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <p className="text-caption text-muted">{label}</p>
      <p className={cn('mt-1.5 text-[24px] leading-tight font-bold', className)}>{formatBRL(value)}</p>
    </div>
  )
}
