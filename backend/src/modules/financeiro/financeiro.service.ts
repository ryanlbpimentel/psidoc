import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '@common/prisma/prisma.service'
import { CadastrarPacoteDto } from './dto/cadastrar-pacote.dto'
import { AlterarValorPacoteDto } from './dto/alterar-valor-pacote.dto'
import { RegistrarPagamentoDto } from './dto/registrar-pagamento.dto'
import { AtribuirPacoteDto } from './dto/atribuir-pacote.dto'
import { RegistrarParcelaDto } from './dto/registrar-parcela.dto'

@Injectable()
export class FinanceiroService {
    constructor(private readonly prisma: PrismaService) {}

    async pagamentos(idPsicologo: number, idPaciente: number) {
        const paciente = await this.prisma.paciente.findFirst({ where: { id_paciente: idPaciente, id_psicologo: idPsicologo } })
        if (!paciente) throw new NotFoundException('Paciente não encontrado.')

        const consultas = await this.prisma.consulta.findMany({
            where: { id_psicologo: idPsicologo, id_paciente: idPaciente },
            include: { pagamento: true },
            orderBy: { inicio: 'asc' },
        })
        return consultas.map((consulta) => ({
            id_consulta: consulta.id_consulta,
            inicio: consulta.inicio,
            fim: consulta.fim,
            local: consulta.local,
            valor: Number(consulta.valor_cobrado),
            status_pagamento: consulta.pagamento?.status_pagamento ?? 'PENDENTE',
            pago_em: consulta.pagamento?.data_pagamento ?? null,
            forma_pagamento: consulta.pagamento?.forma_pagamento ?? 'OUTRO',
            quantidade_parcelas: consulta.pagamento?.quantidade_parcelas ?? 1,
            coberta_por_pacote: consulta.id_pacote_paciente !== null,
        }))
    }

    async registrarPagamento(idPsicologo: number, idConsulta: number, dto: RegistrarPagamentoDto) {
        const consulta = await this.prisma.consulta.findFirst({
            where: { id_consulta: idConsulta, id_psicologo: idPsicologo },
            include: { pagamento: true },
        })
        if (!consulta) throw new NotFoundException('Consulta não encontrada.')
        if (consulta.id_pacote_paciente !== null) throw new ConflictException('Esta consulta é coberta por um pacote. Registre o recebimento nas parcelas do pacote.')
        const [consultaAtualizada, pagamento] = await this.prisma.$transaction([
            this.prisma.consulta.update({ where: { id_consulta: idConsulta }, data: { valor_cobrado: dto.valor_cobrado ?? consulta.valor_cobrado } }),
            this.prisma.pagamento.upsert({
                where: { id_consulta: idConsulta },
                create: { id_consulta: idConsulta, status_pagamento: dto.status_pagamento, forma_pagamento: dto.forma_pagamento, quantidade_parcelas: dto.quantidade_parcelas, data_pagamento: dto.status_pagamento === 'PAGA' ? new Date() : null },
                update: { status_pagamento: dto.status_pagamento, forma_pagamento: dto.forma_pagamento, quantidade_parcelas: dto.quantidade_parcelas, data_pagamento: dto.status_pagamento === 'PAGA' ? (consulta.pagamento?.data_pagamento ?? new Date()) : null },
            }),
        ])
        return { id_consulta: consulta.id_consulta, inicio: consulta.inicio, fim: consulta.fim, local: consulta.local, valor: Number(consultaAtualizada.valor_cobrado), status_pagamento: pagamento.status_pagamento, pago_em: pagamento.data_pagamento, forma_pagamento: pagamento.forma_pagamento, quantidade_parcelas: pagamento.quantidade_parcelas, coberta_por_pacote: false }
    }

    async registrarParcela(idPsicologo: number, idParcela: number, dto: RegistrarParcelaDto) {
        const parcela = await this.prisma.parcela.findFirst({
            where: { id_parcela: idParcela, pacote_paciente: { paciente: { id_psicologo: idPsicologo } } },
        })
        if (!parcela) throw new NotFoundException('Parcela não encontrada.')
        if (dto.status_pagamento === 'PAGA' && !dto.forma_pagamento && !parcela.forma_pagamento) {
            throw new BadRequestException('Informe a forma de pagamento.')
        }
        const atualizada = await this.prisma.parcela.update({
            where: { id_parcela: idParcela },
            data: {
                status: dto.status_pagamento,
                forma_pagamento: dto.status_pagamento === 'PAGA' ? (dto.forma_pagamento ?? parcela.forma_pagamento) : null,
                pago_em: dto.status_pagamento === 'PAGA' ? (parcela.pago_em ?? new Date()) : null,
            },
        })
        return { id_parcela: atualizada.id_parcela, status_pagamento: atualizada.status, forma_pagamento: atualizada.forma_pagamento, pago_em: atualizada.pago_em, valor: Number(atualizada.valor) }
    }

