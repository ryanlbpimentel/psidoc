export interface Consulta {
  id: string
  id_paciente: string
  inicio: string // ISO
  fim: string // ISO
  local: string
  valor_cobrado?: number
  id_pacote_paciente?: string | null
  paciente: { nome: string }
  inicio_agendado: string
  fim_agendado: string
  status_sessao: 'AGENDADA' | 'EM_ANDAMENTO' | 'PAUSADA' | 'FINALIZADA'
  status_lembrete: 'PENDENTE' | 'ENVIANDO' | 'ENVIADO' | 'FALHOU'
  lembrete_tentado_em: string | null
  lembrete_enviado_em: string | null
  iniciada_em: string | null
  pausada_em: string | null
  finalizada_em: string | null
  pausa_acumulada_ms: number
  extensao_minutos: number
  duracao_ativa_ms: number
}

/** Consulta em andamento (GET /consulta/em-andamento). */
export interface Sessao extends Consulta {
  minutos_restantes: number
  alertar: boolean
}

export type ReminderChannel = 'WHATSAPP' | 'SMS'
export const CHANNEL_LABEL: Record<ReminderChannel, string> = { WHATSAPP: 'WhatsApp', SMS: 'SMS' }
