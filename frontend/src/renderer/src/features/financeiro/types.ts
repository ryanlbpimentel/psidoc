export type StatusPagamento = 'PAGA' | 'PENDENTE'
export type FormaPagamento = 'DINHEIRO' | 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'TRANSFERENCIA' | 'BOLETO' | 'OUTRO'

export const FORMA_PAGAMENTO_LABEL: Record<FormaPagamento, string> = {
  DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
  TRANSFERENCIA: 'Transferência', BOLETO: 'Boleto', OUTRO: 'Outro'
}

export const STATUS_LABEL: Record<StatusPagamento, string> = { PAGA: 'Paga', PENDENTE: 'Pendente' }

/** Sessão (consulta) do paciente com o pagamento (US31/US32). */
export interface PagamentoSessao {
  id: string
  inicio: string // ISO
  fim: string // ISO
  local: string
  valor: number
  status: StatusPagamento
  pago_em: string | null
  forma_pagamento: FormaPagamento
  quantidade_parcelas: number
  coberta_por_pacote: boolean
}

export interface Recebimento {
  id: string
  tipo: 'SESSAO' | 'PARCELA_PACOTE'
  pago_em: string
  valor: number
  paciente: { nome: string }
}

export interface Faturamento {
  mes: string // AAAA-MM
  total: number
  recebimentos: Recebimento[]
}

export interface Pacote {
  id: string
  nome: string
  quantidade_sessoes: number
  valor_total: number
}

export interface Parcela {
  id: string
  numero: number
  vencimento: string // AAAA-MM-DD
  valor: number
  status: StatusPagamento
  pago_em: string | null
  forma_pagamento: FormaPagamento | null
}

/** Pacote atribuído a um paciente (US35). */
export interface PacotePaciente extends Pacote {
  sessoes_utilizadas: number
  parcelas: Parcela[]
}
