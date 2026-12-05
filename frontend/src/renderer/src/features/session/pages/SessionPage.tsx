import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Check, Clock, CloudOff, Plus, RefreshCw, TriangleAlert, CircleStop, Pause, Play } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { durationMin, expectedEnd, EXTENSAO_MIN, fmtDuration, fmtTime, fmtWeekdayDate, isAlert, isExtended, remainingMs } from '@/features/agenda/lib/time'
import type { Sessao } from '@/features/agenda/types'
import type { FinalizarSessaoInput } from '@/features/financeiro/types'
import { StateCard } from '@/shared/components/StateCard'
import { PageHeader } from '@/shared/components/PageHeader'
import { Button, buttonVariants } from '@/shared/components/ui/Button'
import { Notice } from '@/shared/components/ui/Notice'
import { useNow } from '@/shared/hooks/useNow'
import { cn } from '@/shared/lib/cn'
import { CountdownRing } from '../components/CountdownRing'
import { ExtendDialog } from '../components/ExtendDialog'
import { FinishDialog } from '../components/FinishDialog'
import { useSessions } from '../SessionProvider'

interface ExtendError {
  detail: string
}

export function SessionPage() {
  const { sessions, loaded, failed, lastEnded, refresh, extend, finish, pause, resume, dismissEnded } = useSessions()
  const now = useNow(1_000)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [extendError, setExtendError] = useState<ExtendError | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [toggling, setToggling] = useState(false)
  const [pauseError, setPauseError] = useState<string | null>(null)

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Ao sair da tela, esquece o aviso de "sessão encerrada".
  useEffect(() => () => dismissEnded(), [dismissEnded])

  const current = sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null
  const session = current ? { ...current, fim: new Date(expectedEnd(current, now)).toISOString() } : null

  const handleTogglePause = async (): Promise<void> => {
    if (!session || toggling) return
    setToggling(true)
    setPauseError(null)
    try {
      if (session.status_sessao === 'PAUSADA') await resume(session.id)
      else await pause(session.id)
    } catch (error) {
      setPauseError(normalizeError(error).message)
      void refresh()
    } finally {
      setToggling(false)
    }
  }

  const handleConfirm = async () => {
    if (!session) return
    try {
      await extend(session.id)
      setExtendError(null)
    } catch (error) {
      const err = normalizeError(error)
      // 400 = a consulta já foi estendida ou já terminou: tentar de novo não resolve, então atualizamos a tela.
      if (err.status === 400) void refresh()
      setExtendError({
        detail: err.status === 400 ? err.message : `O término continua às ${fmtTime(session.fim)}. O acréscimo não foi utilizado; tente novamente.`
      })
    } finally {
      setConfirming(false)
    }
  }

  const handleFinish = async (input?: FinalizarSessaoInput) => {
    if (!session) return
    await finish(session.id, input)
    setFinishing(false)
  }

  let body
  if (!loaded) {
    body = <div aria-busy="true" aria-label="Carregando sessão" className="h-[360px] animate-pulse rounded-2xl border border-line bg-slate-100/70" />
  } else if (!session && lastEnded) {
    body = (
      <StateCard icon={Clock} title="Sessão encerrada" actions={<AgendaLink primary />}>
        {`A sessão com ${lastEnded.paciente.nome} terminou às ${fmtTime(lastEnded.fim)}.`}
      </StateCard>
    )
  } else if (!session && failed) {
    body = (
      <StateCard icon={CloudOff} tone="danger" title="Não foi possível carregar a sessão"
        actions={<Button onClick={() => void refresh()}><RefreshCw className="size-4" aria-hidden /> Tentar novamente</Button>}>
        Não conseguimos consultar a sessão agora. Tente novamente.
      </StateCard>
    )
  } else if (!session) {
    body = (
      <StateCard icon={Clock} title="Nenhuma sessão em andamento" actions={<AgendaLink primary label="Ver agenda" />}>
        {'Não há consulta acontecendo neste momento.\nConsulte os próximos horários na sua agenda.'}
      </StateCard>
    )
  } else {
    body = (
      <ActiveSession
        session={session}
        all={sessions}
        now={now}
        extendError={extendError}
        onSelect={(id) => { setSelectedId(id); setExtendError(null) }}
        onExtend={() => setConfirming(true)}
        onFinish={() => setFinishing(true)}
        onTogglePause={() => void handleTogglePause()}
        toggling={toggling}
        pauseError={pauseError}
      />
    )
  }

  return (
    <div className="@container/page w-full">
      <PageHeader title="Sessão" description="Acompanhe o tempo da consulta em andamento." actions={<AgendaLink />} />
      <div className="mt-6">{body}</div>
      <ExtendDialog session={confirming ? session : null} onCancel={() => setConfirming(false)} onConfirm={handleConfirm} />
      <FinishDialog session={finishing ? session : null} onClose={() => setFinishing(false)} onConfirm={handleFinish} />
    </div>
  )
}

