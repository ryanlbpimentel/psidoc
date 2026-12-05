import { readConsultas } from './consulta.db'
import { readPatients } from './patients.db'
import { requireRole, type MockRequest, type MockResult, type MockRoute } from './http'
import { dataFinanceira } from '@/features/financeiro/lib/pendencias'
import { addDays } from '@/features/agenda/lib/time'
import { weekStart } from '@/features/agenda/lib/calendar'
import type { DashboardResumo } from '@/features/dashboard/types'

function resumo(req: MockRequest): MockResult {
  const me = String(requireRole(req, 'PSICOLOGO').sub)
  const now = new Date()
  const hoje = dataFinanceira(now)
  const mes = hoje.slice(0, 7)
  const patients = readPatients().filter(
    (p) => !p.id_psicologo || p.id_psicologo === '*' || p.id_psicologo === me
  )
  const consultas = readConsultas().filter(
    (c) =>
      (c.id_psicologo === '*' || c.id_psicologo === me) &&
      patients.some((p) => p.id === c.id_paciente)
  )
  const onDay = (date: string): typeof consultas =>
    consultas.filter((c) => dataFinanceira(new Date(c.inicio)) === date)
  const finalized = consultas.filter(
    (c) =>
      c.status_sessao === 'FINALIZADA' &&
      c.finalizada_em &&
      dataFinanceira(new Date(c.finalizada_em)).slice(0, 7) === mes
  )
  const today = onDay(hoje)
  const result: DashboardResumo = {
    atualizado_em: now.toISOString(),
    hoje,
    mes,
    inicio_dia: new Date(`${hoje}T00:00:00-03:00`).toISOString(),
    fim_dia: new Date(`${hoje}T23:59:59.999-03:00`).toISOString(),
    pacientes_ativos: patients.filter((p) => p.status === 'ATIVO').length,
    sessoes_hoje: today.length,
    finalizadas_hoje: today.filter((c) => c.status_sessao === 'FINALIZADA').length,
    finalizadas_mes: finalized.length,
    minutos_realizados_mes: finalized.reduce(
      (sum, c) =>
        sum +
        (c.iniciada_em
          ? Math.max(
              0,
              Date.parse(c.finalizada_em!) - Date.parse(c.iniciada_em) - (c.pausa_acumulada_ms ?? 0)
            ) / 60000
          : 0),
      0
    ),
    lembretes_com_problema: today.filter(
      (c) =>
        c.status_sessao === 'AGENDADA' &&
        (c.status_lembrete === 'FALHOU' ||
          (c.status_lembrete === 'ENVIANDO' &&
            c.lembrete_tentado_em &&
            Date.parse(c.lembrete_tentado_em) <= now.getTime() - 120000))
    ).length,
    semana: Array.from({ length: 7 }, (_, index) => {
      const data = addDays(weekStart(hoje), index)
      const sessions = onDay(data)
      return {
        data,
        total: sessions.length,
        finalizadas: sessions.filter((c) => c.status_sessao === 'FINALIZADA').length
      }
    })
  }
  return { status: 200, data: result }
}

export const dashboardRoutes: MockRoute[] = [
  { method: 'GET', pattern: /^\/dashboard\/resumo$/, handler: resumo }
]
