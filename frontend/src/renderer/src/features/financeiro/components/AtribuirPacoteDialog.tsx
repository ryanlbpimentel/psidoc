import { useEffect, useState } from 'react'
import { CalendarDays, Layers } from 'lucide-react'
import { PatientCombobox, type PatientOption } from '@/features/agenda/components/PatientCombobox'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { SelectField } from '@/shared/components/ui/SelectField'
import { normalizeError } from '@/core/http/errors'
import { addDays, combineToIso } from '@/features/agenda/lib/time'
import { pacoteLabel } from '../lib/format'
import { financeiroService } from '../services/financeiro.service'
import type { Pacote, PacotePaciente } from '../types'

interface AtribuirPacoteDialogProps {
  open: boolean
  pacotes: Pacote[]
  onClose: () => void
  onAssigned: (paciente: PatientOption, pacote: PacotePaciente) => void
}

function dateAfterMonth() {
  const date = new Date()
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + 1)
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, lastDay))
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function AtribuirPacoteDialog({ open, pacotes, onClose, onAssigned }: AtribuirPacoteDialogProps) {
  const [paciente, setPaciente] = useState<PatientOption | null>(null)
  const [pacoteId, setPacoteId] = useState('')
  const [quantidadeParcelas, setQuantidadeParcelas] = useState(1)
  const [primeiroVencimento, setPrimeiroVencimento] = useState(dateAfterMonth)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [local, setLocal] = useState('')
  const [atendimentos, setAtendimentos] = useState<{ data: string; hora: string }[]>([])
  const pacoteSelecionado = pacotes.find((item) => item.id === pacoteId)

  useEffect(() => {
    if (!open) return
    setPaciente(null)
    setPacoteId(pacotes[0]?.id ?? '')
    setQuantidadeParcelas(1)
    setPrimeiroVencimento(dateAfterMonth())
    setError(null)
    setLocal('')
  }, [open, pacotes])

  useEffect(() => {
    setAtendimentos(Array.from({ length: pacoteSelecionado?.quantidade_sessoes ?? 0 }, () => ({ data: '', hora: '' })))
  }, [pacoteSelecionado?.id, pacoteSelecionado?.quantidade_sessoes])

  const close = () => !busy && onClose()
  const preencherDatasAutomaticamente = () => {
    const primeira = atendimentos[0]
    if (!primeira?.data || !primeira.hora) {
      setError('Informe a data e o horário da primeira sessão para preencher as demais automaticamente.')
      return
    }
    setAtendimentos((current) => current.map((_, index) => ({ data: addDays(primeira.data, index * 30), hora: primeira.hora })))
    setError(null)
  }

  const submit = async () => {
    if (!paciente || !pacoteId || !primeiroVencimento) {
      setError('Selecione o paciente, o pacote e o primeiro vencimento.')
      return
    }
    if (!local.trim() || atendimentos.some((item) => !item.data || !item.hora)) {
      setError('Informe o local, a data e o horário de cada sessão prevista.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const atribuicao = await financeiroService.atribuirPacote({
        id_paciente: paciente.id,
        id_pacote: pacoteId,
        quantidade_parcelas: quantidadeParcelas,
        primeiro_vencimento: primeiroVencimento,
        atendimentos: atendimentos.map((item) => ({ inicio: combineToIso(item.data, item.hora), local: local.trim() })),
      })
      onAssigned(paciente, atribuicao)
      onClose()
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={close} labelledBy="atribuir-pacote-title" className="max-w-[520px]">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700"><Layers className="size-5" aria-hidden /></span>
        <h2 id="atribuir-pacote-title" className="text-lead font-bold text-ink">Atribuir pacote ao paciente</h2>
      </div>
      <p className="mt-3 text-body text-muted">Escolha o paciente e defina as parcelas do pacote.</p>
      <div className="mt-5 space-y-4">
        <PatientCombobox value={paciente} onChange={setPaciente} />
        <SelectField label="Pacote *" value={pacoteId} onChange={(event) => setPacoteId(event.target.value)} placeholder="Selecione um pacote" options={pacotes.map((item) => ({ value: item.id, label: pacoteLabel(item) }))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-body font-medium text-ink">
            <span>Número de parcelas *</span>
            <input type="number" min={1} max={36} value={quantidadeParcelas} onChange={(event) => setQuantidadeParcelas(Math.max(1, Math.min(36, Number(event.target.value))))} className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-body outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20" />
          </label>
          <label className="space-y-1.5 text-body font-medium text-ink">
            <span>Primeiro vencimento *</span>
            <input type="date" value={primeiroVencimento} onChange={(event) => setPrimeiroVencimento(event.target.value)} className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-body outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20" />
          </label>
        </div>
        <label className="block space-y-1.5 text-body font-medium text-ink">
          <span>Local dos atendimentos *</span>
          <input value={local} onChange={(event) => setLocal(event.target.value)} maxLength={255} className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-body outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20" />
        </label>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-body font-semibold text-ink">Datas previstas das sessões</p>
            <Button variant="outline" size="sm" onClick={preencherDatasAutomaticamente} disabled={busy || atendimentos.length < 2}>
              <CalendarDays className="size-4" aria-hidden /> Preencher a cada 30 dias
            </Button>
          </div>
          <p className="text-caption text-muted">Preencha a primeira data e hora, depois use o botão para gerar as próximas. Você pode ajustar cada sessão antes de atribuir.</p>
          {atendimentos.map((item, index) => (
            <div key={index} className="grid grid-cols-[auto_1fr_1fr] items-end gap-2 rounded-xl border border-line p-3">
              <span className="pb-3 text-caption font-semibold text-ink">{index + 1}.</span>
              <label className="text-caption text-ink">Data<input type="date" value={item.data} onChange={(event) => setAtendimentos((current) => current.map((value, i) => i === index ? { ...value, data: event.target.value } : value))} className="mt-1 h-10 w-full rounded-lg border border-line px-2" /></label>
              <label className="text-caption text-ink">Hora<input type="time" value={item.hora} onChange={(event) => setAtendimentos((current) => current.map((value, i) => i === index ? { ...value, hora: event.target.value } : value))} className="mt-1 h-10 w-full rounded-lg border border-line px-2" /></label>
            </div>
          ))}
        </div>
      </div>
      {error && <Notice tone="error" className="mt-4"><p>{error}</p></Notice>}
      <div className="mt-5 flex justify-end gap-2.5 border-t border-line pt-4">
        <Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button>
        <Button onClick={() => void submit()} loading={busy} disabled={pacotes.length === 0}>Atribuir pacote</Button>
      </div>
    </Modal>
  )
}
