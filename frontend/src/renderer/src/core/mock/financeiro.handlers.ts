import { readConsultas, writeConsultas, type DbConsulta } from './consulta.db'
import {
  readPacotes, readPacotesPaciente, readPagamentos, VALOR_SESSAO_PADRAO, writePacotes, writePacotesPaciente, writePagamentos,
  type DbPagamento, type StatusPagamento
} from './financeiro.db'
import { MockHttpError, requireRole, type MockRequest, type MockResult, type MockRoute } from './http'
import { readPatients } from './patients.db'

/**
 * Rotas locais do financeiro para o modo mock.
 *   GET   /financeiro/pagamentos?id_paciente=      sessões do paciente com valor e status
 *   PATCH /financeiro/pagamentos/:id_consulta      { status_pagamento: 'PAGA' | 'PENDENTE' }
 *   GET   /financeiro/faturamento?mes=AAAA-MM      { mes, total, recebimentos[] }
 *   GET   /financeiro/pacotes                      pacotes cadastrados
 *   POST  /financeiro/pacotes                      { nome, quantidade_sessoes, valor_total }
 *   GET   /financeiro/pacotes/paciente/:id         pacotes do paciente com as parcelas
 */
const owner = (req: MockRequest) => String(requireRole(req, 'PSICOLOGO').sub)
const mine = (c: DbConsulta, id: string) => c.id_psicologo === '*' || c.id_psicologo === id
const STATUS: StatusPagamento[] = ['PAGA', 'PENDENTE']

const pagamentoOf = (c: DbConsulta, all: DbPagamento[]): DbPagamento =>
  all.find((p) => p.id_consulta === c.id_consulta) ?? { id_consulta: c.id_consulta, valor: c.valor_cobrado ?? VALOR_SESSAO_PADRAO, status_pagamento: 'PENDENTE', pago_em: null }

const item = (c: DbConsulta, p: DbPagamento) => ({
  id_consulta: c.id_consulta, inicio: c.inicio, fim: c.fim, local: c.local,
  valor: p.valor, status_pagamento: p.status_pagamento, pago_em: p.pago_em,
  forma_pagamento: p.forma_pagamento ?? 'OUTRO', quantidade_parcelas: p.quantidade_parcelas ?? 1,
  coberta_por_pacote: !!c.id_pacote_paciente
})

function listPagamentos(req: MockRequest): MockResult {
  const me = owner(req)
  const idPaciente = req.query.id_paciente
  if (!idPaciente) throw new MockHttpError(400, 'Informe o paciente.')
  const all = readPagamentos()
  const items = readConsultas()
    .filter((c) => mine(c, me) && c.id_paciente === idPaciente)
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .map((c) => item(c, pagamentoOf(c, all)))
  return { status: 200, data: items }
}

function registrar(req: MockRequest, [id]: string[]): MockResult {
  const me = owner(req)
  const status = req.body?.status_pagamento as StatusPagamento
  if (!STATUS.includes(status)) throw new MockHttpError(400, 'Status inválido. Use PAGA ou PENDENTE.')
  const consulta = readConsultas().find((c) => String(c.id_consulta) === id && mine(c, me))
  if (!consulta) throw new MockHttpError(404, 'Consulta não encontrada.')
  if (consulta.id_pacote_paciente) throw new MockHttpError(409, 'Esta consulta é coberta por um pacote. Registre o recebimento nas parcelas do pacote.')

  const all = readPagamentos()
  const current = pagamentoOf(consulta, all)
  const next: DbPagamento = {
    ...current,
    valor: Number(req.body?.valor_cobrado ?? current.valor),
    status_pagamento: status,
    pago_em: status === 'PAGA' ? (current.pago_em ?? new Date().toISOString()) : null,
    forma_pagamento: req.body?.forma_pagamento ?? current.forma_pagamento ?? 'OUTRO',
    quantidade_parcelas: Number(req.body?.quantidade_parcelas ?? current.quantidade_parcelas ?? 1)
  }
  writePagamentos([...all.filter((p) => p.id_consulta !== consulta.id_consulta), next])
  writeConsultas(readConsultas().map((item) => item.id_consulta === consulta.id_consulta ? { ...item, valor_cobrado: next.valor } : item))
  return { status: 200, data: item(consulta, next) }
}

