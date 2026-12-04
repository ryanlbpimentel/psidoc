import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '@common/prisma/prisma.service'
import { RegistrarPagamentoDto } from '../dto/registrar-pagamento.dto'
import { RegistrarParcelaDto } from '../dto/registrar-parcela.dto'
import { estadoPagamento } from '../estados/estado-pagamento'
import { criarPlanoPagamento, resumoParcelas } from './plano-pagamento'

type ConsultaFinanceira = Prisma.ConsultaGetPayload<{ include: { pagamento: { include: { parcelas: true } } } }>

function apresentarPagamento(consulta: ConsultaFinanceira) {
    const pagamento = consulta.pagamento
    const parcelas = pagamento?.parcelas ?? []
    const resumo = resumoParcelas(parcelas)
    return {
        id_consulta: consulta.id_consulta, inicio: consulta.inicio, fim: consulta.fim, local: consulta.local,
        valor: Number(consulta.valor_cobrado), status_pagamento: parcelas.length ? resumo.status_pagamento : pagamento?.status_pagamento ?? 'PENDENTE',
        pago_em: parcelas.length ? resumo.data_pagamento : pagamento?.data_pagamento ?? null,
        forma_pagamento: pagamento?.forma_pagamento ?? 'OUTRO', quantidade_parcelas: pagamento?.quantidade_parcelas ?? 1,
        modalidade_cobranca: pagamento?.modalidade_cobranca ?? 'UNICA', coberta_por_pacote: consulta.id_pacote_paciente !== null,
        total_pago: parcelas.length ? resumo.total_pago : pagamento?.status_pagamento === 'PAGA' ? Number(consulta.valor_cobrado) : 0,
        saldo: parcelas.length ? resumo.saldo : pagamento?.status_pagamento === 'PAGA' ? 0 : Number(consulta.valor_cobrado),
        parcelas: parcelas.map((parcela) => ({ id_parcela: parcela.id_parcela_sessao, numero: parcela.numero, vencimento: parcela.vencimento.toISOString().slice(0, 10), valor: Number(parcela.valor), status: parcela.status, forma_pagamento: parcela.forma_pagamento, pago_em: parcela.pago_em })),
    }
}

@Injectable()
export class PagamentoService {
    constructor(private readonly prisma: PrismaService) {}

    async pagamentos(idPsicologo: number, idPaciente: number) {
        const paciente = await this.prisma.paciente.findFirst({ where: { id_paciente: idPaciente, id_psicologo: idPsicologo } })
        if (!paciente) throw new NotFoundException('Paciente não encontrado.')

        const consultas = await this.prisma.consulta.findMany({
            where: { id_psicologo: idPsicologo, id_paciente: idPaciente },
            include: { pagamento: { include: { parcelas: { orderBy: { numero: 'asc' } } } } },
            orderBy: { inicio: 'asc' },
        })
        return consultas.map(apresentarPagamento)
    }

    async pagamentoSessao(idPsicologo: number, idConsulta: number, tx: Prisma.TransactionClient = this.prisma) {
        const consulta = await tx.consulta.findFirst({
            where: { id_consulta: idConsulta, id_psicologo: idPsicologo },
            include: { pagamento: { include: { parcelas: { orderBy: { numero: 'asc' } } } } },
        })
        if (!consulta) throw new NotFoundException('Consulta não encontrada.')
        return apresentarPagamento(consulta)
    }

