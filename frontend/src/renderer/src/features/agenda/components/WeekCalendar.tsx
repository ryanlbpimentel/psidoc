import { useEffect, useMemo, useRef, type ReactElement } from 'react'
import { cn } from '@/shared/lib/cn'
import { daySegments, HOUR_HEIGHT, SESSION_STATUS_LABEL, type CalendarSlot } from '../lib/calendar'
import { fmtTime, fmtYmdBr, fromYmd, toYmd } from '../lib/time'
import type { Consulta } from '../types'

interface WeekCalendarProps {
  days: string[]
  items: Consulta[]
  now: number
  onCreate: (slot: CalendarSlot) => void
  onSelect: (consulta: Consulta) => void
}

export function WeekCalendar({
  days,
  items,
  now,
  onCreate,
  onSelect
}: WeekCalendarProps): ReactElement {
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = HOUR_HEIGHT * 8
  }, [])
  const columns = useMemo(
    () => days.map((day) => ({ day, segments: daySegments(items, day) })),
    [days, items]
  )
  const today = toYmd(new Date(now))
  const clock = new Date(now)
  const currentMinute = clock.getHours() * 60 + clock.getMinutes()
  return (
    <div
      ref={scroll}
      className="max-h-[640px] overflow-auto rounded-2xl border border-line bg-surface"
      aria-label="Calendário semanal de 24 horas"
    >
      <div className="min-w-[820px]">
        <div className="sticky top-0 z-30 grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-line bg-surface shadow-sm">
          <div className="flex items-end justify-center px-1 py-3 text-[11px] text-muted">
            Horário
          </div>
          {days.map((day) => (
            <div
              key={day}
              className={cn(
                'border-l border-line px-1 py-2 text-center',
                day === today && 'bg-brand-100/50'
              )}
            >
              <p className="text-caption text-muted">
                {fromYmd(day).toLocaleDateString('pt-BR', { weekday: 'short' })}
              </p>
              <p
                className={cn(
                  'mx-auto mt-1 flex size-8 items-center justify-center rounded-full text-lead font-semibold',
                  day === today ? 'bg-brand-700 text-white' : 'text-ink'
                )}
              >
                {fromYmd(day).getDate()}
              </p>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))]">
          <div className="relative bg-surface" style={{ height: HOUR_HEIGHT * 24 }} aria-hidden>
            {Array.from({ length: 24 }, (_, hour) => (
              <div
                key={hour}
                className="absolute right-2 text-[11px] text-muted tabular-nums"
                style={{ top: hour * HOUR_HEIGHT + 3 }}
              >
                {String(hour).padStart(2, '0')}:00
              </div>
            ))}
            <span className="absolute right-2 bottom-0 text-[11px] text-muted tabular-nums">24:00</span>
          </div>
          {columns.map(({ day, segments }) => (
            <div
              key={day}
              className={cn('relative border-l border-line', day === today && 'bg-brand-100/20')}
              style={{ height: HOUR_HEIGHT * 24 }}
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <button
                  key={hour}
                  type="button"
                  className="absolute left-0 w-full cursor-pointer border-t border-line text-left transition hover:bg-brand-100/60 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-brand-700"
                  style={{ top: hour * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                  onClick={() =>
                    onCreate({ date: day, time: `${String(hour).padStart(2, '0')}:00` })
                  }
                  aria-label={`Agendar sessão em ${fmtYmdBr(day)} às ${String(hour).padStart(2, '0')}:00`}
                />
              ))}
              {segments.map((segment) => (
                <button
                  key={segment.consulta.id}
                  type="button"
                  onClick={() => onSelect(segment.consulta)}
                  className={cn(
                    'absolute z-10 cursor-pointer overflow-hidden rounded-lg border-l-[3px] px-1.5 py-1 text-left shadow-sm transition hover:z-20 hover:brightness-95 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-700',
                    segment.consulta.status_sessao === 'FINALIZADA'
                      ? 'border-slate-400 bg-slate-100 text-slate-700'
                      : segment.consulta.status_sessao === 'EM_ANDAMENTO'
                        ? 'border-emerald-700 bg-emerald-100 text-emerald-950'
                        : segment.consulta.status_sessao === 'PAUSADA'
                          ? 'border-amber-600 bg-amber-100 text-amber-950'
                          : 'border-brand-700 bg-brand-100 text-brand-900'
                  )}
                  style={{
                    top: (segment.start / 60) * HOUR_HEIGHT,
                    height: Math.max(((segment.end - segment.start) / 60) * HOUR_HEIGHT - 2, 3),
                    left: `calc(${(segment.column / segment.columns) * 100}% + 2px)`,
                    width: `calc(${100 / segment.columns}% - 4px)`
                  }}
                  title={`${segment.consulta.paciente.nome} · ${fmtTime(segment.consulta.inicio_agendado)}–${fmtTime(segment.consulta.fim_agendado)} · ${segment.consulta.local} · ${SESSION_STATUS_LABEL[segment.consulta.status_sessao]}`}
                  aria-label={`Ver sessão de ${segment.consulta.paciente.nome}, ${fmtTime(segment.consulta.inicio_agendado)} às ${fmtTime(segment.consulta.fim_agendado)}, ${SESSION_STATUS_LABEL[segment.consulta.status_sessao]}`}
                >
                  <p className="truncate text-caption font-bold">
                    {segment.consulta.paciente.nome}
                  </p>
                  <p className="truncate text-[11px] tabular-nums">
                    {segment.continuesBefore ? 'Continuação · ' : ''}
                    {fmtTime(segment.consulta.inicio_agendado)}–
                    {fmtTime(segment.consulta.fim_agendado)}
                  </p>
                  {segment.end - segment.start >= 50 && (
                    <p className="truncate text-[11px]">
                      {SESSION_STATUS_LABEL[segment.consulta.status_sessao]}
                    </p>
                  )}
                </button>
              ))}
              {day === today && (
                <div
                  className="pointer-events-none absolute z-20 h-px w-full bg-red-500"
                  style={{ top: (currentMinute / 60) * HOUR_HEIGHT }}
                  aria-hidden
                >
                  <span className="absolute -top-1 -left-1 size-2 rounded-full bg-red-500" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
