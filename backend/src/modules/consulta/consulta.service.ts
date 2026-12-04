import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common'
import { PrismaService } from '@common/prisma/prisma.service'
import type { Prisma } from '@prisma/client'
import { LembreteService } from './lembrete.service'
import { AgendarConsultaDto } from './dto/agendar-consulta.dto'
import { ConsultarAgendaDto } from './dto/consultar-agenda.dto'
import { EnviarLembreteDto } from './dto/enviar-lembrete.dto'
import { AlterarConsultaDto } from './dto/alterar-consulta.dto'
import { AlterarLocalConsultaDto } from './dto/alterar-local-consulta.dto'
import { projetarAgenda, type SessaoTemporal } from './sessao.util'
import { FinalizarConsultaDto } from './dto/finalizar-consulta.dto'
import { PagamentoService } from '../financeiro/pagamentos/pagamento.service'

const EXTENSAO_SESSAO_MS = 10 * 60 * 1000

@Injectable()
export class ConsultaService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly lembretes: LembreteService,
        private readonly pagamentoService: PagamentoService,
    ) { }

    async agendarConsulta(idPsicologo: number, dto: AgendarConsultaDto) {
        const paciente = await this.prisma.paciente.findFirst({
            where: {
                id_paciente: dto.id_paciente,
                id_psicologo: idPsicologo,
            },
        })

        if (!paciente) {
            throw new NotFoundException('Paciente não encontrado.')
        }

        if (dto.id_pacote_paciente !== undefined) {
            const atribuicao = await this.prisma.pacotePaciente.findFirst({
                where: { id_pacote_paciente: dto.id_pacote_paciente, id_paciente: dto.id_paciente },
                include: { pacote: true, _count: { select: { consultas: true } } },
            })
            if (!atribuicao) throw new NotFoundException('Pacote atribuído ao paciente não encontrado.')
            if (atribuicao._count.consultas >= atribuicao.pacote.quantidade_sessoes) {
                throw new ConflictException('Todas as sessões deste pacote já foram agendadas.')
            }
        }

        const inicio = new Date(dto.inicio)
        const fim = new Date(inicio.getTime() + (dto.duracao_minutos ?? 60) * 60_000)

        const conflito = await this.prisma.consulta.findFirst({
            where: {
                id_psicologo: idPsicologo,
                AND: this.conflitoDeHorario(inicio, fim),
            },
        })

        if (conflito) {
            throw new ConflictException('Já existe uma consulta agendada neste horário.')
        }

        const consulta = await this.prisma.consulta.create({
            data: {
                id_psicologo: idPsicologo,
                id_paciente: dto.id_paciente,
                inicio,
                fim,
                local: dto.local,
                id_pacote_paciente: dto.id_pacote_paciente,
                valor_cobrado: dto.valor_cobrado ?? 200,
            },
        })
        const lembrete = await this.lembretes.enviarAutomatico(idPsicologo, consulta.id_consulta)
        return { ...consulta, ...(lembrete ? { status_lembrete: lembrete.status_lembrete, lembrete_tentado_em: lembrete.lembrete_tentado_em, lembrete_enviado_em: lembrete.lembrete_enviado_em } : {}) }
    }

    async excluirConsulta(idPsicologo: number, idConsulta: number) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            const consulta = await tx.consulta.findFirst({ where: { id_consulta: idConsulta, id_psicologo: idPsicologo } })
            if (!consulta) throw new NotFoundException('Consulta não encontrada.')
            this.validarForaDeAndamento(consulta)
            await tx.consulta.delete({ where: { id_consulta: idConsulta } })
            return { sucesso: true, id_consulta: idConsulta }
        })
    }

    async remarcarConsulta(idPsicologo: number, idConsulta: number, dto: AlterarConsultaDto) {
        const consulta = await this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            const consulta = await tx.consulta.findFirst({ where: { id_consulta: idConsulta, id_psicologo: idPsicologo } })
            if (!consulta) throw new NotFoundException('Consulta não encontrada.')
            this.validarForaDeAndamento(consulta)
            if (dto.valor_cobrado !== undefined && Number(consulta.valor_cobrado) !== dto.valor_cobrado && await tx.pagamento.findUnique({ where: { id_consulta: idConsulta } })) throw new ConflictException('Esta sessão já tem uma cobrança configurada. Altere o valor no Financeiro.')
            const inicio = new Date(dto.inicio)
            const duracao = dto.duracao_minutos === undefined ? consulta.fim.getTime() - consulta.inicio.getTime() : dto.duracao_minutos * 60_000
            const fim = new Date(inicio.getTime() + duracao)
            const conflito = await tx.consulta.findFirst({
                where: { id_psicologo: idPsicologo, id_consulta: { not: idConsulta }, AND: this.conflitoDeHorario(inicio, fim) },
            })
            if (conflito) throw new ConflictException('Já existe uma consulta agendada neste horário.')
            return tx.consulta.update({
                where: { id_consulta: idConsulta },
                data: {
                    inicio,
                    fim,
                    local: dto.local ?? consulta.local,
                    valor_cobrado: dto.valor_cobrado ?? consulta.valor_cobrado,
                },
                include: { paciente: { select: { nome: true } } },
            })
        })
        const lembrete = await this.lembretes.enviarAutomatico(idPsicologo, consulta.id_consulta)
        return { ...consulta, ...(lembrete ? { status_lembrete: lembrete.status_lembrete, lembrete_tentado_em: lembrete.lembrete_tentado_em, lembrete_enviado_em: lembrete.lembrete_enviado_em } : {}) }
    }

    private conflitoDeHorario(inicio?: Date, fim?: Date): Prisma.ConsultaWhereInput {
        return {
            OR: [
                { status_sessao: { not: 'FINALIZADA' }, inicio: fim ? { lt: fim } : undefined, fim: inicio ? { gt: inicio } : undefined },
                {
                    status_sessao: 'FINALIZADA',
                    AND: [
                        fim ? { OR: [{ iniciada_em: { lt: fim } }, { iniciada_em: null, inicio: { lt: fim } }] } : {},
                        inicio ? { OR: [{ finalizada_em: { gt: inicio } }, { finalizada_em: null, fim: { gt: inicio } }] } : {},
                    ],
                },
            ],
        }
    }

    private validarForaDeAndamento(consulta: { status_sessao: string }) {
        if (consulta.status_sessao !== 'AGENDADA') throw new BadRequestException('Somente consultas ainda não iniciadas podem ser alteradas ou excluídas.')
    }

    async alterarLocalConsulta(idPsicologo: number, idConsulta: number, dto: AlterarLocalConsultaDto) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            const consulta = await tx.consulta.findFirst({ where: { id_consulta: idConsulta, id_psicologo: idPsicologo } })
            if (!consulta) throw new NotFoundException('Consulta não encontrada.')
            if (consulta.status_sessao !== 'AGENDADA' && consulta.status_sessao !== 'FINALIZADA') {
                throw new BadRequestException('O local só pode ser alterado antes de iniciar ou após finalizar a sessão.')
            }
            return tx.consulta.update({
                where: { id_consulta: idConsulta },
                data: { local: dto.local },
                select: { id_consulta: true, local: true },
            })
        })
    }

    async consultarAgenda(idPsicologo: number, dto: ConsultarAgendaDto) {
        const de = dto.data_inicio ? new Date(dto.data_inicio).getTime() : -Infinity
        const ate = dto.data_fim ? new Date(dto.data_fim).getTime() : Infinity
        if (de > ate) throw new BadRequestException('A data inicial não pode ser posterior à data final.')
        const agendada = dto.referencia === 'AGENDADA'
        const atendimento = dto.referencia === 'ATENDIMENTO'
        const consultas = await this.prisma.consulta.findMany({
            where: {
                id_psicologo: idPsicologo,
                inicio: agendada && dto.data_fim ? { lte: new Date(dto.data_fim) } : undefined,
                fim: agendada && dto.data_inicio ? { gt: new Date(dto.data_inicio) } : undefined,
                AND: atendimento ? this.conflitoDeHorario(dto.data_inicio ? new Date(dto.data_inicio) : undefined, dto.data_fim ? new Date(ate + 1) : undefined) : undefined,
            },
            orderBy: { inicio: 'asc' },
            include: { paciente: { select: { nome: true } } },
        })
        const projetadas = projetarAgenda(consultas, Date.now())
        return agendada || atendimento ? projetadas : projetadas.filter((c) => c.inicio_previsto.getTime() >= de && c.inicio_previsto.getTime() <= ate)
    }

    enviarLembrete(idPsicologo: number, idConsulta: number, dto: EnviarLembreteDto) {
        return this.lembretes.enviarManual(idPsicologo, idConsulta, dto.canal)
    }

    async consultarEmAndamento(idPsicologo: number) {
        const agora = new Date()

        const consultas = await this.prisma.consulta.findMany({
            where: {
                id_psicologo: idPsicologo,
                status_sessao: { in: ['EM_ANDAMENTO', 'PAUSADA'] },
            },
            orderBy: { inicio: 'asc' },
            include: { paciente: { select: { nome: true } } },
        })

        return projetarAgenda(consultas, agora.getTime())
    }

    iniciarConsulta(idPsicologo: number, idConsulta: number) {
        return this.alterarSessao(idPsicologo, idConsulta, 'iniciar')
    }

    pausarConsulta(idPsicologo: number, idConsulta: number) {
        return this.alterarSessao(idPsicologo, idConsulta, 'pausar')
    }

    retomarConsulta(idPsicologo: number, idConsulta: number) {
        return this.alterarSessao(idPsicologo, idConsulta, 'retomar')
    }

    estenderConsulta(idPsicologo: number, idConsulta: number) {
        return this.alterarSessao(idPsicologo, idConsulta, 'estender')
    }

    finalizarConsulta(idPsicologo: number, idConsulta: number, dto: FinalizarConsultaDto = {}) {
        return this.alterarSessao(idPsicologo, idConsulta, 'finalizar', dto)
    }

    private async alterarSessao(idPsicologo: number, idConsulta: number, acao: 'iniciar' | 'pausar' | 'retomar' | 'estender' | 'finalizar', dto: FinalizarConsultaDto = {}) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            const consulta = await tx.consulta.findFirst({ where: { id_consulta: idConsulta, id_psicologo: idPsicologo } })
            if (!consulta) throw new NotFoundException('Consulta não encontrada.')
            const agora = new Date()
            const aberta = consulta.status_sessao === 'EM_ANDAMENTO' || consulta.status_sessao === 'PAUSADA'
            if (acao === 'iniciar') {
                if (consulta.status_sessao !== 'AGENDADA') throw new BadRequestException('Esta sessão já foi iniciada.')
                const outra = await tx.consulta.findFirst({ where: { id_psicologo: idPsicologo, status_sessao: { in: ['EM_ANDAMENTO', 'PAUSADA'] } } })
                if (outra) throw new ConflictException('Finalize a sessão atual antes de iniciar outro atendimento.')
            } else if (!aberta) {
                throw new BadRequestException('A sessão não está aberta.')
            }
            if (acao === 'pausar' && consulta.status_sessao !== 'EM_ANDAMENTO') throw new BadRequestException('A sessão já está pausada.')
            if (acao === 'retomar' && consulta.status_sessao !== 'PAUSADA') throw new BadRequestException('A sessão não está pausada.')
            if (acao === 'estender' && consulta.extensao_minutos > 0) throw new BadRequestException('A sessão já foi estendida.')

            if (acao === 'finalizar') {
                if (dto.pagamento && dto.parcelas_recebidas?.length) throw new BadRequestException('Escolha configurar o pagamento ou confirmar parcelas existentes.')
                if (dto.pagamento) await this.pagamentoService.registrarPagamentoTransacao(tx, idPsicologo, idConsulta, dto.pagamento)
                for (const recebimento of dto.parcelas_recebidas ?? []) await this.pagamentoService.registrarParcelaSessaoTransacao(tx, idPsicologo, idConsulta, recebimento.id_parcela, { status_pagamento: 'PAGA', forma_pagamento: recebimento.forma_pagamento })
            }

            const encerrarPausa = (acao === 'retomar' || acao === 'finalizar') && consulta.pausada_em !== null
            const status: SessaoTemporal['status_sessao'] = acao === 'pausar' ? 'PAUSADA' : acao === 'finalizar' ? 'FINALIZADA' : acao === 'estender' ? consulta.status_sessao : 'EM_ANDAMENTO'
            const atualizada = await tx.consulta.update({
                where: { id_consulta: idConsulta },
                data: {
                    status_sessao: status,
                    iniciada_em: acao === 'iniciar' ? agora : consulta.iniciada_em,
                    pausada_em: acao === 'pausar' ? agora : encerrarPausa ? null : consulta.pausada_em,
                    finalizada_em: acao === 'finalizar' ? agora : consulta.finalizada_em,
                    pausa_acumulada_ms: consulta.pausa_acumulada_ms + (encerrarPausa ? Math.max(0, agora.getTime() - consulta.pausada_em!.getTime()) : 0),
                    extensao_minutos: acao === 'estender' ? EXTENSAO_SESSAO_MS / 60_000 : consulta.extensao_minutos,
                    valor_cobrado: dto.pagamento?.valor_cobrado ?? consulta.valor_cobrado,
                },
                include: { paciente: { select: { nome: true } } },
            })
            return projetarAgenda([atualizada], agora.getTime())[0]
        })
    }
}
