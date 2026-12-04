import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '@common/prisma/prisma.service'
import { CadastrarPacoteDto } from '../dto/cadastrar-pacote.dto'
import { AlterarValorPacoteDto } from '../dto/alterar-valor-pacote.dto'
import { AtribuirPacoteDto } from '../dto/atribuir-pacote.dto'
import { DesatribuirPacote, ExcluirPacote } from './exclusao-pacote'

@Injectable()
export class PacoteService {
    private readonly desatribuicao: DesatribuirPacote
    private readonly exclusao: ExcluirPacote

    constructor(private readonly prisma: PrismaService) {
        this.desatribuicao = new DesatribuirPacote(prisma)
        this.exclusao = new ExcluirPacote(prisma)
    }

    async pacotes() {
        const pacotes = await this.prisma.pacote.findMany({ orderBy: { quantidade_sessoes: 'asc' } })
        return pacotes.map((pacote) => ({ id_pacote: pacote.id_pacote, nome: pacote.nome, quantidade_sessoes: pacote.quantidade_sessoes, valor_total: Number(pacote.valor_total) }))
    }

    async cadastrarPacote(dto: CadastrarPacoteDto) {
        const nome = dto.nome.trim()
        if (!nome) throw new BadRequestException('Informe o nome do pacote.')
        const pacote = await this.prisma.pacote.create({ data: { nome, quantidade_sessoes: dto.quantidade_sessoes, valor_total: dto.valor_total } })
        return { id_pacote: pacote.id_pacote, nome: pacote.nome, quantidade_sessoes: pacote.quantidade_sessoes, valor_total: Number(pacote.valor_total) }
    }

    async atribuirPacote(idPsicologo: number, dto: AtribuirPacoteDto) {
        const paciente = await this.prisma.paciente.findFirst({ where: { id_paciente: dto.id_paciente, id_psicologo: idPsicologo } })
        const pacote = await this.prisma.pacote.findUnique({ where: { id_pacote: dto.id_pacote } })
        if (!paciente) throw new NotFoundException('Paciente não encontrado.')
        if (!pacote) throw new NotFoundException('Pacote não encontrado.')

        if (dto.atendimentos.length !== pacote.quantidade_sessoes) throw new BadRequestException('Informe uma data para cada sessão do pacote.')
        const atendimentos = dto.atendimentos.map((item) => {
            const inicio = new Date(item.inicio)
            return { inicio, fim: new Date(inicio.getTime() + 60 * 60 * 1000), local: item.local.trim() }
        }).sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
        if (atendimentos.some((item, index) => index > 0 && item.inicio < atendimentos[index - 1].fim)) throw new ConflictException('As sessões do pacote têm horários sobrepostos.')
        const conflito = await this.prisma.consulta.findFirst({
            where: { id_psicologo: idPsicologo, OR: atendimentos.map((item) => ({ inicio: { lt: item.fim }, fim: { gt: item.inicio } })) },
        })
        if (conflito) throw new ConflictException('Uma sessão do pacote conflita com a agenda.')

        const primeiroVencimento = new Date(`${dto.primeiro_vencimento}T00:00:00.000Z`)
        const totalCentavos = Math.round(Number(pacote.valor_total) * 100)
        const parcelaBase = Math.floor(totalCentavos / dto.quantidade_parcelas)
        const resto = totalCentavos % dto.quantidade_parcelas
        const parcelas = Array.from({ length: dto.quantidade_parcelas }, (_, index) => {
            const vencimento = new Date(primeiroVencimento)
            const dia = vencimento.getUTCDate()
            vencimento.setUTCDate(1)
            vencimento.setUTCMonth(vencimento.getUTCMonth() + index)
            const ultimoDia = new Date(Date.UTC(vencimento.getUTCFullYear(), vencimento.getUTCMonth() + 1, 0)).getUTCDate()
            vencimento.setUTCDate(Math.min(dia, ultimoDia))
            return {
                numero: index + 1,
                vencimento,
                valor: (parcelaBase + (index < resto ? 1 : 0)) / 100,
                status: 'PENDENTE' as const,
            }
        })

        const atribuicao = await this.prisma.pacotePaciente.create({
            data: {
                id_paciente: dto.id_paciente,
                id_pacote: dto.id_pacote,
                valor_total: pacote.valor_total,
                parcelas: { create: parcelas },
                consultas: { create: atendimentos.map((item) => ({
                    id_psicologo: idPsicologo,
                    id_paciente: dto.id_paciente,
                    inicio: item.inicio,
                    fim: item.fim,
                    local: item.local,
                    valor_cobrado: Math.round((Number(pacote.valor_total) / pacote.quantidade_sessoes) * 100) / 100,
                })) },
            },
            include: { pacote: true, parcelas: { orderBy: { numero: 'asc' } }, consultas: true },
        })
        return {
            id_pacote_paciente: atribuicao.id_pacote_paciente,
            id_pacote: atribuicao.pacote.id_pacote,
            nome: atribuicao.pacote.nome,
            quantidade_sessoes: atribuicao.pacote.quantidade_sessoes,
            valor_total: Number(atribuicao.valor_total),
            sessoes_utilizadas: atribuicao.consultas.length,
            parcelas: atribuicao.parcelas.map((parcela) => ({ id_parcela: parcela.id_parcela, numero: parcela.numero, vencimento: parcela.vencimento.toISOString().slice(0, 10), valor: Number(parcela.valor), status: parcela.status, pago_em: parcela.pago_em, forma_pagamento: parcela.forma_pagamento })),
        }
    }

