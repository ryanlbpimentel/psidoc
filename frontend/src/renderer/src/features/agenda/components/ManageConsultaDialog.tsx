import { useEffect, useRef, useState, type ReactElement } from 'react'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { addMinutesIso, combineToIso, fmtDateBr, fmtTime, limitDurationInput, parseDuration, toYmd } from '../lib/time'
import { consultaService } from '../services/consulta.service'
import { maskMoney, parseMoney } from '@/features/financeiro/lib/format'
import { formatBRL } from '@/shared/lib/format'
import type { Consulta } from '../types'

export function ManageConsultaDialog({ consulta, action, onClose, onChanged }: { consulta: Consulta | null; action: 'edit' | 'delete'; onClose: () => void; onChanged: () => void }): ReactElement | null {
  const [data, setData] = useState('')
  const [hora, setHora] = useState('')
  const [valor, setValor] = useState('')
  const [local, setLocal] = useState('')
  const [hours, setHours] = useState('1')
  const [minutes, setMinutes] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saving = useRef(false)

  useEffect(() => {
    if (!consulta) return
    const inicio = new Date(consulta.inicio_agendado)
    setData(toYmd(inicio))
    setHora(fmtTime(consulta.inicio_agendado))
    setValor(formatBRL(consulta.valor_cobrado ?? 200))
    setLocal(consulta.local)
    const duration = Math.round((Date.parse(consulta.fim_agendado) - Date.parse(consulta.inicio_agendado)) / 60_000)
    setHours(String(Math.floor(duration / 60)))
    setMinutes(String(duration % 60))
    setError(null)
  }, [consulta])

  if (!consulta) return null
  const duration = parseDuration(hours, minutes)
  const end = data && hora && duration !== null ? addMinutesIso(combineToIso(data, hora), duration) : null
  const close = (): void => { if (!saving.current) onClose() }
  const confirm = async (): Promise<void> => {
    if (saving.current) return
    if (consulta.status_sessao !== 'AGENDADA') return setError('Somente sessões ainda não iniciadas podem ser alteradas ou excluídas.')
    if (action === 'edit' && (!data || !hora)) return setError('Informe a nova data e o horário.')
    if (action === 'edit' && duration === null) return setError('Informe uma duração com horas de 0 a 10 e minutos de 0 a 59, de pelo menos 1 minuto.')
    if (action === 'edit' && (!local.trim() || local.trim().length > 255)) return setError('Informe o local com até 255 caracteres.')
    if (action === 'edit' && !consulta.id_pacote_paciente && parseMoney(valor) <= 0) return setError('Informe um valor maior que zero.')
    saving.current = true
    setBusy(true)
    setError(null)
    try {
      if (action === 'delete') await consultaService.remove(consulta.id)
      else await consultaService.reschedule(consulta.id, {
        inicio: combineToIso(data, hora),
        local: local.trim(),
        duracao_minutos: duration!,
        valor_cobrado: consulta.id_pacote_paciente ? undefined : parseMoney(valor)
      })
      onChanged()
      onClose()
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="manage-consulta-title" className="max-w-[520px]">
      <form noValidate onSubmit={(event) => { event.preventDefault(); void confirm() }}>
      <h2 id="manage-consulta-title" className="text-lead font-bold text-ink">{action === 'delete' ? 'Excluir esta sessão?' : 'Alterar sessão'}</h2>
      <p className="mt-2 text-body text-muted">{consulta.paciente.nome} · {fmtDateBr(consulta.inicio_agendado)} às {fmtTime(consulta.inicio_agendado)}</p>
      {action === 'delete' ? (
        <p className="mt-4 text-body text-muted">A sessão e o pagamento associado serão apagados permanentemente.</p>
      ) : (
        <fieldset disabled={busy} className="mt-5 grid grid-cols-2 gap-3">
          <legend className="mb-3 text-body font-semibold text-ink">Data, duração e local</legend>
          <label className="text-body text-ink">Nova data<input type="date" value={data} onChange={(event) => setData(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          <label className="text-body text-ink">Novo horário<input type="time" value={hora} onChange={(event) => setHora(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          <label className="text-body text-ink">Duração — horas<input type="number" min={0} max={10} step={1} value={hours} onChange={(event) => setHours(limitDurationInput(event.target.value, 10))} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          <label className="text-body text-ink">Duração — minutos<input type="number" min={0} max={59} step={1} value={minutes} onChange={(event) => setMinutes(limitDurationInput(event.target.value, 59))} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          <label className="col-span-2 text-body text-ink">Local<input value={local} maxLength={255} onChange={(event) => setLocal(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          {!consulta.id_pacote_paciente && <label className="col-span-2 text-body text-ink">Valor da sessão (R$)<input inputMode="numeric" value={valor} onChange={(event) => setValor(maskMoney(event.target.value))} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>}
          {end && <p className="col-span-2 text-caption text-muted">Término previsto: {fmtDateBr(end)} às {fmtTime(end)}.</p>}
        </fieldset>
      )}
      {error && <Notice tone="error" className="mt-4"><p>{error}</p></Notice>}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button>
        <Button type="submit" variant={action === 'delete' ? 'danger' : 'primary'} loading={busy}>{action === 'delete' ? 'Excluir sessão' : 'Salvar alterações'}</Button>
      </div>
      </form>
    </Modal>
  )
}
