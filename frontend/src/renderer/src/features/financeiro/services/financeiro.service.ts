import { api } from '@/core/http/api'
import type { ConsultarPendenciasInput, Faturamento, FormaPagamento, ModalidadeCobranca, Pacote, PacotePaciente, PagamentoSessao, PaginaPendencias, Parcela, PendenciaFinanceira, RegistrarPagamentoInput, StatusPagamento, StatusPagamentoSessao } from '../types'

type RawPendencia = Omit<PendenciaFinanceira, 'id_consulta' | 'id_parcela' | 'paciente'> & {
  id_consulta: number | string | null
  id_parcela: number | string | null
  paciente: { id: number | string; nome: string }
}

export interface RawPagamento {
  id_consulta: number | string
  inicio: string
  fim: string
  local: string
  valor: number
  status_pagamento: StatusPagamentoSessao
  pago_em: string | null
  forma_pagamento: FormaPagamento
  quantidade_parcelas: number
  coberta_por_pacote?: boolean
  modalidade_cobranca?: ModalidadeCobranca
  total_pago?: number
  saldo?: number
  parcelas?: RawParcela[]
}

interface RawPacote {
  id_pacote: number | string
  nome: string
  quantidade_sessoes: number
  valor_total: number
}

interface RawParcela {
  id_parcela?: number | string
  numero: number
  vencimento: string
  valor: number
  status: StatusPagamento
  pago_em?: string | null
  forma_pagamento?: FormaPagamento | null
}

const mapParcela = (r: RawParcela, atribuicaoId: number | string): Parcela => ({
  id: String(r.id_parcela ?? `${atribuicaoId}-${r.numero}`), numero: r.numero, vencimento: r.vencimento,
  valor: Number(r.valor), status: r.status, pago_em: r.pago_em ?? null, forma_pagamento: r.forma_pagamento ?? null
})

const mapPagamento = (r: RawPagamento): PagamentoSessao => ({
  id: String(r.id_consulta), inicio: r.inicio, fim: r.fim, local: r.local,
  valor: Number(r.valor), status: r.status_pagamento, pago_em: r.pago_em,
  forma_pagamento: r.forma_pagamento ?? 'OUTRO', quantidade_parcelas: r.quantidade_parcelas ?? 1,
  coberta_por_pacote: r.coberta_por_pacote ?? false,
  modalidade_cobranca: r.modalidade_cobranca ?? 'UNICA', total_pago: r.total_pago ?? (r.status_pagamento === 'PAGA' ? Number(r.valor) : 0),
  saldo: r.saldo ?? (r.status_pagamento === 'PAGA' ? 0 : Number(r.valor)), parcelas: (r.parcelas ?? []).map((parcela) => mapParcela(parcela, r.id_consulta))
})

const mapPacote = (r: RawPacote): Pacote => ({ id: String(r.id_pacote), nome: r.nome, quantidade_sessoes: r.quantidade_sessoes, valor_total: Number(r.valor_total) })
const apiId = (id: string) => (/^\d+$/.test(id) ? Number(id) : id)