function AgendaLink({ primary, label = 'Voltar à agenda' }: { primary?: boolean; label?: string }) {
  return (
    <Link to="/agenda" className={cn(buttonVariants({ variant: primary ? 'primary' : 'outline' }))}>
      {primary ? <CalendarDays className="size-4" aria-hidden /> : <ArrowLeft className="size-4" aria-hidden />} {label}
    </Link>
  )
}

interface ActiveSessionProps {
  session: Sessao
  all: Sessao[]
  now: number
  extendError: ExtendError | null
  onSelect: (id: string) => void
  onExtend: () => void
  onFinish: () => void
  onTogglePause: () => void
  toggling: boolean
  pauseError: string | null
}

function ActiveSession({ session, all, now, extendError, onSelect, onExtend, onFinish, onTogglePause, toggling, pauseError }: ActiveSessionProps) {
  const remaining = remainingMs(session, now)
  const alert = isAlert(session, now)
  const extended = isExtended(session)
  const duration = durationMin(session)
  const initialDuration = Math.round((Date.parse(session.fim_agendado) - Date.parse(session.inicio_agendado)) / 60_000)
  const added = duration - initialDuration
  const minutesLeft = Math.max(1, Math.ceil(remaining / 60_000))
  const paused = session.status_sessao === 'PAUSADA'

  return (
    <div className="space-y-5">
      {all.length > 1 && (
        <div role="radiogroup" aria-label="Sessões em andamento" className="flex flex-wrap gap-2">
          {all.map((s) => (
            <button
              key={s.id} type="button" role="radio" aria-checked={s.id === session.id} onClick={() => onSelect(s.id)}
              className={cn('cursor-pointer rounded-xl border px-3.5 py-2 text-caption font-semibold transition', s.id === session.id ? 'border-brand-700 bg-brand-100 text-brand-700' : 'border-line bg-surface text-muted hover:text-ink')}
            >
              {s.paciente.nome} · até {fmtTime(s.fim)}
            </button>
          ))}
        </div>
      )}

      <section className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-lead font-bold text-brand-700">{session.paciente.nome[0]?.toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lead font-bold text-ink">{session.paciente.nome}</h2>
          <p className="text-caption text-muted">{fmtWeekdayDate(session.inicio)} · {session.local}</p>
        </div>
        <span className="w-32 shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-center text-caption font-medium whitespace-nowrap text-emerald-700">{paused ? 'Pausada' : 'Em andamento'}</span>
      </section>

      {paused ? (
        <Notice tone="info" icon={Pause}>
          <p className="font-semibold">Sessão pausada</p>
          <p>O contador está parado. O término previsto e os próximos horários acompanham a pausa. Retome para continuar o atendimento.</p>
        </Notice>
      ) : remaining <= 0 ? (
        <Notice tone="warning" icon={TriangleAlert}>
          <p className="font-semibold">Tempo previsto esgotado</p>
          <p>Finalize a sessão para liberar o próximo atendimento. Nenhuma sessão começa automaticamente.</p>
        </Notice>
      ) : alert ? (
        <Notice tone="warning" icon={TriangleAlert}>
          <p className="font-semibold">A sessão termina em {minutesLeft} {minutesLeft === 1 ? 'minuto' : 'minutos'}</p>
          <p>{session.paciente.nome} · término previsto às {fmtTime(session.fim)}. Acompanhe o tempo restante.</p>
        </Notice>
      ) : extended ? (
        <Notice tone="success">
          <p className="font-semibold">Sessão estendida em {added} minutos</p>
          <p>Novo término: {fmtTime(session.fim)}. O acréscimo disponível para esta sessão já foi utilizado.</p>
        </Notice>
      ) : (
        <Notice tone="info" className="bg-brand-100/60 text-slate-600">
          <p className="font-semibold text-brand-900">Sessão em andamento</p>
          <p>{session.paciente.nome} · término previsto às {fmtTime(session.fim)}.</p>
        </Notice>
      )}

      <div className="grid items-start gap-5 @min-[700px]/page:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <section className="flex flex-col items-center rounded-2xl border border-line bg-surface p-6">
          <p className="text-caption text-muted tabular-nums">Horário atual: {fmtTime(now)}</p>
          <div className="mt-4">
            <CountdownRing remainingMs={remaining} totalMs={session.duracao_ativa_ms} alert={alert} />
          </div>
          <p className="mt-6 text-lead font-bold whitespace-nowrap text-ink tabular-nums">{fmtTime(session.inicio)} — {fmtTime(session.fim)}</p>
          <p className="mt-1 text-caption text-muted">
            {extended ? `${duration} minutos no total · ${added} minutos acrescentados` : `${duration} minutos previstos para esta consulta`}
          </p>
          {extendError && (
            <Notice tone="error" className="mt-5 w-full">
              <p className="font-semibold">Não foi possível estender a sessão</p>
              <p>{extendError.detail}</p>
            </Notice>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-body font-bold text-ink">Detalhes da sessão</h2>
          <dl className="mt-4 space-y-3.5 text-caption">
            {[
              ['Início', fmtTime(session.inicio)],
              ['Agendado para', fmtTime(session.inicio_agendado)],
              ['Término previsto', fmtTime(session.fim)],
              ['Tempo em pausa', `${Math.floor((session.pausa_acumulada_ms + (session.pausada_em ? Math.max(0, now - new Date(session.pausada_em).getTime()) : 0)) / 60_000)} min`],
              ['Duração inicial', fmtDuration(initialDuration)],
              ['Duração total', fmtDuration(duration)]
            ].map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(0,1fr)_104px] items-center gap-3">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-bold whitespace-nowrap text-ink tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 border-t border-line pt-4">
            <Button variant="outline" loading={toggling} onClick={onTogglePause} className="mb-3 w-full">
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
              {paused ? 'Retomar sessão' : 'Pausar sessão'}
            </Button>
            {pauseError && <Notice tone="error" className="mb-3"><p>{pauseError}</p></Notice>}
            <p className="text-caption text-muted">{extended ? `Acréscimo de ${EXTENSAO_MIN} minutos já utilizado.` : 'Disponível uma vez por sessão'}</p>
            {extended ? (
              <Button variant="outline" disabled className="mt-3 w-full">
                <Check className="size-4" aria-hidden /> Extensão já utilizada
              </Button>
            ) : (
              <Button onClick={onExtend} disabled={toggling} className="mt-3 w-full">
                <Plus className="size-4" aria-hidden /> {extendError ? `Tentar estender +${EXTENSAO_MIN} min` : `Estender +${EXTENSAO_MIN} min`}
              </Button>
            )}
            <Button variant="danger" onClick={onFinish} disabled={toggling} className="mt-2 w-full">
              <CircleStop className="size-4" aria-hidden /> Finalizar sessão
            </Button>
            <p className="mt-2.5 text-caption text-muted">{extended ? 'Não é possível estender novamente esta sessão.' : 'O acréscimo altera o término previsto da consulta.'}</p>
          </div>
        </section>
      </div>
    </div>
  )
}