    async registrarPagamento(idPsicologo: number, idConsulta: number, dto: RegistrarPagamentoDto) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            return this.registrarPagamentoTransacao(tx, idPsicologo, idConsulta, dto)
        })
    }

    // O chamador deve adquirir o bloqueio do profissional antes de ler a consulta.
    async registrarPagamentoTransacao(tx: Prisma.TransactionClient, idPsicologo: number, idConsulta: number, dto: RegistrarPagamentoDto) {
        const consulta = await tx.consulta.findFirst({ where: { id_consulta: idConsulta, id_psicologo: idPsicologo }, include: { pagamento: { include: { parcelas: true } } } })
        if (!consulta) throw new NotFoundException('Consulta não encontrada.')
        if (consulta.id_pacote_paciente !== null) throw new ConflictException('Esta consulta é coberta por um pacote. Registre o recebimento nas parcelas do pacote.')
        if (consulta.pagamento?.status_pagamento === 'PAGA' || consulta.pagamento?.parcelas.some((parcela) => parcela.status === 'PAGA')) throw new ConflictException('Já existem recebimentos nesta sessão. Use as parcelas para registrar ou reverter cada pagamento.')
        const plano = criarPlanoPagamento(dto)
        await tx.consulta.update({ where: { id_consulta: idConsulta }, data: { valor_cobrado: dto.valor_cobrado } })
        const pagamento = await tx.pagamento.upsert({
            where: { id_consulta: idConsulta },
            create: { id_consulta: idConsulta, status_pagamento: plano.resumo.status_pagamento, forma_pagamento: dto.forma_pagamento, quantidade_parcelas: plano.quantidade_parcelas, modalidade_cobranca: dto.modalidade_cobranca, data_pagamento: plano.resumo.data_pagamento },
            update: { status_pagamento: plano.resumo.status_pagamento, forma_pagamento: dto.forma_pagamento, quantidade_parcelas: plano.quantidade_parcelas, modalidade_cobranca: dto.modalidade_cobranca, data_pagamento: plano.resumo.data_pagamento },
        })
        await tx.parcelaSessao.deleteMany({ where: { id_pagamento: pagamento.id_pagamento } })
        await tx.parcelaSessao.createMany({ data: plano.parcelas.map((parcela) => ({ id_pagamento: pagamento.id_pagamento, numero: parcela.numero, vencimento: parcela.vencimento, valor: parcela.valor, status: parcela.status, forma_pagamento: parcela.forma_pagamento, pago_em: parcela.pago_em })) })
        return this.pagamentoSessao(idPsicologo, idConsulta, tx)
    }

    async registrarParcelaSessao(idPsicologo: number, idConsulta: number, idParcela: number, dto: RegistrarParcelaDto) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            return this.registrarParcelaSessaoTransacao(tx, idPsicologo, idConsulta, idParcela, dto)
        })
    }

    async registrarParcelaSessaoTransacao(tx: Prisma.TransactionClient, idPsicologo: number, idConsulta: number, idParcela: number, dto: RegistrarParcelaDto) {
        const parcela = await tx.parcelaSessao.findFirst({ where: { id_parcela_sessao: idParcela, pagamento: { id_consulta: idConsulta, consulta: { id_psicologo: idPsicologo, id_pacote_paciente: null } } } })
        if (!parcela) throw new NotFoundException('Parcela da sessão não encontrada.')
        const estado = estadoPagamento(dto.status_pagamento)
        await tx.parcelaSessao.update({ where: { id_parcela_sessao: idParcela }, data: { status: estado.status, forma_pagamento: estado.formaPagamento(dto.forma_pagamento, parcela.forma_pagamento), pago_em: estado.dataPagamento(parcela.pago_em) } })
        const parcelas = await tx.parcelaSessao.findMany({ where: { id_pagamento: parcela.id_pagamento } })
        const resumo = resumoParcelas(parcelas)
        await tx.pagamento.update({ where: { id_pagamento: parcela.id_pagamento }, data: { status_pagamento: resumo.status_pagamento, data_pagamento: resumo.data_pagamento } })
        return this.pagamentoSessao(idPsicologo, idConsulta, tx)
    }

    async registrarParcela(idPsicologo: number, idParcela: number, dto: RegistrarParcelaDto) {
        const parcela = await this.prisma.parcela.findFirst({
            where: { id_parcela: idParcela, pacote_paciente: { paciente: { id_psicologo: idPsicologo } } },
        })
        if (!parcela) throw new NotFoundException('Parcela não encontrada.')
        const estado = estadoPagamento(dto.status_pagamento)
        const atualizada = await this.prisma.parcela.update({
            where: { id_parcela: idParcela },
            data: {
                status: estado.status,
                forma_pagamento: estado.formaPagamento(dto.forma_pagamento, parcela.forma_pagamento),
                pago_em: estado.dataPagamento(parcela.pago_em),
            },
        })
        return { id_parcela: atualizada.id_parcela, status_pagamento: atualizada.status, forma_pagamento: atualizada.forma_pagamento, pago_em: atualizada.pago_em, valor: Number(atualizada.valor) }
    }
}
