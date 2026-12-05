import { ConflictException, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '@common/prisma/prisma.service'

// Template Method: o passo a passo da exclusão é fixo; as subclasses definem o que buscar e o que apagar.
export abstract class ExclusaoComSessoes {
    constructor(protected readonly prisma: PrismaService) {}

    async executar(idPsicologo: number, id: number) {
        return this.prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id_usuario FROM psicologo WHERE id_usuario = ${idPsicologo} FOR UPDATE`
            const atribuicoes = await this.buscarAtribuicoes(idPsicologo, id, tx)
            await this.garantirSemSessaoEmAndamento(idPsicologo, atribuicoes, tx)
            await tx.consulta.deleteMany({ where: { id_pacote_paciente: { in: atribuicoes }, id_psicologo: idPsicologo } })
            for (const operacao of this.removerRegistros(id, tx)) await operacao
            return this.resposta(id)
        })
    }

    protected abstract buscarAtribuicoes(idPsicologo: number, id: number, tx: Prisma.TransactionClient): Promise<number[]>
    protected abstract removerRegistros(id: number, tx: Prisma.TransactionClient): Prisma.PrismaPromise<unknown>[]
    protected abstract resposta(id: number): object

    private async garantirSemSessaoEmAndamento(idPsicologo: number, atribuicoes: number[], tx: Prisma.TransactionClient) {
        const emAndamento = await tx.consulta.count({ where: { id_pacote_paciente: { in: atribuicoes }, id_psicologo: idPsicologo, status_sessao: { in: ['EM_ANDAMENTO', 'PAUSADA'] } } })
        if (emAndamento > 0) throw new ConflictException('Não é possível excluir um pacote com sessão em andamento.')
    }
}

export class DesatribuirPacote extends ExclusaoComSessoes {
    protected async buscarAtribuicoes(idPsicologo: number, idAtribuicao: number, tx: Prisma.TransactionClient) {
        const atribuicao = await tx.pacotePaciente.findFirst({
            where: { id_pacote_paciente: idAtribuicao, paciente: { id_psicologo: idPsicologo } },
        })
        if (!atribuicao) throw new NotFoundException('Pacote atribuído não encontrado.')
        return [idAtribuicao]
    }

    protected removerRegistros(idAtribuicao: number, tx: Prisma.TransactionClient) {
        return [tx.pacotePaciente.delete({ where: { id_pacote_paciente: idAtribuicao } })]
    }

    protected resposta(idAtribuicao: number) {
        return { sucesso: true, id_pacote_paciente: idAtribuicao }
    }
}

export class ExcluirPacote extends ExclusaoComSessoes {
    protected async buscarAtribuicoes(idPsicologo: number, idPacote: number, tx: Prisma.TransactionClient) {
        const pacote = await tx.pacote.findUnique({ where: { id_pacote: idPacote }, include: { atribuicoes: { select: { id_pacote_paciente: true, paciente: { select: { id_psicologo: true } } } } } })
        if (!pacote) throw new NotFoundException('Pacote não encontrado.')
        if (pacote.atribuicoes.some((item) => item.paciente.id_psicologo !== idPsicologo)) throw new ConflictException('O pacote está atribuído a pacientes de outro psicólogo.')
        return pacote.atribuicoes.map((item) => item.id_pacote_paciente)
    }

    protected removerRegistros(idPacote: number, tx: Prisma.TransactionClient) {
        return [
            tx.pacotePaciente.deleteMany({ where: { id_pacote: idPacote } }),
            tx.pacote.delete({ where: { id_pacote: idPacote } }),
        ]
    }

    protected resposta(idPacote: number) {
        return { sucesso: true, id_pacote: idPacote }
    }
}