function faturamento(req: MockRequest): MockResult {
  const me = owner(req)
  const mes = req.query.mes ?? ''
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new MockHttpError(400, 'Informe o mês no formato AAAA-MM.')
  const [y, m] = mes.split('-').map(Number)
  const from = new Date(y, m - 1, 1).getTime()
  const to = new Date(y, m, 1).getTime()

  const consultas = readConsultas().filter((c) => mine(c, me))
  const pacientes = readPatients()
  const sessoes = readPagamentos()
    .filter((p) => p.status_pagamento === 'PAGA' && p.pago_em && new Date(p.pago_em).getTime() >= from && new Date(p.pago_em).getTime() < to)
    .flatMap((p) => {
      const c = consultas.find((x) => x.id_consulta === p.id_consulta)
      if (!c || c.id_pacote_paciente) return []
      return [{ id: `sessao-${c.id_consulta}`, tipo: 'SESSAO' as const, pago_em: p.pago_em as string, valor: p.valor, paciente: { nome: pacientes.find((x) => x.id === c.id_paciente)?.nome ?? '—' } }]
    })
  const parcelas = readPacotesPaciente().flatMap((a) => a.parcelas
    .filter((p) => p.status === 'PAGA' && p.pago_em && new Date(p.pago_em).getTime() >= from && new Date(p.pago_em).getTime() < to)
    .map((p) => ({ id: `parcela-${p.id_parcela ?? `${a.id_pacote_paciente}-${p.numero}`}`, tipo: 'PARCELA_PACOTE' as const, pago_em: p.pago_em as string, valor: p.valor, paciente: { nome: pacientes.find((x) => x.id === a.id_paciente)?.nome ?? '—' } })))
  const recebimentos = [...sessoes, ...parcelas].sort((a, b) => a.pago_em.localeCompare(b.pago_em))
  return { status: 200, data: { mes, total: recebimentos.reduce((s, r) => s + r.valor, 0), recebimentos } }
}

function listPacotes(req: MockRequest): MockResult {
  owner(req)
  return { status: 200, data: [...readPacotes()].sort((a, b) => a.quantidade_sessoes - b.quantidade_sessoes) }
}

function cadastrarPacote(req: MockRequest): MockResult {
  owner(req)
  const nome = typeof req.body?.nome === 'string' ? req.body.nome.trim() : ''
  const quantidade = Number(req.body?.quantidade_sessoes)
  const valor = Number(req.body?.valor_total)
  if (!nome || nome.length > 100) throw new MockHttpError(400, 'Informe um nome de até 100 caracteres para o pacote.')
  if (!Number.isInteger(quantidade) || quantidade <= 0) throw new MockHttpError(400, 'A quantidade de sessões deve ser um número inteiro maior que zero.')
  if (!Number.isFinite(valor) || valor <= 0) throw new MockHttpError(400, 'O valor do pacote deve ser maior que zero.')
  const all = readPacotes()
  const created = { id_pacote: Math.max(0, ...all.map((p) => p.id_pacote)) + 1, nome, quantidade_sessoes: quantidade, valor_total: Math.round(valor * 100) / 100 }
  writePacotes([...all, created])
  return { status: 201, data: created }
}

