import type { Consulta } from '../types'

// Mesmas regras do back (ConsultaService). Se o back mudar, mude aqui.
export const DURACAO_PADRAO_MIN = 60
export const EXTENSAO_MIN = 10
export const ALERTA_MIN = 10
const MIN = 60_000

const pad = (n: number) => String(n).padStart(2, '0')
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Date → "AAAA-MM-DD" no fuso local (valor dos campos de data). */
export const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromYmd = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (ymd: string, days: number) => {
  const d = fromYmd(ymd)
  d.setDate(d.getDate() + days)
  return toYmd(d)
}
export const todayYmd = () => toYmd(new Date())

/** Início e fim do dia local como ISO (o back filtra com data_inicio/data_fim). */
export const startOfDayIso = (ymd: string) => fromYmd(ymd).toISOString()
export const endOfDayIso = (ymd: string) => {
  const d = fromYmd(ymd)
  d.setHours(23, 59, 59, 999)
  return d.toISOString()
}

/** Data + hora do formulário → ISO enviado ao back (campo `inicio`). */
export function combineToIso(ymd: string, hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const d = fromYmd(ymd)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

export const fmtTime = (iso: string | number) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const fmtRange = (c: Pick<Consulta, 'inicio' | 'fim'>) => `${fmtTime(c.inicio)}–${fmtTime(c.fim)}`
export const fmtDateBr = (iso: string | number | Date) => new Date(iso).toLocaleDateString('pt-BR')
export const fmtYmdBr = (ymd: string) => fmtDateBr(fromYmd(ymd))
export const fmtDayHeader = (ymd: string) =>
  cap(fromYmd(ymd).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))
export const fmtWeekdayDate = (iso: string) =>
  `${cap(new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long' }))}, ${fmtDateBr(iso)}`

export const dayKey = (iso: string) => toYmd(new Date(iso))
export const addMinutesIso = (iso: string, minutes: number) => new Date(new Date(iso).getTime() + minutes * MIN).toISOString()

export const durationMin = (c: Consulta) => Math.round(c.duracao_ativa_ms / MIN)
export function appointmentInterval(c: Consulta): { inicio: string; fim: string } {
  return {
    inicio: c.status_sessao === 'FINALIZADA' ? c.iniciada_em ?? c.inicio_agendado : c.inicio_agendado,
    fim: c.status_sessao === 'FINALIZADA' ? c.finalizada_em ?? c.fim_agendado : c.fim_agendado
  }
}
export function fmtActualDuration(c: Consulta): string {
  if (!c.iniciada_em || !c.finalizada_em) return 'Duração não registrada'
  const seconds = Math.max(0, Math.round((Date.parse(c.finalizada_em) - Date.parse(c.iniciada_em) - c.pausa_acumulada_ms) / 1000))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  return seconds % 60 === 0 ? fmtDuration(minutes) : `${fmtDuration(minutes)} ${seconds % 60} s`
}
export function fmtDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (hours === 0) return `${remainder} min`
  return remainder === 0 ? `${hours} h` : `${hours} h ${remainder} min`
}
export function parseDuration(hours: string, minutes: string): number | null {
  if (!/^\d+$/.test(hours) || !/^\d+$/.test(minutes)) return null
  const total = Number(hours) * 60 + Number(minutes)
  return Number(hours) <= 10 && Number(minutes) <= 59 && total >= 1 ? total : null
}
export function limitDurationInput(value: string, max: number): string {
  if (value === '') return ''
  const number = Number(value)
  return Number.isFinite(number) ? String(Math.min(max, Math.max(0, Math.trunc(number)))) : ''
}
export const isExtended = (c: Consulta) => c.extensao_minutos > 0
export const remainingMs = (c: Consulta, now: number) => {
  if (!c.iniciada_em) return c.duracao_ativa_ms
  const reference = c.finalizada_em ?? c.pausada_em
  return Math.max(0, c.duracao_ativa_ms - ((reference ? new Date(reference).getTime() : now) - new Date(c.iniciada_em).getTime() - c.pausa_acumulada_ms))
}
export const isOngoing = (c: Consulta) => c.status_sessao === 'EM_ANDAMENTO' || c.status_sessao === 'PAUSADA'
export const expectedEnd = (c: Consulta, now: number): number => isOngoing(c) ? now + remainingMs(c, now) : new Date(c.fim).getTime()
/** Mesma regra do campo `alertar` do back: faltam 10 minutos ou menos. */
export const isAlert = (c: Consulta, now: number) => c.status_sessao === 'EM_ANDAMENTO' && remainingMs(c, now) <= ALERTA_MIN * MIN

/** Projeta ao vivo a pausa/atraso da sessão aberta sobre os itens visíveis. */
export function projectAgenda(items: Consulta[], sessions: Consulta[], now: number): Consulta[] {
  let available = sessions.length ? expectedEnd(sessions[0], now) : -Infinity
  return [...items].sort((a, b) => a.inicio_agendado.localeCompare(b.inicio_agendado)).map((c) => {
    const active = sessions.find((s) => s.id === c.id)
    if (active) return { ...active, fim: new Date(expectedEnd(active, now)).toISOString() }
    if (c.status_sessao !== 'AGENDADA') return c
    const start = Math.max(new Date(c.inicio).getTime(), available)
    available = start + c.duracao_ativa_ms
    return { ...c, inicio: new Date(start).toISOString(), fim: new Date(available).toISOString() }
  })
}

export function fmtCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const seconds = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`
  return total >= 3600 ? `${pad(Math.floor(total / 3600))}:${seconds}` : seconds
}

/** "29 a 30 de outubro de 2026" · "29 de outubro de 2026" · "29 de outubro a 2 de novembro de 2026". */
export function fmtPeriod(from: string, to: string) {
  const a = fromYmd(from)
  const b = fromYmd(to)
  const month = (d: Date) => d.toLocaleDateString('pt-BR', { month: 'long' })
  if (from === to) return `${a.getDate()} de ${month(a)} de ${a.getFullYear()}`
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()} a ${b.getDate()} de ${month(b)} de ${b.getFullYear()}`
  return `${a.getDate()} de ${month(a)} a ${b.getDate()} de ${month(b)} de ${b.getFullYear()}`
}

export const firstNames = (name: string, count = 2) => name.trim().split(/\s+/).slice(0, count).join(' ')

export function groupByDay(items: Consulta[], referencia: 'PREVISTA' | 'AGENDADA' | 'ATENDIMENTO' = 'PREVISTA') {
  const groups: { key: string; items: Consulta[] }[] = []
  for (const item of items) {
    const key = dayKey(referencia === 'AGENDADA' ? item.inicio_agendado : referencia === 'ATENDIMENTO' ? appointmentInterval(item).inicio : item.inicio)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(item)
    else groups.push({ key, items: [item] })
  }
  return groups
}