export const financeiroService = {
  async pendencias(params: ConsultarPendenciasInput, signal?: AbortSignal): Promise<PaginaPendencias> {
    const { data } = await api.get<Omit<PaginaPendencias, 'itens'> & { itens: RawPendencia[] }>('/financeiro/pendencias', { params, signal })
    return {
      ...data,
      itens: data.itens.map((item) => ({
        id: item.id,
        tipo: item.tipo,
        id_consulta: item.id_consulta === null ? null : String(item.id_consulta),
        id_parcela: item.id_parcela === null ? null : String(item.id_parcela),
        numero_parcela: item.numero_parcela,
        paciente: { id: String(item.paciente.id), nome: item.paciente.nome },
        descricao: item.descricao,
        vencimento: item.vencimento,
        valor: Number(item.valor),
        prevista: item.prevista,
      })),
    }
  },

  /** GET /financeiro/pagamentos?id_paciente */
  async pagamentos(pacienteId: string): Promise<PagamentoSessao[]> {
    const { data } = await api.get<RawPagamento[]>('/financeiro/pagamentos', { params: { id_paciente: pacienteId } })
    return data.map(mapPagamento)
  },

  /** PATCH /financeiro/pagamentos/:id_consulta */
  async registrarPagamento(consultaId: string, input: RegistrarPagamentoInput): Promise<PagamentoSessao> {
    const { data } = await api.patch<RawPagamento>(`/financeiro/pagamentos/${consultaId}`, input)
    return mapPagamento(data)
  },

  async pagamentoSessao(consultaId: string, signal?: AbortSignal): Promise<PagamentoSessao> {
    const { data } = await api.get<RawPagamento>(`/financeiro/pagamentos/sessao/${consultaId}`, { signal })
    return mapPagamento(data)
  },

  async registrarParcelaSessao(consultaId: string, parcelaId: string, input: { status_pagamento: StatusPagamento; forma_pagamento?: FormaPagamento }): Promise<PagamentoSessao> {
    const { data } = await api.patch<RawPagamento>(`/financeiro/pagamentos/${consultaId}/parcelas/${parcelaId}`, input)
    return mapPagamento(data)
  },

  /** GET /financeiro/faturamento?mes=AAAA-MM */
  async faturamento(mes: string, signal?: AbortSignal): Promise<Faturamento> {
    const { data } = await api.get<{ mes: string; total: number; recebimentos: { id: string; tipo: 'SESSAO' | 'PARCELA_PACOTE'; pago_em: string; valor: number; paciente: { nome: string } }[] }>(
      '/financeiro/faturamento', { params: { mes }, signal }
    )
    return {
      mes: data.mes,
      total: Number(data.total),
      recebimentos: data.recebimentos.map((r) => ({ id: r.id, tipo: r.tipo, pago_em: r.pago_em, valor: Number(r.valor), paciente: r.paciente }))
    }
  },

  /** GET /financeiro/pacotes */
  async pacotes(): Promise<Pacote[]> {
    const { data } = await api.get<RawPacote[]>('/financeiro/pacotes')
    return data.map(mapPacote)
  },

  /** POST /financeiro/pacotes */
  async cadastrarPacote(input: { nome: string; quantidade_sessoes: number; valor_total: number }): Promise<Pacote> {
    const { data } = await api.post<RawPacote>('/financeiro/pacotes', input)
    return mapPacote(data)
  },

  async atribuirPacote(input: { id_paciente: string; id_pacote: string; quantidade_parcelas: number; primeiro_vencimento: string; atendimentos: { inicio: string; local: string }[] }): Promise<PacotePaciente> {
    const { data } = await api.post<RawPacote & { id_pacote_paciente: number | string; sessoes_utilizadas?: number; parcelas: RawParcela[] }>('/financeiro/pacotes/atribuir', {
      id_paciente: apiId(input.id_paciente), id_pacote: apiId(input.id_pacote),
      quantidade_parcelas: input.quantidade_parcelas, primeiro_vencimento: input.primeiro_vencimento,
      atendimentos: input.atendimentos
    })
    return { ...mapPacote(data), id: String(data.id_pacote_paciente), sessoes_utilizadas: data.sessoes_utilizadas ?? 0, parcelas: data.parcelas.map((parcela) => mapParcela(parcela, data.id_pacote_paciente)) }
  },

  /** DELETE /financeiro/pacotes/:id */
  async excluirPacote(id: string): Promise<void> {
    await api.delete(`/financeiro/pacotes/${id}`)
  },

  async desatribuirPacote(id: string): Promise<void> {
    await api.delete(`/financeiro/pacotes/atribuicao/${id}`)
  },

  async alterarValorPacote(id: string, valorTotal: number): Promise<PacotePaciente> {
    const { data } = await api.patch<RawPacote & { id_pacote_paciente: number | string; sessoes_utilizadas: number; parcelas: RawParcela[] }>(`/financeiro/pacotes/atribuicao/${id}/valor`, { valor_total: valorTotal })
    return { ...mapPacote(data), id: String(data.id_pacote_paciente), sessoes_utilizadas: data.sessoes_utilizadas, parcelas: data.parcelas.map((parcela) => mapParcela(parcela, data.id_pacote_paciente)) }
  },

  async registrarParcela(id: string, input: { status_pagamento: StatusPagamento; forma_pagamento?: FormaPagamento }): Promise<void> {
    await api.patch(`/financeiro/parcelas/${id}`, input)
  },

  /** GET /financeiro/pacotes/paciente/:id */
  async pacotesDoPaciente(pacienteId: string): Promise<PacotePaciente[]> {
    const { data } = await api.get<(RawPacote & { id_pacote_paciente: number | string; sessoes_utilizadas?: number; parcelas: RawParcela[] })[]>(`/financeiro/pacotes/paciente/${pacienteId}`)
    return data.map((r) => ({ ...mapPacote(r), id: String(r.id_pacote_paciente), sessoes_utilizadas: r.sessoes_utilizadas ?? 0, parcelas: r.parcelas.map((parcela) => mapParcela(parcela, r.id_pacote_paciente)) }))
  }
}