function atribuirPacote(req: MockRequest): MockResult {
  owner(req)
  const idPaciente = String(req.body?.id_paciente ?? '')
  const idPacote = Number(req.body?.id_pacote)
  const quantidade = Number(req.body?.quantidade_parcelas)
  const primeiroVencimento = String(req.body?.primeiro_vencimento ?? '')
  const atendimentos = req.body?.atendimentos as { inicio: string; local: string }[] | undefined
  if (!readPatients().some((p) => p.id === idPaciente)) throw new MockHttpError(404, 'Paciente não encontrado.')
  const pacote = readPacotes().find((p) => p.id_pacote === idPacote)
  if (!pacote) throw new MockHttpError(404, 'Pacote não encontrado.')
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 36) throw new MockHttpError(400, 'Informe de 1 a 36 parcelas.')
  if (!Array.isArray(atendimentos) || atendimentos.length !== pacote.quantidade_sessoes) throw new MockHttpError(400, 'Informe uma data para cada sessão do pacote.')
  const previstos = atendimentos.map((item) => ({ inicio: new Date(item.inicio), local: item.local?.trim() ?? '' }))
  if (previstos.some((item) => Number.isNaN(item.inicio.getTime()) || !item.local)) throw new MockHttpError(400, 'Informe datas e locais válidos.')
  const consultas = readConsultas()
  const periodos = previstos.map((item) => ({ inicio: item.inicio.getTime(), fim: item.inicio.getTime() + 60 * 60_000 }))
  if (periodos.some((item, index) => periodos.some((other, i) => i !== index && item.inicio < other.fim && item.fim > other.inicio)) || periodos.some((item) => consultas.some((consulta) => mine(consulta, owner(req)) && item.inicio < new Date(consulta.fim).getTime() && item.fim > new Date(consulta.inicio).getTime()))) throw new MockHttpError(409, 'Uma sessão do pacote conflita com a agenda.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(primeiroVencimento) || Number.isNaN(Date.parse(`${primeiroVencimento}T00:00:00`))) throw new MockHttpError(400, 'Informe um primeiro vencimento válido.')

  const all = readPacotesPaciente()
  const id = Math.max(0, ...all.map((item) => item.id_pacote_paciente)) + 1
  const cents = Math.round(pacote.valor_total * 100)
  const base = Math.floor(cents / quantidade)
  const rest = cents % quantidade
  const [year, month, day] = primeiroVencimento.split('-').map(Number)
  const parcelas = Array.from({ length: quantidade }, (_, index) => {
    const due = new Date(year, month - 1 + index, 1)
    due.setDate(Math.min(day, new Date(due.getFullYear(), due.getMonth() + 1, 0).getDate()))
    return { id_parcela: `${id}-${index + 1}`, numero: index + 1, vencimento: `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`, valor: (base + (index < rest ? 1 : 0)) / 100, status: 'PENDENTE' as const, pago_em: null, forma_pagamento: null }
  })
  const created = { id_pacote_paciente: id, id_paciente: idPaciente, id_pacote: idPacote, valor_total: pacote.valor_total, parcelas }
  const valorSessao = Math.round((pacote.valor_total / pacote.quantidade_sessoes) * 100) / 100
  writeConsultas([...consultas, ...previstos.map((item, index) => ({ id_consulta: Math.max(0, ...consultas.map((consulta) => consulta.id_consulta)) + index + 1, id_psicologo: owner(req), status_sessao: 'AGENDADA' as const, id_paciente: idPaciente, inicio: item.inicio.toISOString(), fim: new Date(item.inicio.getTime() + 60 * 60_000).toISOString(), local: item.local, id_pacote_paciente: String(id), valor_cobrado: valorSessao }))])
  writePacotesPaciente([...all, created])
  return { status: 201, data: { id_pacote_paciente: id, ...pacote, valor_total: created.valor_total, sessoes_utilizadas: previstos.length, parcelas } }
}

