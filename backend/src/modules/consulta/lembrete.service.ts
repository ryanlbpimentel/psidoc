import { BadGatewayException, BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PrismaService } from '@common/prisma/prisma.service'
import { CanalMensagem, MensagemService } from '@common/mensagem/mensagem.service'

const ANTECEDENCIA_MS = 60 * 60_000
const ENVIO_INTERROMPIDO_MS = 2 * 60_000
const FUSO_HORARIO = 'America/Sao_Paulo'

@Injectable()
export class LembreteService {
    private readonly logger = new Logger(LembreteService.name)

    constructor(private readonly prisma: PrismaService, private readonly mensagem: MensagemService) { }

    async processarPendentes() {
        const agora = new Date()
        const consultas = await this.prisma.consulta.findMany({
            where: {
                status_sessao: 'AGENDADA',
                status_lembrete: 'PENDENTE',
                lembrete_tentado_em: null,
                inicio: { gt: agora, lte: new Date(agora.getTime() + ANTECEDENCIA_MS) },
            },
            select: { id_consulta: true, id_psicologo: true },
            orderBy: { inicio: 'asc' },
            take: 100,
        })
        for (let i = 0; i < consultas.length; i += 10) {
            await Promise.all(consultas.slice(i, i + 10).map(async (consulta) => {
                try {
                    await this.enviarAutomatico(consulta.id_psicologo, consulta.id_consulta)
                } catch {
                    this.logger.error(`Não foi possível processar o lembrete da consulta ${consulta.id_consulta}.`)
                }
            }))
        }
    }

    enviarAutomatico(idPsicologo: number, idConsulta: number) {
        return this.enviar(idPsicologo, idConsulta, CanalMensagem.WHATSAPP, true)
    }

    enviarManual(idPsicologo: number, idConsulta: number, canal: CanalMensagem) {
        return this.enviar(idPsicologo, idConsulta, canal, false)
    }

    private async enviar(idPsicologo: number, idConsulta: number, canal: CanalMensagem, automatico: boolean) {
        // A reserva é durável e usa o mesmo bloqueio da remarcação/início/exclusão.
        const reserva = await this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            const consulta = await tx.consulta.findFirst({
                where: { id_consulta: idConsulta, id_psicologo: idPsicologo },
                include: {
                    paciente: { select: { nome: true, telefone: true } },
                    psicologo: { select: { usuario: { select: { nome: true } } } },
                },
            })
            if (!consulta) {
                if (automatico) return null
                throw new NotFoundException('Consulta não encontrada.')
            }
            if (consulta.status_sessao !== 'AGENDADA') {
                if (automatico) return null
                throw new BadRequestException('Somente sessões agendadas podem receber lembretes.')
            }
            const agora = new Date()
            if (automatico) {
                const restante = consulta.inicio.getTime() - agora.getTime()
                if (consulta.status_lembrete !== 'PENDENTE' || consulta.lembrete_tentado_em || restante <= 0 || restante > ANTECEDENCIA_MS) return null
            } else if (consulta.status_lembrete === 'ENVIANDO' && consulta.lembrete_tentado_em && agora.getTime() - consulta.lembrete_tentado_em.getTime() < ENVIO_INTERROMPIDO_MS) {
                throw new ConflictException('Já existe um envio de lembrete em andamento. Aguarde antes de reenviar.')
            }
            await tx.consulta.update({
                where: { id_consulta: idConsulta },
                data: { status_lembrete: 'ENVIANDO', lembrete_tentado_em: agora },
            })
            return { consulta, tentativa: agora }
        })
        if (!reserva) return null

        const { consulta, tentativa } = reserva
        const data = consulta.inicio.toLocaleDateString('pt-BR', { timeZone: FUSO_HORARIO })
        const hora = consulta.inicio.toLocaleTimeString('pt-BR', { timeZone: FUSO_HORARIO, hour: '2-digit', minute: '2-digit' })
        const texto = `Olá, ${consulta.paciente.nome}! Lembrete da sua consulta com ${consulta.psicologo.usuario.nome} no dia ${data} às ${hora}. Local: ${consulta.local}.`
        let enviado = false
        try {
            if (consulta.paciente.telefone) enviado = await this.mensagem.enviar(canal, consulta.paciente.telefone, texto)
        } catch {
            // Uma falha de transporte nunca libera outra tentativa automática.
        }
        const status = enviado ? 'ENVIADO' as const : 'FALHOU' as const
        const enviadoEm = enviado ? new Date() : consulta.lembrete_enviado_em
        await this.prisma.consulta.updateMany({
            where: { id_consulta: idConsulta, status_lembrete: 'ENVIANDO', lembrete_tentado_em: tentativa },
            data: { status_lembrete: status, lembrete_enviado_em: enviadoEm },
        })
        if (!enviado && !automatico) {
            if (!consulta.paciente.telefone) throw new BadRequestException('O paciente não possui telefone cadastrado.')
            throw new BadGatewayException('Não foi possível enviar o lembrete.')
        }
        return { sucesso: enviado, id_consulta: idConsulta, canal, status_lembrete: status, lembrete_tentado_em: tentativa, lembrete_enviado_em: enviadoEm }
    }
}
