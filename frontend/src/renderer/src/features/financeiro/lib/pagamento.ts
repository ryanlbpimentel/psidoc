import { formatBRL } from '@/shared/lib/format'
import { parseMoney } from './format'
import type {
  FormaPagamento,
  ModalidadeCobranca,
  PagamentoSessao,
  RegistrarPagamentoInput
} from '../types'

export interface PagamentoFormulario {
  situacao: 'PAGO' | 'PARCIAL' | 'PENDENTE'
  forma: FormaPagamento
  modalidade: ModalidadeCobranca
  quantidade: number
  valor: string
  recebido: string
  vencimento: string
}

export function dataPagamentoHoje(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}

export function formularioPagamento(
  sessao: Pick<
    PagamentoSessao,
    'valor' | 'forma_pagamento' | 'modalidade_cobranca' | 'quantidade_parcelas' | 'parcelas'
  >
): PagamentoFormulario {
  return {
    situacao: 'PENDENTE',
    forma: sessao.forma_pagamento,
    modalidade: sessao.modalidade_cobranca,
    quantidade: sessao.quantidade_parcelas,
    valor: formatBRL(sessao.valor),
    recebido: '',
    vencimento:
      sessao.parcelas.find((parcela) => parcela.status === 'PENDENTE')?.vencimento ??
      dataPagamentoHoje()
  }
}

export function montarPagamento(form: PagamentoFormulario): RegistrarPagamentoInput {
  const total = parseMoney(form.valor)
  const recebido =
    form.situacao === 'PAGO' ? total : form.situacao === 'PARCIAL' ? parseMoney(form.recebido) : 0
  const modalidade =
    form.situacao === 'PARCIAL' ? 'PARCELADA' : form.situacao === 'PAGO' ? 'UNICA' : form.modalidade
  return {
    forma_pagamento: form.forma,
    modalidade_cobranca: modalidade,
    quantidade_parcelas:
      form.situacao === 'PAGO' && form.forma !== 'CARTAO_CREDITO' ? 1 : form.quantidade,
    valor_cobrado: total,
    valor_recebido: recebido,
    primeiro_vencimento: form.vencimento
  }
}

export function preverPagamento(form: PagamentoFormulario): {
  parcelas: { valor: number; vencimento: string; paga: boolean }[]
  erro: string | null
} {
  const input = montarPagamento(form)
  const total = Math.round(input.valor_cobrado * 100)
  const recebido = Math.round(input.valor_recebido * 100)
  const quantidade = input.modalidade_cobranca === 'UNICA' ? 1 : input.quantidade_parcelas
  const erro = (mensagem: string): ReturnType<typeof preverPagamento> => ({
    parcelas: [],
    erro: mensagem
  })
  if (!Number.isFinite(total) || total <= 0 || total > 9999999999)
    return erro('Informe um valor total válido para a sessão.')
  if (
    !Number.isInteger(input.quantidade_parcelas) ||
    input.quantidade_parcelas < 1 ||
    input.quantidade_parcelas > 36
  )
    return erro('Informe entre 1 e 36 parcelas.')
  if (
    input.modalidade_cobranca === 'UNICA' &&
    input.quantidade_parcelas > 1 &&
    input.forma_pagamento !== 'CARTAO_CREDITO'
  )
    return erro('Escolha cobranças separadas para parcelar esta forma de pagamento.')
  if (
    form.situacao === 'PARCIAL' &&
    (!Number.isFinite(recebido) || recebido <= 0 || recebido >= total)
  )
    return erro('O valor recebido deve ser maior que zero e menor que o total.')
  const primeiro = new Date(`${form.vencimento}T00:00:00.000Z`)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(form.vencimento) ||
    !Number.isFinite(primeiro.getTime()) ||
    primeiro.toISOString().slice(0, 10) !== form.vencimento ||
    primeiro.getUTCFullYear() < 1900 ||
    primeiro.getUTCFullYear() > 9990
  )
    return erro('Informe um vencimento válido.')
  const saldo = total - recebido
  if (saldo > 0 && saldo < quantidade) return erro('Cada parcela deve ter pelo menos R$ 0,01.')
  const parcelas =
    recebido > 0 ? [{ valor: recebido / 100, vencimento: dataPagamentoHoje(), paga: true }] : []
  if (saldo > 0)
    for (let i = 0; i < quantidade; i++) {
      const data = new Date(Date.UTC(primeiro.getUTCFullYear(), primeiro.getUTCMonth() + i, 1))
      data.setUTCDate(
        Math.min(
          primeiro.getUTCDate(),
          new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 0)).getUTCDate()
        )
      )
      parcelas.push({
        valor: (Math.floor(saldo / quantidade) + (i < saldo % quantidade ? 1 : 0)) / 100,
        vencimento: data.toISOString().slice(0, 10),
        paga: false
      })
    }
  return { parcelas, erro: null }
}
