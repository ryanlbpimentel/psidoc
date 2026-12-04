import { Injectable } from '@nestjs/common'
import { PrismaService } from '@common/prisma/prisma.service'
import { FonteRecebimento, RecebimentoParcela, RecebimentoSessao } from './fonte-recebimento'

@Injectable()
export class FaturamentoService {
    private readonly fontesRecebimento: FonteRecebimento[]

    constructor(prisma: PrismaService) {
        this.fontesRecebimento = [new RecebimentoSessao(prisma), new RecebimentoParcela(prisma)]
    }

    async faturamento(idPsicologo: number, mes: string) {
        const [ano, numeroMes] = mes.split('-').map(Number)
        const inicio = new Date(Date.UTC(ano, numeroMes - 1, 1))
        const fim = new Date(Date.UTC(ano, numeroMes, 1))
        const listas = await Promise.all(this.fontesRecebimento.map((fonte) => fonte.buscar(idPsicologo, inicio, fim)))
        const recebimentos = listas.flat().sort((a, b) => (a.pago_em?.getTime() ?? 0) - (b.pago_em?.getTime() ?? 0))
        return { mes, total: recebimentos.reduce((total, item) => total + item.valor, 0), recebimentos }
    }
}
