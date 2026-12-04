import { PrismaService } from '@common/prisma/prisma.service'

export interface Recebimento {
    id: string
    tipo: 'SESSAO' | 'PARCELA_PACOTE'
    pago_em: Date | null
    valor: number
    paciente: { nome: string }
}

// Strategy: cada fonte sabe buscar os próprios recebimentos de um período.
export interface FonteRecebimento {
    buscar(idPsicologo: number, inicio: Date, fim: Date): Promise<Recebimento[]>
}

export class RecebimentoSessao implements FonteRecebimento {
    constructor(private readonly prisma: PrismaService) {}

    async buscar(idPsicologo: number, inicio: Date, fim: Date): Promise<Recebimento[]> {
        const pagamentos = await this.prisma.pagamento.findMany({
            where: { status_pagamento: 'PAGA', data_pagamento: { gte: inicio, lt: fim }, consulta: { id_psicologo: idPsicologo, id_pacote_paciente: null } },
            include: { consulta: { include: { paciente: { select: { nome: true } } } } },
            orderBy: { data_pagamento: 'asc' },
        })
        return pagamentos.map((pagamento) => ({ id: `sessao-${pagamento.id_consulta}`, tipo: 'SESSAO', pago_em: pagamento.data_pagamento, valor: Number(pagamento.consulta.valor_cobrado), paciente: { nome: pagamento.consulta.paciente.nome } }))
    }
}

export class RecebimentoParcela implements FonteRecebimento {
    constructor(private readonly prisma: PrismaService) {}

    async buscar(idPsicologo: number, inicio: Date, fim: Date): Promise<Recebimento[]> {
        const parcelas = await this.prisma.parcela.findMany({
            where: { status: 'PAGA', pago_em: { gte: inicio, lt: fim }, pacote_paciente: { paciente: { id_psicologo: idPsicologo } } },
            include: { pacote_paciente: { include: { paciente: { select: { nome: true } } } } },
            orderBy: { pago_em: 'asc' },
        })
        return parcelas.map((parcela) => ({ id: `parcela-${parcela.id_parcela}`, tipo: 'PARCELA_PACOTE', pago_em: parcela.pago_em, valor: Number(parcela.valor), paciente: { nome: parcela.pacote_paciente.paciente.nome } }))
    }
}
