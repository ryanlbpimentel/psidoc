import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { ChevronLeft, ChevronRight, CloudOff, RefreshCw } from 'lucide-react'
import { getErrorMessage } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { PickerField } from '@/shared/components/ui/PickerField'
import { StateCard } from '@/shared/components/StateCard'
import { calendarDays, moveCalendar, type CalendarMode, type CalendarSlot } from '../lib/calendar'
import { endOfDayIso, fmtPeriod, fromYmd, startOfDayIso, toYmd } from '../lib/time'
import { consultaService } from '../services/consulta.service'
import type { Consulta } from '../types'
import { MonthCalendar } from './MonthCalendar'
import { WeekCalendar } from './WeekCalendar'

interface AgendaCalendarProps {
  date: string
  mode: CalendarMode
  now: number
  revision: string
  onDateChange: (date: string) => void
  onModeChange: (mode: CalendarMode) => void
  onCreate: (slot: CalendarSlot) => void
  onSelect: (consulta: Consulta) => void
}

export function AgendaCalendar({
  date,
  mode,
  now,
  revision,
  onDateChange,
  onModeChange,
  onCreate,
  onSelect
}: AgendaCalendarProps): ReactElement {
  const days = useMemo(() => calendarDays(date, mode), [date, mode])
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<{ key: string; items?: Consulta[]; error?: string } | null>(
    null
  )
  const from = days[0]
  const to = days[days.length - 1]
  const key = JSON.stringify([from, to, revision, reload])
  useEffect(() => {
    const controller = new AbortController()
    consultaService
      .list(
        { from: startOfDayIso(from), to: endOfDayIso(to), referencia: 'ATENDIMENTO' },
        controller.signal
      )
      .then((items) => {
        if (!controller.signal.aborted) setResult({ key, items })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, error: getErrorMessage(error) })
      })
    return () => controller.abort()
  }, [from, to, key])
  const loading = result?.key !== key
  const error = loading ? undefined : result?.error
  const items = loading ? undefined : result?.items
  const today = toYmd(new Date(now))
  const period =
    mode === 'SEMANA'
      ? fmtPeriod(from, to)
      : fromYmd(date).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const showWeek = (day: string): void => {
    onDateChange(day)
    onModeChange('SEMANA')
  }
  return (
    <section className="mt-5 space-y-4" aria-label="Calendário de sessões" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => onDateChange(today)}>
            Hoje
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={mode === 'SEMANA' ? 'Semana anterior' : 'Mês anterior'}
            onClick={() => onDateChange(moveCalendar(date, mode, -1))}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={mode === 'SEMANA' ? 'Próxima semana' : 'Próximo mês'}
            onClick={() => onDateChange(moveCalendar(date, mode, 1))}
          >
            <ChevronRight className="size-4" aria-hidden />
          </Button>
          <h2 className="text-body font-bold capitalize text-ink" aria-live="polite">
            {period}
          </h2>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-[165px]">
            <PickerField
              label="Ir para data"
              type="date"
              value={date}
              onChange={(event) => {
                if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) onDateChange(event.target.value)
              }}
            />
          </div>
          <div role="group" aria-label="Período do calendário" className="flex gap-1">
            <Button
              size="sm"
              variant={mode === 'SEMANA' ? 'primary' : 'outline'}
              aria-pressed={mode === 'SEMANA'}
              onClick={() => onModeChange('SEMANA')}
            >
              Semana
            </Button>
            <Button
              size="sm"
              variant={mode === 'MES' ? 'primary' : 'outline'}
              aria-pressed={mode === 'MES'}
              onClick={() => onModeChange('MES')}
            >
              Mês
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Atualizar calendário"
            onClick={() => setReload((value) => value + 1)}
          >
            <RefreshCw className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
      <p className="text-caption text-muted">
        {mode === 'SEMANA'
          ? 'Clique em uma faixa de horário para agendar ou em uma sessão para ver os detalhes. O horário pode ser ajustado no formulário.'
          : 'Use + para agendar, clique em uma sessão para ver detalhes ou no dia para abrir sua semana.'}{' '}
        Os blocos seguem os horários agendados.
      </p>
      {loading ? (
        <div
          role="status"
          className="flex h-[400px] items-center justify-center rounded-2xl border border-line bg-surface text-body text-muted"
        >
          Carregando calendário…
        </div>
      ) : error ? (
        <StateCard
          icon={CloudOff}
          tone="danger"
          title="Não foi possível carregar o calendário"
          actions={
            <Button variant="outline" onClick={() => setReload((value) => value + 1)}>
              Tentar novamente
            </Button>
          }
        >
          {error}
        </StateCard>
      ) : items ? (
        <>
          <p className="text-caption text-muted">
            {items.length} {items.length === 1 ? 'sessão no período' : 'sessões no período'}
            {items.length === 0 ? ' · Escolha um horário para criar o primeiro agendamento.' : ''}
          </p>
          {mode === 'SEMANA' ? (
            <WeekCalendar
              days={days}
              items={items}
              now={now}
              onCreate={onCreate}
              onSelect={onSelect}
            />
          ) : (
            <MonthCalendar
              days={days}
              date={date}
              items={items}
              today={today}
              onCreate={onCreate}
              onSelect={onSelect}
              onWeek={showWeek}
            />
          )}
        </>
      ) : null}
    </section>
  )
}
