import { ANTECEDENCIA_ALERTA_MS, DURACAO_SESSAO_MS, EXTENSAO_SESSAO_MS, readConsultas, sessionState, writeConsultas, type DbConsulta, type StoredConsulta } from './consulta.db'
import { MockHttpError, requireRole, type MockRequest, type MockResult, type MockRoute } from './http'
import { readPatients } from './patients.db'
import { readPacotes, readPacotesPaciente } from './financeiro.db'
import { pagamentoOf, prepararBaixa, prepararPagamento, salvarPagamento } from './pagamento'
import type { DbPagamento } from './financeiro.db'
import type { FinalizarSessaoInput } from '@/features/financeiro/types'

/**
 * Espelha backend/src/modules/consulta (ConsultaController/ConsultaService):
 * mesmas rotas, mesmos corpos, mesmos códigos e mensagens de erro.
 */
const owner = (req: MockRequest) => String(requireRole(req, 'PSICOLOGO').sub)
const mine = (c: DbConsulta, id: string) => c.id_psicologo === '*' || c.id_psicologo === id
const ms = (iso: string) => new Date(iso).getTime()

const patientOf = (c: DbConsulta) => readPatients().find((p) => p.id === c.id_paciente)
const withPatient = <T extends DbConsulta>(c: T): T & { paciente: { nome: string } } => ({ ...c, paciente: { nome: patientOf(c)?.nome ?? '—' } })
const plain = (c: DbConsulta): StoredConsulta & { paciente: { nome: string } } => ({ ...sessionState(c), paciente: { nome: patientOf(c)?.nome ?? '—' } })

function automaticReminder(c: DbConsulta): boolean {
  const remaining = ms(c.inicio) - Date.now()
  if (sessionState(c).status_sessao !== 'AGENDADA' || (c.status_lembrete ?? 'PENDENTE') !== 'PENDENTE' || c.lembrete_tentado_em || remaining <= 0 || remaining > 60 * 60_000) return false
  c.lembrete_tentado_em = new Date().toISOString()
  const phone = patientOf(c)?.telefone
  const sent = Boolean(phone && !phone.endsWith('1111'))
  c.status_lembrete = sent ? 'ENVIADO' : 'FALHOU'
  if (sent) c.lembrete_enviado_em = new Date().toISOString()
  return true
}

interface ProjectedConsulta extends StoredConsulta {
  paciente: { nome: string }
  inicio_previsto: string
  fim_previsto: string
  duracao_ativa_ms: number
  restante_ms: number
  minutos_restantes: number
  alertar: boolean
}

function project(consultas: DbConsulta[]): ProjectedConsulta[] {
  const now = Date.now()
  const normalized = consultas.map(sessionState)
  const duration = (c: StoredConsulta): number => ms(c.fim) - ms(c.inicio) + c.extensao_minutos * 60_000
  const remaining = (c: StoredConsulta): number => !c.iniciada_em ? duration(c) : Math.max(0, duration(c) - ((c.finalizada_em ? ms(c.finalizada_em) : c.pausada_em ? ms(c.pausada_em) : now) - ms(c.iniciada_em) - c.pausa_acumulada_ms))
  const active = normalized.find((c) => c.status_sessao === 'EM_ANDAMENTO' || c.status_sessao === 'PAUSADA')
  let available = active ? now + remaining(active) : -Infinity
  return normalized.sort((a, b) => ms(a.inicio) - ms(b.inicio) || a.id_consulta - b.id_consulta).map((c) => {
    let start = c.iniciada_em ? ms(c.iniciada_em) : ms(c.inicio)
    let end: number
    if (c.status_sessao === 'FINALIZADA') {
      end = ms(c.finalizada_em ?? c.fim)
      available = Math.max(available, end)
    } else if (c.status_sessao === 'AGENDADA') {
      start = Math.max(start, available)
      end = start + duration(c)
      available = end
    } else end = now + remaining(c)
    return { ...withPatient(c), inicio_previsto: new Date(start).toISOString(), fim_previsto: new Date(end).toISOString(), duracao_ativa_ms: duration(c), restante_ms: remaining(c), minutos_restantes: Math.ceil(remaining(c) / 60_000), alertar: c.status_sessao === 'EM_ANDAMENTO' && remaining(c) <= ANTECEDENCIA_ALERTA_MS }
  })
}

function findMine(req: MockRequest, rawId: string) {
  const me = owner(req)
  const found = readConsultas().find((c) => String(c.id_consulta) === rawId && mine(c, me))
  if (!found) throw new MockHttpError(404, 'Consulta não encontrada.')
  return found
}

