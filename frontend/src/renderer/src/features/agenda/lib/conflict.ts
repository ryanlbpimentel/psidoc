import { consultaService } from '../services/consulta.service'
import { addMinutesIso, appointmentInterval, DURACAO_PADRAO_MIN, endOfDayIso, firstNames, fmtRange, startOfDayIso, toYmd } from './time'

export interface ConflictInfo {
  title: string
  detail: string
}

/** O back só diz "já existe uma consulta neste horário"; aqui descobrimos com quem (olhando a agenda do dia). */
export async function describeConflict(inicio: string, fallback: string, durationMinutes = DURACAO_PADRAO_MIN): Promise<ConflictInfo> {
  const title = 'Não foi possível agendar: conflito de horário'
  try {
    const start = new Date(inicio).getTime()
    const end = start + durationMinutes * 60_000
    const day = toYmd(new Date(inicio))
    const sameDay = await consultaService.list({ from: startOfDayIso(day), to: endOfDayIso(toYmd(new Date(end))), referencia: 'ATENDIMENTO' })
    const other = sameDay.find((c) => Date.parse(appointmentInterval(c).inicio) < end && Date.parse(appointmentInterval(c).fim) > start)
    if (!other) return { title, detail: fallback }
    const mine = fmtRange({ inicio, fim: addMinutesIso(inicio, durationMinutes) })
    const date = new Date(inicio).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    return { title, detail: `${date}, ${mine} sobrepõe ${firstNames(other.paciente.nome)}, ${fmtRange(appointmentInterval(other))}${other.status_sessao === 'FINALIZADA' ? ' (horário realizado)' : ''}. Ajuste a data, a hora de início ou a duração e tente novamente.` }
  } catch {
    return { title, detail: fallback }
  }
}
