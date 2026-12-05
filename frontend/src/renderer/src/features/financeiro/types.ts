export type StatusPagamento = 'PAGA' | 'PENDENTE'
export type StatusPagamentoSessao = StatusPagamento | 'PARCIALMENTE_PAGA'
export type ModalidadeCobranca = 'UNICA' | 'PARCELADA'

export type SituacaoPendencia = 'VENCIDAS' | 'EM_ABERTO'
export type TipoPendencia = 'SESSAO' | 'PARCELA_SESSAO' | 'PARCELA_PACOTE'
export type AgrupamentoPendencias = 'MES' | 'SEMANA' | 'DIA'

export interface ConsultarPendenciasInput {
  situacao?: SituacaoPendencia
  busca?: string
  id_paciente?: string
  tipo?: TipoPendencia
  pagina?: number
  limite?: number
}

export interface PendenciaFinanceira {
  id: string
  tipo: TipoPendencia
  id_consulta: string | null
  id_parcela: string | null
  numero_parcela: number | null
  paciente: { id: string; nome: string }
  descricao: string
  vencimento: string
  valor: number
  prevista: boolean
}

export interface PaginaPendencias {
  itens: PendenciaFinanceira[]
  total: number
  pagina: number
  limite: number
  total_paginas: number
  hoje: string
  agrupamento: AgrupamentoPendencias
  resumo: {
    pacientes: number
    valor_total: number
    valor_vencido: number
    valor_hoje: number
    valor_futuro: number
    valor_previsto: number
  }
}

export interface RegistrarPagamentoInput {
  forma_pagamento: FormaPagamento
  modalidade_cobranca: ModalidadeCobranca
  quantidade_parcelas: number
  valor_cobrado: number
  valor_recebido: number
  primeiro_vencimento?: string
}

export interface FinalizarSessaoInput {
  pagamento?: RegistrarPagamentoInput
  parcelas_recebidas?: { id_parcela: number | string; forma_pagamento: FormaPagamento }[]
}
export type FormaPagamento = 'DINHEIRO' | 'PIX' | 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'TRANSFERENCIA' | 'BOLETO' | 'OUTRO'

export const FORMA_PAGAMENTO_LABEL: Record<FormaPagamento, string> = {
  DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
  TRANSFERENCIA: 'Transferência', BOLETO: 'Boleto', OUTRO: 'Outro'
}

export const STATUS_LABEL: Record<StatusPagamentoSessao, string> = { PAGA: 'Paga', PENDENTE: 'Pendente', PARCIALMENTE_PAGA: 'Parcialmente paga' }

/** Sessão (consulta) do paciente com o pagamento (US31/US32). */
export interface PagamentoSessao {
  id: string
  inicio: string // ISO
  fim: string // ISO
  local: string
  valor: number
  status: StatusPagamentoSessao
  pago_em: string | null
  forma_pagamento: FormaPagamento
  quantidade_parcelas: number
  coberta_por_pacote: boolean
  modalidade_cobranca: ModalidadeCobranca
  total_pago: number
  saldo: number
  parcelas: Parcela[]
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