    async faturamento(idPsicologo: number, mes: string) {
        const [ano, numeroMes] = mes.split('-').map(Number)
        const inicio = new Date(Date.UTC(ano, numeroMes - 1, 1))
        const fim = new Date(Date.UTC(ano, numeroMes, 1))
        const [pagamentos, parcelas] = await Promise.all([this.prisma.pagamento.findMany({
            where: { status_pagamento: 'PAGA', data_pagamento: { gte: inicio, lt: fim }, consulta: { id_psicologo: idPsicologo, id_pacote_paciente: null } },
            include: { consulta: { include: { paciente: { select: { nome: true } } } } },
            orderBy: { data_pagamento: 'asc' },
        }), this.prisma.parcela.findMany({
            where: { status: 'PAGA', pago_em: { gte: inicio, lt: fim }, pacote_paciente: { paciente: { id_psicologo: idPsicologo } } },
            include: { pacote_paciente: { include: { paciente: { select: { nome: true } } } } },
            orderBy: { pago_em: 'asc' },
        })])
        const recebimentos = [
            ...pagamentos.map((pagamento) => ({ id: `sessao-${pagamento.id_consulta}`, tipo: 'SESSAO', pago_em: pagamento.data_pagamento, valor: Number(pagamento.consulta.valor_cobrado), paciente: { nome: pagamento.consulta.paciente.nome } })),
            ...parcelas.map((parcela) => ({ id: `parcela-${parcela.id_parcela}`, tipo: 'PARCELA_PACOTE', pago_em: parcela.pago_em, valor: Number(parcela.valor), paciente: { nome: parcela.pacote_paciente.paciente.nome } })),
        ].sort((a, b) => (a.pago_em?.getTime() ?? 0) - (b.pago_em?.getTime() ?? 0))
        return { mes, total: recebimentos.reduce((total, item) => total + item.valor, 0), recebimentos }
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

    async desatribuirPacote(idPsicologo: number, idAtribuicao: number) {
        const atribuicao = await this.prisma.pacotePaciente.findFirst({
            where: { id_pacote_paciente: idAtribuicao, paciente: { id_psicologo: idPsicologo } },
        })
        if (!atribuicao) throw new NotFoundException('Pacote atribuído não encontrado.')
        const agora = new Date()
        const emAndamento = await this.prisma.consulta.count({ where: { id_pacote_paciente: idAtribuicao, id_psicologo: idPsicologo, inicio: { lte: agora }, fim: { gt: agora } } })
        if (emAndamento > 0) throw new ConflictException('Não é possível excluir um pacote com sessão em andamento.')
        await this.prisma.$transaction([
            this.prisma.consulta.deleteMany({ where: { id_pacote_paciente: idAtribuicao, id_psicologo: idPsicologo } }),
            this.prisma.pacotePaciente.delete({ where: { id_pacote_paciente: idAtribuicao } }),
        ])
        return { sucesso: true, id_pacote_paciente: idAtribuicao }
    }

    async excluirPacote(idPsicologo: number, idPacote: number) {
        const pacote = await this.prisma.pacote.findUnique({ where: { id_pacote: idPacote }, include: { atribuicoes: { select: { id_pacote_paciente: true, paciente: { select: { id_psicologo: true } } } } } })
        if (!pacote) throw new NotFoundException('Pacote não encontrado.')
        if (pacote.atribuicoes.some((item) => item.paciente.id_psicologo !== idPsicologo)) throw new ConflictException('O pacote está atribuído a pacientes de outro psicólogo.')
        const agora = new Date()
        const emAndamento = await this.prisma.consulta.count({ where: { id_pacote_paciente: { in: pacote.atribuicoes.map((item) => item.id_pacote_paciente) }, id_psicologo: idPsicologo, inicio: { lte: agora }, fim: { gt: agora } } })
        if (emAndamento > 0) throw new ConflictException('Não é possível excluir um pacote com sessão em andamento.')
        await this.prisma.$transaction([
            this.prisma.consulta.deleteMany({ where: { id_pacote_paciente: { in: pacote.atribuicoes.map((item) => item.id_pacote_paciente) }, id_psicologo: idPsicologo } }),
            this.prisma.pacotePaciente.deleteMany({ where: { id_pacote: idPacote } }),
            this.prisma.pacote.delete({ where: { id_pacote: idPacote } }),
        ])
        return { sucesso: true, id_pacote: idPacote }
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
