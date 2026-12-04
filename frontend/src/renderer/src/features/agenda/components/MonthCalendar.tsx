import { useMemo, type ReactElement } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { daySegments, type CalendarSlot } from '../lib/calendar'
import { appointmentInterval, fmtTime, fmtYmdBr, fromYmd } from '../lib/time'
import type { Consulta } from '../types'

export function MonthCalendar({
  days,
  date,
  items,
  today,
  onCreate,
  onSelect,
  onWeek
}: {
  days: string[]
  date: string
  items: Consulta[]
  today: string
  onCreate: (slot: CalendarSlot) => void
  onSelect: (consulta: Consulta) => void
  onWeek: (day: string) => void
}): ReactElement {
  const cells = useMemo(
    () => days.map((day) => ({ day, segments: daySegments(items, day) })),
    [days, items]
  )
  return (
    <div
      className="overflow-x-auto rounded-2xl border border-line bg-surface"
      aria-label="Calendário mensal"
    >
      <div className="min-w-[760px]">
        <div className="grid grid-cols-7 border-b border-line bg-slate-50">
          {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day) => (
            <div key={day} className="px-2 py-3 text-center text-caption font-semibold text-muted">
              {day}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map(({ day, segments }) => (
            <section
              key={day}
              aria-label={fmtYmdBr(day)}
              className={cn(
                'min-h-[150px] border-r border-b border-line p-1.5',
                day.slice(0, 7) !== date.slice(0, 7) && 'bg-slate-50/70'
              )}
            >
              <div className="mb-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onWeek(day)}
                  aria-label={`Ver semana de ${fmtYmdBr(day)}`}
                  className={cn(
                    'flex size-8 cursor-pointer items-center justify-center rounded-full text-caption font-semibold hover:ring-2 hover:ring-brand-100',
                    day === today
                      ? 'bg-brand-700 text-white'
                      : day.slice(0, 7) === date.slice(0, 7)
                        ? 'text-ink'
                        : 'text-muted'
                  )}
                >
                  {fromYmd(day).getDate()}
                </button>
                <button
                  type="button"
                  onClick={() => onCreate({ date: day, time: '09:00' })}
                  aria-label={`Agendar sessão em ${fmtYmdBr(day)}`}
                  className="cursor-pointer rounded-lg p-1 text-muted hover:bg-brand-100 hover:text-brand-700"
                >
                  <Plus className="size-3.5" aria-hidden />
                </button>
              </div>
              <ul className="space-y-1">
                {segments.slice(0, 3).map(({ consulta, continuesBefore }) => (
                  <li key={consulta.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(consulta)}
                      className={cn(
                        'grid w-full cursor-pointer grid-cols-[40px_minmax(0,1fr)] items-center gap-1 rounded px-1.5 py-1 text-left text-[11px] hover:brightness-95',
                        consulta.status_sessao === 'FINALIZADA'
                          ? 'bg-slate-100 text-slate-600'
                          : consulta.status_sessao === 'EM_ANDAMENTO'
                            ? 'bg-emerald-100 text-emerald-900'
                            : consulta.status_sessao === 'PAUSADA'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-brand-100 text-brand-900'
                      )}
                      title={`${consulta.paciente.nome} · ${fmtTime(appointmentInterval(consulta).inicio)}–${fmtTime(appointmentInterval(consulta).fim)}`}
                      aria-label={`Ver sessão de ${consulta.paciente.nome} em ${fmtYmdBr(day)} às ${fmtTime(appointmentInterval(consulta).inicio)}`}
                    >
                      <span className="text-center font-semibold whitespace-nowrap tabular-nums">
                        {continuesBefore ? '↪' : fmtTime(appointmentInterval(consulta).inicio)}
                      </span>
                      <span className="min-w-0 truncate">{consulta.paciente.nome}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {segments.length > 3 && (
                <button
                  type="button"
                  onClick={() => onWeek(day)}
                  className="mt-1 cursor-pointer px-1.5 py-1 text-[11px] font-semibold text-brand-700 hover:underline"
                >
                  +{segments.length - 3} {segments.length - 3 === 1 ? 'sessão' : 'sessões'} · Ver
                  semana
                </button>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
