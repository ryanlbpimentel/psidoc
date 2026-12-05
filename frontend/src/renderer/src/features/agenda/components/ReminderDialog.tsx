import { useEffect, useState, type ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { Copy, MessageCircle, X } from 'lucide-react'
import { useAuth } from '@/core/auth/AuthContext'
import { normalizeError } from '@/core/http/errors'
import { patientsService } from '@/features/patients/services/patients.service'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { buildReminderMessage, maskPhone } from '../lib/reminder'
import { consultaService } from '../services/consulta.service'
import { CHANNEL_LABEL, type Consulta, type ReminderChannel } from '../types'

interface ReminderDialogProps {
  consulta: Consulta | null
  onClose: () => void
  onUpdated: () => void
}

export function ReminderDialog({ consulta, onClose, onUpdated }: ReminderDialogProps): ReactElement | null {
  const { user } = useAuth()
  const [contact, setContact] = useState<{ id: string; phone: string | null } | null>(null)
  const [channel, setChannel] = useState<ReminderChannel>('WHATSAPP')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!consulta || consulta.status_sessao !== 'AGENDADA') return
    let cancelled = false
    patientsService.get(consulta.id_paciente).then((patient) => {
      if (!cancelled) setContact({ id: consulta.id, phone: patient.telefone ?? null })
    }).catch(() => {
      if (!cancelled) setError('Não foi possível carregar o telefone. Você ainda pode copiar a mensagem ou tentar o reenvio.')
    })
    return () => { cancelled = true }
  }, [consulta])

  if (!consulta || consulta.status_sessao !== 'AGENDADA') return null
  const message = buildReminderMessage(consulta, user?.name ?? '')
  const noPhone = contact?.id === consulta.id && !contact.phone
  const close = (): void => { if (!sending) onClose() }
  const send = async (): Promise<void> => {
    if (consulta.status_sessao !== 'AGENDADA' || sending) return
    setSending(true)
    setError(null)
    try {
      await consultaService.sendReminder(consulta.id, channel)
      setSent(true)
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setSending(false)
      onUpdated()
    }
  }
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
    } catch {
      setError('Não foi possível copiar. Selecione o texto da mensagem abaixo e copie manualmente.')
    }
  }

  return (
    <Modal open onClose={close} labelledBy="reminder-title" className="max-w-[540px]">
      <div className="flex items-center gap-3">
        <MessageCircle className="size-5 text-brand-700" aria-hidden />
        <h2 id="reminder-title" className="flex-1 text-lead font-bold text-ink">{sent ? 'Lembrete enviado' : 'Recuperar envio do lembrete'}</h2>
        <button type="button" onClick={close} disabled={sending} aria-label="Fechar janela" className="cursor-pointer rounded-lg p-1.5 text-muted disabled:opacity-40"><X className="size-4" /></button>
      </div>
      <p className="mt-4 text-body text-muted">Reenvie pelo sistema ou copie a mensagem deste paciente para enviar manualmente.</p>
      {consulta.status_lembrete === 'ENVIANDO' && !sent && <Notice tone="warning" className="mt-4">O envio anterior ficou sem confirmação. Confira se o paciente já recebeu antes de reenviar.</Notice>}
      <div className="mt-4 rounded-xl bg-brand-100/60 p-4">
        <p className="text-body font-bold text-ink">{consulta.paciente.nome}</p>
        <p className="mt-1 text-caption text-muted">{contact?.phone ? maskPhone(contact.phone) : noPhone ? 'Telefone não cadastrado' : 'Consultando telefone…'}</p>
      </div>
      <p className="mt-4 mb-1.5 text-caption font-semibold text-ink">Mensagem do lembrete</p>
      <p className="select-text rounded-xl border border-line bg-slate-50 px-4 py-3.5 text-body leading-relaxed whitespace-pre-wrap text-ink">{message}</p>
      {!sent && <div role="radiogroup" aria-label="Canal do reenvio" className="mt-4 flex gap-2">
        {(Object.keys(CHANNEL_LABEL) as ReminderChannel[]).map((value) => <Button key={value} variant={channel === value ? 'primary' : 'outline'} size="sm" role="radio" aria-checked={channel === value} disabled={sending} onClick={() => setChannel(value)}>{CHANNEL_LABEL[value]}</Button>)}
      </div>}
      {error && <Notice tone="error" className="mt-4">{error}</Notice>}
      {noPhone && <Notice tone="warning" className="mt-4">Cadastre um telefone para reenviar pelo sistema. <Link className="underline" to={`/pacientes/${consulta.id_paciente}`}>Ver cadastro do paciente</Link></Notice>}
      {sent && <Notice tone="success" className="mt-4">Envio aceito pelo provedor. Isso não confirma entrega ou leitura.</Notice>}
      <p role="status" className="mt-3 text-caption text-muted">{copied ? 'Mensagem copiada. A cópia não registra um envio pelo sistema.' : 'Não haverá nova tentativa automática.'}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2.5 border-t border-line pt-4">
        <Button variant="outline" onClick={() => void copy()}><Copy className="size-4" aria-hidden /> {copied ? 'Copiar novamente' : 'Copiar mensagem'}</Button>
        {sent ? <Button onClick={close}>Voltar à agenda</Button> : <Button onClick={() => void send()} disabled={sending || noPhone} loading={sending}><MessageCircle className="size-4" aria-hidden /> {sending ? 'Reenviando…' : `Reenviar por ${CHANNEL_LABEL[channel]}`}</Button>}
      </div>
    </Modal>
  )
}
