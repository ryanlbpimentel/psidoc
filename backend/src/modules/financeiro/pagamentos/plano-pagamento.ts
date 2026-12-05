import { BadRequestException } from '@nestjs/common'
import type { RegistrarPagamentoDto } from '../dto/registrar-pagamento.dto'

export const centavos = (valor: number) => Math.round(valor * 100)

export function resumoParcelas(parcelas: { valor: unknown; status: string; pago_em: Date | null }[]) {
    const total = parcelas.reduce((sum, parcela) => sum + centavos(Number(parcela.valor)), 0)
    const recebido = parcelas.filter((parcela) => parcela.status === 'PAGA').reduce((sum, parcela) => sum + centavos(Number(parcela.valor)), 0)
    const status = total > 0 && recebido === total ? 'PAGA' : recebido > 0 ? 'PARCIALMENTE_PAGA' : 'PENDENTE'
    const ultimaBaixa = parcelas.reduce<Date | null>((atual, parcela) => parcela.pago_em && (!atual || parcela.pago_em > atual) ? parcela.pago_em : atual, null)
    return { status_pagamento: status as 'PAGA' | 'PARCIALMENTE_PAGA' | 'PENDENTE', total_pago: recebido / 100, saldo: (total - recebido) / 100, data_pagamento: status === 'PAGA' ? ultimaBaixa : null }
}

export function criarPlanoPagamento(dto: RegistrarPagamentoDto, agora = new Date()) {
    const total = centavos(dto.valor_cobrado)
    const recebido = centavos(dto.valor_recebido)
    const quantidade = dto.quantidade_parcelas
    if (!Number.isFinite(total) || total <= 0 || total > 9999999999 || !Number.isFinite(recebido) || recebido < 0 || recebido > total) throw new BadRequestException('Informe um valor recebido entre zero e o valor total da sessão.')
    if (Math.abs(dto.valor_cobrado * 100 - total) > 0.00001 || Math.abs(dto.valor_recebido * 100 - recebido) > 0.00001) throw new BadRequestException('Os valores devem ter no máximo duas casas decimais.')
    if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 36) throw new BadRequestException('Informe entre 1 e 36 parcelas.')
    if (dto.modalidade_cobranca !== 'UNICA' && dto.modalidade_cobranca !== 'PARCELADA') throw new BadRequestException('Modalidade de cobrança inválida.')
    if (dto.modalidade_cobranca === 'UNICA' && recebido !== 0 && recebido !== total) throw new BadRequestException('Para recebimento parcial, escolha cobranças separadas.')
    if (dto.modalidade_cobranca === 'UNICA' && quantidade > 1 && dto.forma_pagamento !== 'CARTAO_CREDITO') throw new BadRequestException('Pix, dinheiro e outras formas parceladas precisam de cobranças separadas.')

    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
    const data = dto.primeiro_vencimento ?? hoje
    const primeiro = new Date(`${data}T00:00:00.000Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(primeiro.getTime()) || primeiro.toISOString().slice(0, 10) !== data || primeiro.getUTCFullYear() < 1900 || primeiro.getUTCFullYear() > 9990) throw new BadRequestException('Informe um primeiro vencimento válido.')
    if (dto.modalidade_cobranca === 'PARCELADA' && recebido < total && !dto.primeiro_vencimento) throw new BadRequestException('Informe o primeiro vencimento das parcelas.')

    const parcelas: { numero: number; vencimento: Date; valor: number; status: 'PAGA' | 'PENDENTE'; forma_pagamento: RegistrarPagamentoDto['forma_pagamento'] | null; pago_em: Date | null }[] = []
    if (recebido > 0) parcelas.push({ numero: 1, vencimento: new Date(`${hoje}T00:00:00.000Z`), valor: recebido / 100, status: 'PAGA', forma_pagamento: dto.forma_pagamento, pago_em: agora })
    const saldo = total - recebido
    if (saldo > 0) {
        const numeroParcelas = dto.modalidade_cobranca === 'UNICA' ? 1 : quantidade
        if (saldo < numeroParcelas) throw new BadRequestException('Cada parcela deve ter pelo menos R$ 0,01.')
        const base = Math.floor(saldo / numeroParcelas)
        const resto = saldo % numeroParcelas
        for (let i = 0; i < numeroParcelas; i++) {
            const vencimento = new Date(Date.UTC(primeiro.getUTCFullYear(), primeiro.getUTCMonth() + i, 1))
            const ultimoDia = new Date(Date.UTC(vencimento.getUTCFullYear(), vencimento.getUTCMonth() + 1, 0)).getUTCDate()
            vencimento.setUTCDate(Math.min(primeiro.getUTCDate(), ultimoDia))
            parcelas.push({ numero: parcelas.length + 1, vencimento, valor: (base + (i < resto ? 1 : 0)) / 100, status: 'PENDENTE', forma_pagamento: null, pago_em: null })
        }
    }
    return { parcelas, quantidade_parcelas: dto.modalidade_cobranca === 'UNICA' ? quantidade : parcelas.length, resumo: resumoParcelas(parcelas) }
}