    async alterarValorPacote(idPsicologo: number, idAtribuicao: number, dto: AlterarValorPacoteDto) {
        return this.prisma.$transaction(async (tx) => {
            const atribuicao = await tx.pacotePaciente.findFirst({
                where: { id_pacote_paciente: idAtribuicao, paciente: { id_psicologo: idPsicologo } },
                include: { parcelas: { orderBy: { numero: 'asc' } } },
            })
            if (!atribuicao) throw new NotFoundException('Pacote atribuído não encontrado.')

            const totalPagoCentavos = atribuicao.parcelas
                .filter((parcela) => parcela.status === 'PAGA')
                .reduce((total, parcela) => total + Math.round(Number(parcela.valor) * 100), 0)
            const pendentes = atribuicao.parcelas.filter((parcela) => parcela.status === 'PENDENTE')
            const novoTotalCentavos = Math.round(dto.valor_total * 100)
            if (novoTotalCentavos < totalPagoCentavos) throw new BadRequestException('O valor total não pode ser menor que o total já pago.')
            if (pendentes.length === 0 && novoTotalCentavos !== totalPagoCentavos) throw new ConflictException('Todas as parcelas estão pagas. Não há parcelas pendentes para redistribuir.')

            const restante = novoTotalCentavos - totalPagoCentavos
            const valorBase = pendentes.length > 0 ? Math.floor(restante / pendentes.length) : 0
            const centavosExtras = pendentes.length > 0 ? restante % pendentes.length : 0
            for (const [index, parcela] of pendentes.entries()) {
                await tx.parcela.update({
                    where: { id_parcela: parcela.id_parcela },
                    data: { valor: (valorBase + (index < centavosExtras ? 1 : 0)) / 100 },
                })
            }
            const atualizada = await tx.pacotePaciente.update({
                where: { id_pacote_paciente: idAtribuicao },
                data: { valor_total: dto.valor_total },
                include: { pacote: true, parcelas: { orderBy: { numero: 'asc' } }, _count: { select: { consultas: true } } },
            })
            return {
                id_pacote_paciente: atualizada.id_pacote_paciente,
                id_pacote: atualizada.pacote.id_pacote,
                nome: atualizada.pacote.nome,
                quantidade_sessoes: atualizada.pacote.quantidade_sessoes,
                valor_total: Number(atualizada.valor_total),
                sessoes_utilizadas: atualizada._count.consultas,
                parcelas: atualizada.parcelas.map((parcela) => ({ id_parcela: parcela.id_parcela, numero: parcela.numero, vencimento: parcela.vencimento.toISOString().slice(0, 10), valor: Number(parcela.valor), status: parcela.status, pago_em: parcela.pago_em, forma_pagamento: parcela.forma_pagamento })),
            }
        }, { isolationLevel: 'Serializable' })
    }

    desatribuirPacote(idPsicologo: number, idAtribuicao: number) {
        return this.desatribuicao.executar(idPsicologo, idAtribuicao)
    }

    excluirPacote(idPsicologo: number, idPacote: number) {
        return this.exclusao.executar(idPsicologo, idPacote)
    }

    async pacotesDoPaciente(idPsicologo: number, idPaciente: number) {
        const paciente = await this.prisma.paciente.findFirst({ where: { id_paciente: idPaciente, id_psicologo: idPsicologo } })
        if (!paciente) throw new NotFoundException('Paciente não encontrado.')
        const atribuicoes = await this.prisma.pacotePaciente.findMany({
            where: { id_paciente: idPaciente },
            include: { pacote: true, parcelas: { orderBy: { numero: 'asc' } }, _count: { select: { consultas: true } } },
            orderBy: { criado_em: 'desc' },
        })
        return atribuicoes.map((item) => ({
            id_pacote_paciente: item.id_pacote_paciente,
            id_pacote: item.pacote.id_pacote,
            nome: item.pacote.nome,
            quantidade_sessoes: item.pacote.quantidade_sessoes,
            valor_total: Number(item.valor_total),
            sessoes_utilizadas: item._count.consultas,
            parcelas: item.parcelas.map((parcela) => ({ id_parcela: parcela.id_parcela, numero: parcela.numero, vencimento: parcela.vencimento.toISOString().slice(0, 10), valor: Number(parcela.valor), status: parcela.status, pago_em: parcela.pago_em, forma_pagamento: parcela.forma_pagamento })),
        }))
    }
}
