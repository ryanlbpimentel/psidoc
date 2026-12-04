import { api } from '@/core/http/api'
import type { Consulta, ReminderChannel, Sessao } from '../types'
import type { FinalizarSessaoInput } from '@/features/financeiro/types'

interface RawConsulta {
  id_consulta: number | string
  id_paciente: number | string
  inicio: string
  fim: string
  local: string
  valor_cobrado?: number
  id_pacote_paciente?: number | string | null
  paciente?: { nome: string }
  minutos_restantes?: number
  alertar?: boolean
  inicio_previsto?: string
  fim_previsto?: string
  status_sessao?: Consulta['status_sessao']
  status_lembrete?: Consulta['status_lembrete']
  lembrete_tentado_em?: string | null
  lembrete_enviado_em?: string | null
  iniciada_em?: string | null
  pausada_em?: string | null
  finalizada_em?: string | null
  pausa_acumulada_ms?: number
  extensao_minutos?: number
  duracao_ativa_ms?: number
}

const map = (r: RawConsulta): Consulta => ({
  id: String(r.id_consulta),
  id_paciente: String(r.id_paciente),
  inicio: r.inicio_previsto ?? r.iniciada_em ?? r.inicio,
  fim: r.fim_previsto ?? r.fim,
  inicio_agendado: r.inicio,
  fim_agendado: r.fim,
  status_sessao: r.status_sessao ?? 'AGENDADA',
  status_lembrete: r.status_lembrete ?? 'PENDENTE',
  lembrete_tentado_em: r.lembrete_tentado_em ?? null,
  lembrete_enviado_em: r.lembrete_enviado_em ?? null,
  iniciada_em: r.iniciada_em ?? null,
  pausada_em: r.pausada_em ?? null,
  finalizada_em: r.finalizada_em ?? null,
  pausa_acumulada_ms: r.pausa_acumulada_ms ?? 0,
  extensao_minutos: r.extensao_minutos ?? 0,
  duracao_ativa_ms: r.duracao_ativa_ms ?? new Date(r.fim).getTime() - new Date(r.inicio).getTime() + (r.extensao_minutos ?? 0) * 60_000,
  local: r.local,
  valor_cobrado: r.valor_cobrado ?? 200,
  id_pacote_paciente: r.id_pacote_paciente == null ? null : String(r.id_pacote_paciente),
  paciente: { nome: r.paciente?.nome ?? '—' }
})

// O back usa ids numéricos; o mock usa ids em texto.
const apiId = (id: string) => (/^\d+$/.test(id) ? Number(id) : id)

export const consultaService = {
  /** GET /consulta?data_inicio&data_fim — sem período o back devolve TODAS, por isso sempre enviamos um. */
  async list(period: { from: string; to: string; referencia?: 'PREVISTA' | 'AGENDADA' | 'ATENDIMENTO' }, signal?: AbortSignal): Promise<Consulta[]> {
    const { data } = await api.get<RawConsulta[]>('/consulta', { params: { data_inicio: period.from, data_fim: period.to, referencia: period.referencia }, signal })
    return data.map(map)
  },

  /** POST /consulta/agendar — duração informada na Agenda; 409 se houver conflito de horário. */
  async schedule(input: { pacienteId: string; inicio: string; local: string; duracaoMinutos: number; pacoteId?: string; valor: number }): Promise<Consulta> {
    const { data } = await api.post<RawConsulta>('/consulta/agendar', {
      id_paciente: apiId(input.pacienteId),
      id_pacote_paciente: input.pacoteId ? apiId(input.pacoteId) : undefined,
      valor_cobrado: input.valor,
      duracao_minutos: input.duracaoMinutos,
      inicio: input.inicio,
      local: input.local
    }, { timeout: 30_000 })
    return map(data)
  },

  /** GET /consulta/em-andamento */
  async ongoing(): Promise<Sessao[]> {
    const { data } = await api.get<RawConsulta[]>('/consulta/em-andamento')
    return data.map((r) => ({ ...map(r), minutos_restantes: r.minutos_restantes ?? 0, alertar: !!r.alertar }))
  },

  async start(id: string): Promise<Consulta> {
    const { data } = await api.patch<RawConsulta>(`/consulta/${id}/iniciar`)
    return map(data)
  },

  async pause(id: string): Promise<Consulta> {
    const { data } = await api.patch<RawConsulta>(`/consulta/${id}/pausar`)
    return map(data)
  },

  async resume(id: string): Promise<Consulta> {
    const { data } = await api.patch<RawConsulta>(`/consulta/${id}/retomar`)
    return map(data)
  },

  /** PATCH /consulta/:id/estender — +10 min, uma única vez por consulta. */
  async extend(id: string): Promise<Consulta> {
    const { data } = await api.patch<RawConsulta>(`/consulta/${id}/estender`)
    return map(data)
  },

  async reschedule(id: string, input: { inicio: string; local: string; duracao_minutos: number; valor_cobrado?: number }): Promise<Consulta> {
    const { data } = await api.patch<RawConsulta>(`/consulta/${id}/remarcar`, {
      inicio: input.inicio,
      local: input.local,
      duracao_minutos: input.duracao_minutos,
      valor_cobrado: input.valor_cobrado
    }, { timeout: 30_000 })
    return map(data)
  },

  async remove(id: string): Promise<void> {
    await api.delete(`/consulta/${id}`)
  },

  async changeLocation(id: string, local: string): Promise<string> {
    const { data } = await api.patch<{ id_consulta: number | string; local: string }>(`/consulta/${id}/local`, { local })
    return data.local
  },

  /** PATCH /consulta/:id/finalizar — encerra agora uma consulta em andamento. */
  async finish(id: string, input: FinalizarSessaoInput = {}): Promise<Consulta> {
    const { data } = await api.patch<RawConsulta>(`/consulta/${id}/finalizar`, { pagamento: input.pagamento, parcelas_recebidas: input.parcelas_recebidas?.map((parcela) => ({ id_parcela: apiId(String(parcela.id_parcela)), forma_pagamento: parcela.forma_pagamento })) })
    return map(data)
  },

  /** POST /consulta/:id/lembrete — o texto é montado pelo back. */
  async sendReminder(id: string, canal: ReminderChannel): Promise<void> {
    await api.post(`/consulta/${id}/lembrete`, { canal }, { timeout: 30_000 })
  }
}