function alterarValorPacote(req: MockRequest, [id]: string[]): MockResult {
  owner(req)
  const novoValor = Number(req.body?.valor_total)
  if (!Number.isFinite(novoValor) || novoValor < 0.01 || novoValor > 99999999.99 || Math.abs(novoValor - Math.round(novoValor * 100) / 100) > 0.000001) throw new MockHttpError(400, 'Informe um valor total válido com até duas casas decimais.')
  const all = readPacotesPaciente()
  const atribuicao = all.find((item) => String(item.id_pacote_paciente) === id)
  if (!atribuicao) throw new MockHttpError(404, 'Pacote atribuído não encontrado.')
  const pacote = readPacotes().find((item) => item.id_pacote === atribuicao.id_pacote)
  if (!pacote) throw new MockHttpError(404, 'Pacote não encontrado.')
  const totalPago = atribuicao.parcelas.filter((parcela) => parcela.status === 'PAGA').reduce((total, parcela) => total + Math.round(parcela.valor * 100), 0)
  const pendentes = atribuicao.parcelas.filter((parcela) => parcela.status === 'PENDENTE')
  const novoTotal = Math.round(novoValor * 100)
  if (novoTotal < totalPago) throw new MockHttpError(400, 'O valor total não pode ser menor que o total já pago.')
  if (pendentes.length === 0 && novoTotal !== totalPago) throw new MockHttpError(409, 'Todas as parcelas estão pagas. Não há parcelas pendentes para redistribuir.')
  const restante = novoTotal - totalPago
  const base = pendentes.length ? Math.floor(restante / pendentes.length) : 0
  const extras = pendentes.length ? restante % pendentes.length : 0
  let index = 0
  const atualizada = { ...atribuicao, valor_total: novoValor, parcelas: atribuicao.parcelas.map((parcela) => {
    if (parcela.status === 'PAGA') return parcela
    const valor = (base + (index < extras ? 1 : 0)) / 100
    index += 1
    return { ...parcela, valor }
  }) }
  writePacotesPaciente(all.map((item) => item.id_pacote_paciente === atribuicao.id_pacote_paciente ? atualizada : item))
  return { status: 200, data: { id_pacote_paciente: atribuicao.id_pacote_paciente, ...pacote, valor_total: atualizada.valor_total, sessoes_utilizadas: readConsultas().filter((consulta) => consulta.id_pacote_paciente === id).length, parcelas: atualizada.parcelas } }
}

function registrarParcela(req: MockRequest, [id]: string[]): MockResult {
  owner(req)
  const status = req.body?.status_pagamento as StatusPagamento
  if (!STATUS.includes(status)) throw new MockHttpError(400, 'Status inválido.')
  const all = readPacotesPaciente()
  const atribuicao = all.find((a) => a.parcelas.some((p) => String(p.id_parcela ?? `${a.id_pacote_paciente}-${p.numero}`) === id))
  if (!atribuicao) throw new MockHttpError(404, 'Parcela não encontrada.')
  const parcela = atribuicao.parcelas.find((p) => String(p.id_parcela ?? `${atribuicao.id_pacote_paciente}-${p.numero}`) === id)!
  if (status === 'PAGA' && !req.body?.forma_pagamento && !parcela.forma_pagamento) throw new MockHttpError(400, 'Informe a forma de pagamento.')
  const atualizada = { ...parcela, status, forma_pagamento: status === 'PAGA' ? (req.body?.forma_pagamento ?? parcela.forma_pagamento) : null, pago_em: status === 'PAGA' ? (parcela.pago_em ?? new Date().toISOString()) : null }
  writePacotesPaciente(all.map((a) => a.id_pacote_paciente === atribuicao.id_pacote_paciente ? { ...a, parcelas: a.parcelas.map((p) => p === parcela ? atualizada : p) } : a))
  return { status: 200, data: { id_parcela: id, status_pagamento: status, forma_pagamento: atualizada.forma_pagamento, pago_em: atualizada.pago_em, valor: atualizada.valor } }
}

function desatribuirPacote(req: MockRequest, [id]: string[]): MockResult {
  owner(req)
  const all = readPacotesPaciente()
  const atribuicao = all.find((a) => String(a.id_pacote_paciente) === id)
  if (!atribuicao) throw new MockHttpError(404, 'Pacote atribuído não encontrado.')
  const vinculadas = readConsultas().filter((consulta) => consulta.id_pacote_paciente === id)
  if (vinculadas.some((consulta) => consulta.status_sessao === 'EM_ANDAMENTO' || consulta.status_sessao === 'PAUSADA')) throw new MockHttpError(409, 'Não é possível excluir um pacote com sessão em andamento.')
  writeConsultas(readConsultas().filter((consulta) => consulta.id_pacote_paciente !== id))
  writePagamentos(readPagamentos().filter((pagamento) => !vinculadas.some((consulta) => consulta.id_consulta === pagamento.id_consulta)))
  writePacotesPaciente(all.filter((a) => a !== atribuicao))
  return { status: 200, data: { sucesso: true, id_pacote_paciente: atribuicao.id_pacote_paciente } }
}