function durationMs(value: unknown, fallback: number): number {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 659) {
    throw new MockHttpError(400, 'Informe uma duração inteira entre um minuto e 10 horas e 59 minutos.')
  }
  return value * 60_000
}

function overlaps(c: DbConsulta, start: number, end: number): boolean {
  const inicio = c.status_sessao === 'FINALIZADA' ? c.iniciada_em ?? c.inicio : c.inicio
  const fim = c.status_sessao === 'FINALIZADA' ? c.finalizada_em ?? c.fim : c.fim
  return ms(inicio) < end && ms(fim) > start
}

function schedule(req: MockRequest): MockResult {
  const me = owner(req)
  const { id_paciente, inicio, local, id_pacote_paciente, valor_cobrado } = req.body ?? {}
  if (id_paciente === undefined || id_paciente === null || id_paciente === '') throw new MockHttpError(400, 'O paciente da consulta é obrigatório')
  if (!inicio || Number.isNaN(Date.parse(inicio)) || !/T\d{2}:\d{2}/.test(String(inicio))) throw new MockHttpError(400, 'O horário de início é obrigatório')
  if (!local || !String(local).trim()) throw new MockHttpError(400, 'O local da consulta é obrigatório')
  if (String(local).length > 255) throw new MockHttpError(400, 'O local deve ter no máximo 255 caracteres')
  if (!readPatients().some((p) => p.id === String(id_paciente))) throw new MockHttpError(404, 'Paciente não encontrado.')

  const start = ms(inicio)
  const end = start + durationMs(req.body?.duracao_minutos, DURACAO_SESSAO_MS)
  const all = readConsultas()
  if (id_pacote_paciente) {
    const atribuicao = readPacotesPaciente().find((item) => String(item.id_pacote_paciente) === String(id_pacote_paciente) && item.id_paciente === String(id_paciente))
    const pacote = readPacotes().find((item) => item.id_pacote === atribuicao?.id_pacote)
    if (!atribuicao || !pacote) throw new MockHttpError(404, 'Pacote atribuído ao paciente não encontrado.')
    if (all.filter((item) => item.id_pacote_paciente === String(id_pacote_paciente)).length >= pacote.quantidade_sessoes) throw new MockHttpError(409, 'Todas as sessões deste pacote já foram agendadas.')
  }
  if (all.some((c) => mine(c, me) && overlaps(c, start, end)))
    throw new MockHttpError(409, 'Já existe uma consulta agendada neste horário.')

  const created: DbConsulta = {
    status_sessao: 'AGENDADA',
    id_consulta: Math.max(0, ...all.map((c) => c.id_consulta)) + 1,
    id_psicologo: me, id_paciente: String(id_paciente), inicio: new Date(start).toISOString(),
    fim: new Date(end).toISOString(), local: String(local).trim(), id_pacote_paciente: id_pacote_paciente ? String(id_pacote_paciente) : null,
    valor_cobrado: Number(valor_cobrado ?? 200)
  }
  automaticReminder(created)
  writeConsultas([...all, created])
  return { status: 201, data: plain(created) }
}

function list(req: MockRequest): MockResult {
  const me = owner(req)
  const referencia = req.query.referencia ?? 'PREVISTA'
  const from = req.query.data_inicio ? ms(req.query.data_inicio) : -Infinity
  const to = req.query.data_fim ? ms(req.query.data_fim) : Infinity
  if (!['PREVISTA', 'AGENDADA', 'ATENDIMENTO'].includes(referencia) || Number.isNaN(from) || Number.isNaN(to) || from > to) throw new MockHttpError(400, 'Período ou referência inválidos.')
  const all = readConsultas()
  let changed = false
  for (const c of all) if (mine(c, me) && automaticReminder(c)) changed = true
  if (changed) writeConsultas(all)
  const items = project(all.filter((c) => mine(c, me)))
    .filter((c) => referencia === 'AGENDADA' ? ms(c.inicio) <= to && ms(c.fim) > from : referencia === 'ATENDIMENTO' ? overlaps(c, from, to + 1) : ms(c.inicio_previsto) >= from && ms(c.inicio_previsto) <= to)
  return { status: 200, data: items }
}

function ongoing(req: MockRequest): MockResult {
  const me = owner(req)
  const items = project(readConsultas().filter((c) => mine(c, me) && (c.status_sessao === 'EM_ANDAMENTO' || c.status_sessao === 'PAUSADA')))
  return { status: 200, data: items }
}

function extend(req: MockRequest, [id]: string[]): MockResult {
  return transition(req, id, 'estender')
}

