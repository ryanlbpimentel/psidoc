import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '@common/prisma/prisma.service'
import { RegistrarPagamentoDto } from '../dto/registrar-pagamento.dto'
import { RegistrarParcelaDto } from '../dto/registrar-parcela.dto'
import { estadoPagamento } from '../estados/estado-pagamento'

@Injectable()
export class PagamentoService {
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
        const estado = estadoPagamento(dto.status_pagamento)
        const [consultaAtualizada, pagamento] = await this.prisma.$transaction([
            this.prisma.consulta.update({ where: { id_consulta: idConsulta }, data: { valor_cobrado: dto.valor_cobrado ?? consulta.valor_cobrado } }),
            this.prisma.pagamento.upsert({
                where: { id_consulta: idConsulta },
                create: { id_consulta: idConsulta, status_pagamento: dto.status_pagamento, forma_pagamento: dto.forma_pagamento, quantidade_parcelas: dto.quantidade_parcelas, data_pagamento: estado.dataPagamento(null) },
                update: { status_pagamento: dto.status_pagamento, forma_pagamento: dto.forma_pagamento, quantidade_parcelas: dto.quantidade_parcelas, data_pagamento: estado.dataPagamento(consulta.pagamento?.data_pagamento ?? null) },
            }),
        ])
        return { id_consulta: consulta.id_consulta, inicio: consulta.inicio, fim: consulta.fim, local: consulta.local, valor: Number(consultaAtualizada.valor_cobrado), status_pagamento: pagamento.status_pagamento, pago_em: pagamento.data_pagamento, forma_pagamento: pagamento.forma_pagamento, quantidade_parcelas: pagamento.quantidade_parcelas, coberta_por_pacote: false }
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
