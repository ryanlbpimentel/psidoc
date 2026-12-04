import { useEffect, useState } from 'react'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { combineToIso, fmtDateBr, fmtTime, toYmd } from '../lib/time'
import { consultaService } from '../services/consulta.service'
import { maskMoney, parseMoney } from '@/features/financeiro/lib/format'
import { formatBRL } from '@/shared/lib/format'
import type { Consulta } from '../types'

export function ManageConsultaDialog({ consulta, action, onClose, onChanged }: { consulta: Consulta | null; action: 'edit' | 'delete'; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState('')
  const [hora, setHora] = useState('')
  const [valor, setValor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!consulta) return
    const inicio = new Date(consulta.inicio_agendado)
    setData(toYmd(inicio))
    setHora(fmtTime(consulta.inicio_agendado))
    setValor(formatBRL(consulta.valor_cobrado ?? 200))
    setError(null)
  }, [consulta])

  if (!consulta) return null
  const close = () => !busy && onClose()
  const confirm = async () => {
    if (action === 'edit' && (!data || !hora)) return setError('Informe a nova data e o horário.')
    if (action === 'edit' && !consulta.id_pacote_paciente && parseMoney(valor) <= 0) return setError('Informe um valor maior que zero.')
    setBusy(true)
    setError(null)
    try {
      if (action === 'delete') await consultaService.remove(consulta.id)
      else await consultaService.reschedule(consulta.id, combineToIso(data, hora), consulta.id_pacote_paciente ? undefined : parseMoney(valor))
      onChanged()
      onClose()
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="manage-consulta-title" className="max-w-[460px]">
      <h2 id="manage-consulta-title" className="text-lead font-bold text-ink">{action === 'delete' ? 'Excluir esta sessão?' : 'Alterar sessão'}</h2>
      <p className="mt-2 text-body text-muted">{consulta.paciente.nome} · {fmtDateBr(consulta.inicio_agendado)} às {fmtTime(consulta.inicio_agendado)}</p>
      {action === 'delete' ? (
        <p className="mt-4 text-body text-muted">A sessão e o pagamento associado serão apagados permanentemente.</p>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3">
          <label className="text-body text-ink">Nova data<input type="date" value={data} onChange={(event) => setData(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          <label className="text-body text-ink">Novo horário<input type="time" value={hora} onChange={(event) => setHora(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>
          {!consulta.id_pacote_paciente && <label className="col-span-2 text-body text-ink">Valor da sessão (R$)<input inputMode="numeric" value={valor} onChange={(event) => setValor(maskMoney(event.target.value))} className="mt-1 h-11 w-full rounded-xl border border-line px-3" /></label>}
        </div>
      )}
      {error && <Notice tone="error" className="mt-4"><p>{error}</p></Notice>}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button>
        <Button variant={action === 'delete' ? 'danger' : 'primary'} loading={busy} onClick={() => void confirm()}>{action === 'delete' ? 'Excluir sessão' : 'Salvar alterações'}</Button>
      </div>
    </Modal>
  )
}