function excluirPacote(req: MockRequest, [id]: string[]): MockResult {
  owner(req)
  const idPacote = Number(id)
  const pacotes = readPacotes()
  if (!pacotes.some((p) => p.id_pacote === idPacote)) throw new MockHttpError(404, 'Pacote não encontrado.')
  const atribuicoes = readPacotesPaciente().filter((item) => item.id_pacote === idPacote)
  const vinculadas = readConsultas().filter((consulta) => atribuicoes.some((item) => consulta.id_pacote_paciente === String(item.id_pacote_paciente)))
  if (vinculadas.some((consulta) => consulta.status_sessao === 'EM_ANDAMENTO' || consulta.status_sessao === 'PAUSADA')) throw new MockHttpError(409, 'Não é possível excluir um pacote com sessão em andamento.')
  writeConsultas(readConsultas().filter((consulta) => !vinculadas.includes(consulta)))
  writePagamentos(readPagamentos().filter((pagamento) => !vinculadas.some((consulta) => consulta.id_consulta === pagamento.id_consulta)))
  writePacotesPaciente(readPacotesPaciente().filter((item) => item.id_pacote !== idPacote))
  writePacotes(pacotes.filter((p) => p.id_pacote !== idPacote))
  return { status: 200, data: { sucesso: true, id_pacote: idPacote } }
}

function pacotesDoPaciente(req: MockRequest, [idPaciente]: string[]): MockResult {
  owner(req)
  if (!readPatients().some((p) => p.id === idPaciente)) throw new MockHttpError(404, 'Paciente não encontrado.')
  const pacotes = readPacotes()
  const items = readPacotesPaciente()
    .filter((a) => a.id_paciente === idPaciente)
    .flatMap((a) => {
      const pacote = pacotes.find((p) => p.id_pacote === a.id_pacote)
      return pacote ? [{ id_pacote_paciente: a.id_pacote_paciente, ...pacote, valor_total: a.valor_total, sessoes_utilizadas: readConsultas().filter((consulta) => consulta.id_pacote_paciente === String(a.id_pacote_paciente)).length, parcelas: a.parcelas }] : []
    })
  return { status: 200, data: items }
}

export const financeiroRoutes: MockRoute[] = [
  { method: 'GET', pattern: /^\/financeiro\/pagamentos$/, handler: listPagamentos },
  { method: 'PATCH', pattern: /^\/financeiro\/pagamentos\/([^/]+)$/, handler: registrar },
  { method: 'PATCH', pattern: /^\/financeiro\/parcelas\/([^/]+)$/, handler: registrarParcela },
  { method: 'GET', pattern: /^\/financeiro\/faturamento$/, handler: faturamento },
  { method: 'GET', pattern: /^\/financeiro\/pacotes$/, handler: listPacotes },
  { method: 'POST', pattern: /^\/financeiro\/pacotes$/, handler: cadastrarPacote },
  { method: 'POST', pattern: /^\/financeiro\/pacotes\/atribuir$/, handler: atribuirPacote },
  { method: 'PATCH', pattern: /^\/financeiro\/pacotes\/atribuicao\/([^/]+)\/valor$/, handler: alterarValorPacote },
  { method: 'DELETE', pattern: /^\/financeiro\/pacotes\/atribuicao\/([^/]+)$/, handler: desatribuirPacote },
  { method: 'DELETE', pattern: /^\/financeiro\/pacotes\/([^/]+)$/, handler: excluirPacote },
  { method: 'GET', pattern: /^\/financeiro\/pacotes\/paciente\/([^/]+)$/, handler: pacotesDoPaciente }
]
