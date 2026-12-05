import type { Consulta } from '../types'
import { addDays, appointmentInterval, fromYmd, toYmd } from './time'

export type CalendarMode = 'SEMANA' | 'MES'
export interface CalendarSlot {
  date: string
  time: string
}
export const HOUR_HEIGHT = 72
export const MIN_SESSION_HEIGHT = 64
export const SESSION_STATUS_LABEL: Record<Consulta['status_sessao'], string> = {
  AGENDADA: 'Agendada',
  EM_ANDAMENTO: 'Em andamento',
  PAUSADA: 'Pausada',
  FINALIZADA: 'Finalizada'
}

export function weekStart(date: string): string {
  const day = fromYmd(date)
  return addDays(date, -((day.getDay() + 6) % 7))
}

export function calendarDays(date: string, mode: CalendarMode): string[] {
  if (mode === 'SEMANA') return Array.from({ length: 7 }, (_, i) => addDays(weekStart(date), i))
  const anchor = fromYmd(date)
  const first = toYmd(new Date(anchor.getFullYear(), anchor.getMonth(), 1))
  const last = toYmd(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0))
  const end = addDays(weekStart(last), 6)
  const days: string[] = []
  for (let day = weekStart(first); day <= end; day = addDays(day, 1)) days.push(day)
  return days
}

export function moveCalendar(date: string, mode: CalendarMode, direction: number): string {
  if (mode === 'SEMANA') return addDays(date, direction * 7)
  const anchor = fromYmd(date)
  const month = new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  month.setDate(Math.min(anchor.getDate(), last))
  return toYmd(month)
}

export interface CalendarSegment {
  consulta: Consulta
  start: number
  end: number
  column: number
  columns: number
  continuesBefore: boolean
  continuesAfter: boolean
}

export function calendarSegmentHeight(segment: Pick<CalendarSegment, 'start' | 'end'>): number {
  return Math.max(((segment.end - segment.start) / 60) * HOUR_HEIGHT - 2, MIN_SESSION_HEIGHT)
}

/** Segmentos em minutos do relógio local, com fim exclusivo e colunas para sobreposição. */
export function daySegments(items: Consulta[], date: string): CalendarSegment[] {
  const dayStart = fromYmd(date).getTime()
  const dayEnd = fromYmd(addDays(date, 1)).getTime()
  const minutes = (ms: number): number => {
    const value = new Date(ms)
    return value.getHours() * 60 + value.getMinutes() + value.getSeconds() / 60
  }
  const segments = items
    .flatMap<CalendarSegment>((consulta) => {
      const interval = appointmentInterval(consulta)
      const start = Date.parse(interval.inicio)
      const end = Date.parse(interval.fim)
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        end <= start ||
        start >= dayEnd ||
        end <= dayStart
      )
        return []
      return [
        {
          consulta,
          start: start <= dayStart ? 0 : minutes(start),
          end: end >= dayEnd ? 1440 : minutes(end),
          column: 0,
          columns: 1,
          continuesBefore: start < dayStart,
          continuesAfter: end > dayEnd
        }
      ]
    })
    .sort(
      (a, b) => a.start - b.start || b.end - a.end || a.consulta.id.localeCompare(b.consulta.id)
    )
  let group: CalendarSegment[] = []
  let columnEnds: number[] = []
  let groupEnd = -Infinity
  const finish = (): void => {
    for (const segment of group) segment.columns = columnEnds.length
  }
  for (const segment of segments) {
    const visualEnd = segment.start + ((calendarSegmentHeight(segment) + 2) / HOUR_HEIGHT) * 60
    if (segment.start >= groupEnd) {
      finish()
      group = []
      columnEnds = []
    }
    const available = columnEnds.findIndex((end) => end <= segment.start)
    segment.column = available < 0 ? columnEnds.length : available
    columnEnds[segment.column] = visualEnd
    groupEnd = group.length ? Math.max(groupEnd, visualEnd) : visualEnd
    group.push(segment)
  }
  finish()
  return segments
}
