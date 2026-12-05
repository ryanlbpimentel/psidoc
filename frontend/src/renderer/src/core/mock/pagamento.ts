import { formatBRL } from '@/shared/lib/format'
import { preverPagamento } from '@/features/financeiro/lib/pagamento'
import {
  FORMA_PAGAMENTO_LABEL,
  type FormaPagamento,
  type Parcela,
  type RegistrarPagamentoInput
} from '@/features/financeiro/types'
import type { DbConsulta } from './consulta.db'
import { readPagamentos, writePagamentos, type DbPagamento } from './financeiro.db'
import { MockHttpError } from './http'
import type { RawPagamento } from '@/features/financeiro/services/financeiro.service'

export function pagamentoOf(consulta: DbConsulta): DbPagamento {
  return (
    readPagamentos().find((pagamento) => pagamento.id_consulta === consulta.id_consulta) ?? {
      id_consulta: consulta.id_consulta,
      valor: consulta.valor_cobrado ?? 200,
      status_pagamento: 'PENDENTE',
      pago_em: null,
      parcelas: []
    }
  )
}

export function resumoPagamento(pagamento: DbPagamento): {
  total_pago: number
  saldo: number
  status_pagamento: DbPagamento['status_pagamento']
  pago_em: string | null
} {
  const parcelas = pagamento.parcelas ?? []
  const recebido = parcelas
    .filter((parcela) => parcela.status === 'PAGA')
    .reduce((sum, parcela) => sum + Math.round(parcela.valor * 100), 0)
  const total = Math.round(pagamento.valor * 100)
  const status =
    total > 0 && recebido === total ? 'PAGA' : recebido > 0 ? 'PARCIALMENTE_PAGA' : 'PENDENTE'
  const ultima = parcelas.reduce<string | null>(
    (atual, parcela) =>
      parcela.pago_em && (!atual || parcela.pago_em > atual) ? parcela.pago_em : atual,
    null
  )
  return {
    total_pago: recebido / 100,
    saldo: (total - recebido) / 100,
    status_pagamento: status as DbPagamento['status_pagamento'],
    pago_em: status === 'PAGA' ? ultima : null
  }
}

export function itemPagamento(
  consulta: DbConsulta,
  pagamento = pagamentoOf(consulta)
): RawPagamento {
  const resumo = resumoPagamento(pagamento)
  return {
    id_consulta: consulta.id_consulta,
    inicio: consulta.inicio,
    fim: consulta.fim,
    local: consulta.local,
    valor: pagamento.valor,
    status_pagamento: resumo.status_pagamento,
    pago_em: resumo.pago_em,
    forma_pagamento: pagamento.forma_pagamento ?? 'OUTRO',
    quantidade_parcelas: pagamento.quantidade_parcelas ?? 1,
    modalidade_cobranca: pagamento.modalidade_cobranca ?? 'UNICA',
    coberta_por_pacote: !!consulta.id_pacote_paciente,
    total_pago: resumo.total_pago,
    saldo: resumo.saldo,
    parcelas: (pagamento.parcelas ?? []).map((parcela) => ({
      id_parcela: parcela.id,
      numero: parcela.numero,
      vencimento: parcela.vencimento,
      valor: parcela.valor,
      status: parcela.status,
      pago_em: parcela.pago_em,
      forma_pagamento: parcela.forma_pagamento
    }))
  }
}

