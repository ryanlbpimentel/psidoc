// Constantes do back (ConsultaService): se mudarem lá, mudam aqui e em features/agenda/lib/time.ts.
export const DURACAO_SESSAO_MS = 60 * 60_000
export const EXTENSAO_SESSAO_MS = 10 * 60_000
export const ANTECEDENCIA_ALERTA_MS = 10 * 60_000

export interface DbConsulta {
  id_consulta: number
  id_psicologo: string // '*' = consulta de demonstração, visível para qualquer psicólogo
  id_paciente: string
  inicio: string
  fim: string
  local: string
  id_pacote_paciente?: string | null
  valor_cobrado?: number
  status_sessao?: 'AGENDADA' | 'EM_ANDAMENTO' | 'PAUSADA' | 'FINALIZADA'
  iniciada_em?: string | null
  pausada_em?: string | null
  finalizada_em?: string | null
  pausa_acumulada_ms?: number
  extensao_minutos?: number
  status_lembrete?: 'PENDENTE' | 'ENVIANDO' | 'ENVIADO' | 'FALHOU'
  lembrete_tentado_em?: string | null
  lembrete_enviado_em?: string | null
}

export type StoredConsulta = DbConsulta & Required<Pick<DbConsulta, 'status_sessao' | 'iniciada_em' | 'pausada_em' | 'finalizada_em' | 'pausa_acumulada_ms' | 'extensao_minutos'>>

export function sessionState(c: DbConsulta): StoredConsulta {
  const historical = !c.status_sessao && new Date(c.fim).getTime() < Date.now()
  return {
    ...c,
    status_sessao: c.status_sessao ?? (historical ? 'FINALIZADA' as const : 'AGENDADA' as const),
    iniciada_em: c.iniciada_em ?? (historical ? c.inicio : null),
    pausada_em: c.pausada_em ?? null,
    finalizada_em: c.finalizada_em ?? (historical ? c.fim : null),
    pausa_acumulada_ms: c.pausa_acumulada_ms ?? 0,
    extensao_minutos: c.extensao_minutos ?? 0,
    status_lembrete: c.status_lembrete ?? 'PENDENTE',
    lembrete_tentado_em: c.lembrete_tentado_em ?? null,
    lembrete_enviado_em: c.lembrete_enviado_em ?? null,
  }
}

const KEY = 'psidoc:mock:consultas'

// ═════════════════════════════════════════════════════════════════════════════
// DADOS DE DEMONSTRAÇÃO (sempre relativos a "hoje")
//   Hoje:    09:00 Bruno · 14:00 Ana · 16:00 Clarice
//   Amanhã:  09:00 Daniel · 11:00 Gabriela · 15:00 Eduardo (sem telefone)
//
// Para ver a SESSÃO em andamento: clique em Iniciar na agenda.
// O horário agendado não inicia nem encerra a contagem automaticamente.
// Lembrete com falha: paciente cujo telefone termina em 1111 (Gabriela).
// Para voltar a estes dados: localStorage.clear() no Console e recarregar (Ctrl+R).
// ═════════════════════════════════════════════════════════════════════════════
const at = (daysFromNow: number, hhmm: string) => {
  const d = new Date()
  d.setDate(d.getDate() + daysFromNow)
  const [h, m] = hhmm.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d.toISOString()
}

const demo = (id: number, id_paciente: string, day: number, hhmm: string, local: string): DbConsulta => {
  const inicio = at(day, hhmm)
  return { id_consulta: id, id_psicologo: '*', id_paciente, inicio, fim: new Date(new Date(inicio).getTime() + DURACAO_SESSAO_MS).toISOString(), local }
}

const SEED: DbConsulta[] = [
  demo(1, 'p-bruno', 0, '09:00', 'Consultório Centro'),
  demo(2, 'p-ana', 0, '14:00', 'Consultório Centro'),
  demo(3, 'p-clarice', 0, '16:00', 'Sala Ipanema'),
  demo(4, 'p-daniel', 1, '09:00', 'Consultório Centro'),
  demo(5, 'p-gabriela', 1, '11:00', 'Consultório Centro'),
  demo(6, 'p-eduardo', 1, '15:00', 'Online')
]

export function writeConsultas(list: DbConsulta[]) {
  localStorage.setItem(KEY, JSON.stringify(list.map(sessionState)))
}

export function readConsultas(): DbConsulta[] {
  const raw = localStorage.getItem(KEY)
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DbConsulta[]
      const normalized = parsed.map(sessionState)
      if (parsed.some((c) => !c.status_sessao)) writeConsultas(normalized)
      return normalized
    } catch {
      /* corrompido: recria abaixo */
    }
  }
  writeConsultas(SEED)
  return SEED.map(sessionState)
}