function transition(req: MockRequest, id: string, action: 'iniciar' | 'pausar' | 'retomar' | 'estender' | 'finalizar'): MockResult {
  const me = owner(req)
  const all = readConsultas()
  const c = all.find((item) => String(item.id_consulta) === id && mine(item, me))
  if (!c) throw new MockHttpError(404, 'Consulta não encontrada.')
  const active = c.status_sessao === 'EM_ANDAMENTO' || c.status_sessao === 'PAUSADA'
  if (action === 'iniciar') {
    if (c.status_sessao !== 'AGENDADA') throw new MockHttpError(400, 'Esta sessão já foi iniciada.')
    if (all.some((item) => mine(item, me) && (item.status_sessao === 'EM_ANDAMENTO' || item.status_sessao === 'PAUSADA'))) throw new MockHttpError(409, 'Finalize a sessão atual antes de iniciar outro atendimento.')
  } else if (!active) throw new MockHttpError(400, 'A sessão não está aberta.')
  if (action === 'pausar' && c.status_sessao !== 'EM_ANDAMENTO') throw new MockHttpError(400, 'A sessão já está pausada.')
  if (action === 'retomar' && c.status_sessao !== 'PAUSADA') throw new MockHttpError(400, 'A sessão não está pausada.')
  if (action === 'estender' && c.extensao_minutos) throw new MockHttpError(400, 'A sessão já foi estendida.')
  let pagamento: DbPagamento | undefined
  if (action === 'finalizar') {
    const input = (req.body ?? {}) as FinalizarSessaoInput
    if (input.pagamento && input.parcelas_recebidas?.length) throw new MockHttpError(400, 'Escolha configurar o pagamento ou confirmar parcelas existentes.')
    if (input.pagamento) pagamento = prepararPagamento(c, input.pagamento)
    if (input.parcelas_recebidas !== undefined) {
      if (!Array.isArray(input.parcelas_recebidas) || input.parcelas_recebidas.length > 37 || new Set(input.parcelas_recebidas.map((item) => item?.id_parcela)).size !== input.parcelas_recebidas.length) throw new MockHttpError(400, 'Informe parcelas válidas, sem repetições.')
      if (c.id_pacote_paciente && input.parcelas_recebidas.length) throw new MockHttpError(404, 'Parcela da sessão não encontrada.')
      pagamento = pagamentoOf(c)
      for (const item of input.parcelas_recebidas) pagamento = prepararBaixa(pagamento, String(item?.id_parcela), 'PAGA', item?.forma_pagamento)
    }
  }
  const now = new Date().toISOString()
  if ((action === 'retomar' || action === 'finalizar') && c.pausada_em) {
    c.pausa_acumulada_ms = (c.pausa_acumulada_ms ?? 0) + Math.max(0, ms(now) - ms(c.pausada_em))
    c.pausada_em = null
  }
  if (action === 'iniciar') { c.status_sessao = 'EM_ANDAMENTO'; c.iniciada_em = now }
  if (action === 'pausar') { c.status_sessao = 'PAUSADA'; c.pausada_em = now }
  if (action === 'retomar') c.status_sessao = 'EM_ANDAMENTO'
  if (action === 'estender') c.extensao_minutos = EXTENSAO_SESSAO_MS / 60_000
  if (action === 'finalizar') { c.status_sessao = 'FINALIZADA'; c.finalizada_em = now }
  if (pagamento) { salvarPagamento(pagamento); c.valor_cobrado = pagamento.valor }
  writeConsultas(all)
  return { status: 200, data: project([c])[0] }
}

function editable(target: DbConsulta) {
  if (target.status_sessao !== 'AGENDADA') throw new MockHttpError(400, 'Somente consultas ainda não iniciadas podem ser alteradas ou excluídas.')
}

function remove(req: MockRequest, [id]: string[]): MockResult {
  const target = findMine(req, id)
  editable(target)
  writeConsultas(readConsultas().filter((item) => item.id_consulta !== target.id_consulta))
  return { status: 200, data: { sucesso: true, id_consulta: target.id_consulta } }
}