export function prepararPagamento(
  consulta: DbConsulta,
  input: RegistrarPagamentoInput
): DbPagamento {
  if (consulta.id_pacote_paciente)
    throw new MockHttpError(
      409,
      'Esta consulta é coberta por um pacote. Registre o recebimento nas parcelas do pacote.'
    )
  const atual = pagamentoOf(consulta)
  if (
    atual.status_pagamento === 'PAGA' ||
    atual.parcelas?.some((parcela) => parcela.status === 'PAGA')
  )
    throw new MockHttpError(
      409,
      'Já existem recebimentos nesta sessão. Use as parcelas para registrar ou reverter cada pagamento.'
    )
  if (
    !input ||
    typeof input !== 'object' ||
    !Object.hasOwn(FORMA_PAGAMENTO_LABEL, input.forma_pagamento) ||
    !['UNICA', 'PARCELADA'].includes(input.modalidade_cobranca)
  )
    throw new MockHttpError(400, 'Informe uma forma de pagamento e uma modalidade válidas.')
  if (
    typeof input.valor_cobrado !== 'number' ||
    typeof input.valor_recebido !== 'number' ||
    !Number.isFinite(input.valor_cobrado) ||
    !Number.isFinite(input.valor_recebido) ||
    input.valor_recebido < 0 ||
    input.valor_recebido > input.valor_cobrado ||
    Math.abs(input.valor_cobrado * 100 - Math.round(input.valor_cobrado * 100)) > 0.00001 ||
    Math.abs(input.valor_recebido * 100 - Math.round(input.valor_recebido * 100)) > 0.00001
  )
    throw new MockHttpError(400, 'Informe valores válidos com até duas casas decimais.')
  if (
    input.modalidade_cobranca === 'UNICA' &&
    input.valor_recebido > 0 &&
    input.valor_recebido < input.valor_cobrado
  )
    throw new MockHttpError(400, 'Para recebimento parcial, escolha cobranças separadas.')
  if (
    input.modalidade_cobranca === 'UNICA' &&
    input.quantidade_parcelas > 1 &&
    input.forma_pagamento !== 'CARTAO_CREDITO'
  )
    throw new MockHttpError(
      400,
      'Pix, dinheiro e outras formas parceladas precisam de cobranças separadas.'
    )
  if (
    input.modalidade_cobranca === 'PARCELADA' &&
    input.valor_recebido < input.valor_cobrado &&
    !input.primeiro_vencimento
  )
    throw new MockHttpError(400, 'Informe o primeiro vencimento das parcelas.')
  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
  const preview = preverPagamento({
    situacao:
      input.valor_recebido === input.valor_cobrado
        ? 'PAGO'
        : input.valor_recebido > 0
          ? 'PARCIAL'
          : 'PENDENTE',
    forma: input.forma_pagamento,
    modalidade: input.modalidade_cobranca,
    quantidade: input.quantidade_parcelas,
    valor: formatBRL(input.valor_cobrado),
    recebido: formatBRL(input.valor_recebido),
    vencimento: input.primeiro_vencimento ?? hoje
  })
  if (preview.erro) throw new MockHttpError(400, preview.erro)
  const agora = new Date().toISOString()
  // IDs novos evitam que uma aba antiga dê baixa em uma parcela reconfigurada.
  const geracao = crypto.randomUUID()
  const parcelas: Parcela[] = preview.parcelas.map((parcela, i) => ({
    id: `${consulta.id_consulta}-${geracao}-${i + 1}`,
    numero: i + 1,
    vencimento: parcela.vencimento,
    valor: parcela.valor,
    status: parcela.paga ? 'PAGA' : 'PENDENTE',
    pago_em: parcela.paga ? agora : null,
    forma_pagamento: parcela.paga ? input.forma_pagamento : null
  }))
  const pagamento: DbPagamento = {
    id_consulta: consulta.id_consulta,
    valor: input.valor_cobrado,
    forma_pagamento: input.forma_pagamento,
    modalidade_cobranca: input.modalidade_cobranca,
    quantidade_parcelas:
      input.modalidade_cobranca === 'UNICA' ? input.quantidade_parcelas : parcelas.length,
    parcelas,
    status_pagamento: 'PENDENTE',
    pago_em: null
  }
  const resumo = resumoPagamento(pagamento)
  pagamento.status_pagamento = resumo.status_pagamento
  pagamento.pago_em = resumo.pago_em
  return pagamento
}

export function prepararBaixa(
  pagamento: DbPagamento,
  id: string,
  status: string,
  forma?: FormaPagamento
): DbPagamento {
  if (status !== 'PAGA' && status !== 'PENDENTE') throw new MockHttpError(400, 'Status inválido.')
  const parcela = pagamento.parcelas?.find((item) => item.id === id)
  if (!parcela) throw new MockHttpError(404, 'Parcela da sessão não encontrada.')
  const recebida = forma ?? parcela.forma_pagamento
  if (status === 'PAGA' && (!recebida || !Object.hasOwn(FORMA_PAGAMENTO_LABEL, recebida)))
    throw new MockHttpError(400, 'Informe a forma de pagamento.')
  const proxima: Parcela = {
    id: parcela.id,
    numero: parcela.numero,
    vencimento: parcela.vencimento,
    valor: parcela.valor,
    status,
    pago_em: status === 'PAGA' ? (parcela.pago_em ?? new Date().toISOString()) : null,
    forma_pagamento: status === 'PAGA' ? recebida : null
  }
  const next: DbPagamento = {
    id_consulta: pagamento.id_consulta,
    valor: pagamento.valor,
    forma_pagamento: pagamento.forma_pagamento,
    modalidade_cobranca: pagamento.modalidade_cobranca,
    quantidade_parcelas: pagamento.quantidade_parcelas,
    parcelas: pagamento.parcelas?.map((item) => (item.id === id ? proxima : item)),
    status_pagamento: pagamento.status_pagamento,
    pago_em: pagamento.pago_em
  }
  const resumo = resumoPagamento(next)
  next.status_pagamento = resumo.status_pagamento
  next.pago_em = resumo.pago_em
  return next
}

export function salvarPagamento(pagamento: DbPagamento): void {
  writePagamentos([
    ...readPagamentos().filter((item) => item.id_consulta !== pagamento.id_consulta),
    pagamento
  ])
}
