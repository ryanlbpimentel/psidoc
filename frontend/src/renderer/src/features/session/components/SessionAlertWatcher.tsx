import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, TriangleAlert } from 'lucide-react'
import { expectedEnd, fmtTime, isAlert, remainingMs } from '@/features/agenda/lib/time'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { useNow } from '@/shared/hooks/useNow'
import { useSessions } from '../SessionProvider'

function notifyDesktop(title: string, body: string, onClick: () => void): void {
  try {
    if (typeof Notification === 'undefined') return
    const show = () => {
      const notification = new Notification(title, { body })
      notification.onclick = () => {
        notification.close()
        window.focus()
        onClick()
      }
    }
    if (Notification.permission === 'granted') show()
    else if (Notification.permission !== 'denied') void Notification.requestPermission().then((permission) => { if (permission === 'granted') show() }).catch(() => {})
  } catch {
    // O aviso dentro do aplicativo continua disponível sem notificações do sistema.
  }
}

export function SessionAlertWatcher() {
  const { sessions, agenda, start, refresh } = useSessions()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const now = useNow(1_000)
  const notified = useRef(new Set<string>())
  const starting = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleStart = useCallback(async (id: string) => {
    if (starting.current) return
    starting.current = true
    setBusy(true)
    setError(null)
    try {
      await start(id)
      navigate('/sessao')
    } catch (reason) {
      setError(normalizeError(reason).message)
      void refresh()
    } finally {
      starting.current = false
      setBusy(false)
    }
  }, [start, navigate, refresh])

  const due = agenda.filter((c) => c.status_sessao === 'AGENDADA' && new Date(c.inicio_agendado).getTime() <= now)
    .sort((a, b) => a.inicio_agendado.localeCompare(b.inicio_agendado))[0]
  const alerting = sessions.find((s) => isAlert(s, now))
  const dueKey = due ? due.id + ':' + due.inicio_agendado : ''
  const alertKey = alerting ? alerting.id + ':' + alerting.extensao_minutos + ':' + (remainingMs(alerting, now) <= 0 ? 'esgotado' : 'terminando') : ''

  useEffect(() => {
    if (!due || notified.current.has(dueKey)) return
    notified.current.add(dueKey)
    const blocked = sessions.length > 0
    notifyDesktop(blocked ? 'Próximo atendimento aguardando' : 'Hora de iniciar a sessão', due.paciente.nome + ' · agendado às ' + fmtTime(due.inicio_agendado), () => {
      if (blocked) navigate('/sessao')
      else void handleStart(due.id)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a chave identifica o agendamento notificado
  }, [dueKey])

  useEffect(() => {
    if (!alerting || notified.current.has(alertKey)) return
    notified.current.add(alertKey)
    const exhausted = remainingMs(alerting, now) <= 0
    notifyDesktop(exhausted ? 'Tempo previsto esgotado' : 'A sessão está terminando', alerting.paciente.nome + ' · finalize manualmente ao encerrar o atendimento.', () => navigate('/sessao'))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a chave identifica a sessão e a fase do aviso
  }, [alertKey])

  return <>
    {due && <div role="status" className="flex flex-wrap items-center gap-3 border-b border-brand-700/20 bg-brand-100 px-8 py-3 text-body text-brand-900">
      <Bell className="size-4 shrink-0" aria-hidden />
      <p className="flex-1"><span className="font-semibold">{due.paciente.nome} · agendado às {fmtTime(due.inicio_agendado)}.</span>{' '}
        {sessions.length > 0 ? 'Aguarda a finalização da sessão atual.' : 'Tudo pronto? Inicie quando começar o atendimento.'}
      </p>
      {sessions.length > 0 ? <Link to="/sessao" className="font-semibold hover:underline">Ver sessão atual</Link> : <Button size="sm" loading={busy} onClick={() => void handleStart(due.id)}>Iniciar sessão <ArrowRight className="size-4" aria-hidden /></Button>}
    </div>}
    {error && <div role="alert" className="bg-red-50 px-8 py-2 text-body text-danger">{error}</div>}
    {alerting && !pathname.startsWith('/sessao') && <div role="alert" className="flex items-center gap-3 border-b border-amber-200 bg-amber-50 px-8 py-2.5 text-body text-amber-900">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <p className="flex-1">{remainingMs(alerting, now) <= 0 ? 'Tempo previsto esgotado. Finalize a sessão para liberar o próximo atendimento.' : 'A sessão com ' + alerting.paciente.nome + ' termina em ' + Math.ceil(remainingMs(alerting, now) / 60_000) + ' min, às ' + fmtTime(expectedEnd(alerting, now)) + '.'}</p>
      <Link to="/sessao" className="flex shrink-0 items-center gap-1 font-semibold hover:underline">Ver sessão <ArrowRight className="size-3.5" aria-hidden /></Link>
    </div>}
  </>
}