function reschedule(req: MockRequest, [id]: string[]): MockResult {
  const target = findMine(req, id)
  editable(target)
  const inicio = new Date(req.body?.inicio)
  if (Number.isNaN(inicio.getTime())) throw new MockHttpError(400, 'Informe uma data válida.')
  const fim = new Date(inicio.getTime() + durationMs(req.body?.duracao_minutos, ms(target.fim) - ms(target.inicio)))
  const local: unknown = req.body?.local
  if (local !== undefined && (typeof local !== 'string' || !local.trim() || local.trim().length > 255)) throw new MockHttpError(400, 'Informe um local de até 255 caracteres.')
  if (req.body?.valor_cobrado !== undefined && req.body.valor_cobrado !== (target.valor_cobrado ?? 200) && pagamentoOf(target).parcelas?.length) throw new MockHttpError(409, 'Esta sessão já tem uma cobrança configurada. Altere o valor no Financeiro.')
  const all = readConsultas()
  if (all.some((item) => item.id_consulta !== target.id_consulta && mine(item, owner(req)) && overlaps(item, inicio.getTime(), fim.getTime()))) throw new MockHttpError(409, 'Já existe uma consulta agendada neste horário.')
  const updated = {
    ...target,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
    local: typeof local === 'string' ? local.trim() : target.local,
    valor_cobrado: Number(req.body?.valor_cobrado ?? target.valor_cobrado ?? 200)
  }
  automaticReminder(updated)
  writeConsultas(all.map((item) => item.id_consulta === target.id_consulta ? updated : item))
  return { status: 200, data: withPatient(updated) }
}

function reminder(req: MockRequest, [id]: string[]): MockResult {
  const target = findMine(req, id)
  if (sessionState(target).status_sessao !== 'AGENDADA') throw new MockHttpError(400, 'Somente sessões agendadas podem receber lembretes.')
  const canal = req.body?.canal
  if (canal !== 'WHATSAPP' && canal !== 'SMS') throw new MockHttpError(400, 'Canal inválido. Use WHATSAPP ou SMS.')
  if (target.status_lembrete === 'ENVIANDO' && target.lembrete_tentado_em && Date.now() - ms(target.lembrete_tentado_em) < 120_000) throw new MockHttpError(409, 'Já existe um envio de lembrete em andamento. Aguarde antes de reenviar.')
  const phone = patientOf(target)?.telefone
  const sent = Boolean(phone && !phone.endsWith('1111'))
  target.status_lembrete = sent ? 'ENVIADO' : 'FALHOU'
  target.lembrete_tentado_em = new Date().toISOString()
  if (sent) target.lembrete_enviado_em = new Date().toISOString()
  writeConsultas(readConsultas().map((c) => c.id_consulta === target.id_consulta ? target : c))
  if (!phone) throw new MockHttpError(400, 'O paciente não possui telefone cadastrado.')
  // Regra do mock para ver a tela de falha: telefone terminado em 1111 "não é entregue à operadora".
  if (phone.endsWith('1111')) throw new MockHttpError(502, 'Não foi possível enviar o lembrete.')
  return { status: 200, data: { sucesso: true, id_consulta: target.id_consulta, canal, status_lembrete: target.status_lembrete, lembrete_tentado_em: target.lembrete_tentado_em, lembrete_enviado_em: target.lembrete_enviado_em } }
}

export const consultaRoutes: MockRoute[] = [
  { method: 'POST', pattern: /^\/consulta\/agendar$/, handler: schedule },
  { method: 'GET', pattern: /^\/consulta$/, handler: list },
  { method: 'GET', pattern: /^\/consulta\/em-andamento$/, handler: ongoing },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/estender$/, handler: extend },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/iniciar$/, handler: (req, [id]) => transition(req, id, 'iniciar') },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/pausar$/, handler: (req, [id]) => transition(req, id, 'pausar') },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/retomar$/, handler: (req, [id]) => transition(req, id, 'retomar') },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/finalizar$/, handler: (req, [id]) => transition(req, id, 'finalizar') },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/remarcar$/, handler: reschedule },
  { method: 'PATCH', pattern: /^\/consulta\/([^/]+)\/local$/, handler: changeLocation },
  { method: 'DELETE', pattern: /^\/consulta\/([^/]+)$/, handler: remove },
  { method: 'POST', pattern: /^\/consulta\/([^/]+)\/lembrete$/, handler: reminder }
]

function changeLocation(req: MockRequest, [id]: string[]): MockResult {
  const target = findMine(req, id)
  if (target.status_sessao !== 'AGENDADA' && target.status_sessao !== 'FINALIZADA') throw new MockHttpError(400, 'O local só pode ser alterado antes de iniciar ou após finalizar a sessão.')
  const local = typeof req.body?.local === 'string' ? req.body.local.trim() : ''
  if (!local) throw new MockHttpError(400, 'O local da sessão é obrigatório.')
  if (local.length > 255) throw new MockHttpError(400, 'O local deve ter no máximo 255 caracteres.')
  const all = readConsultas()
  const stored = all.find((c) => c.id_consulta === target.id_consulta) as DbConsulta
  stored.local = local
  writeConsultas(all)
  return { status: 200, data: { id_consulta: stored.id_consulta, local: stored.local } }
}
