import { BadRequestException } from '@nestjs/common'
import type { SessaoTemporal } from './sessao.util'

export type AcaoSessao = 'iniciar' | 'pausar' | 'retomar' | 'estender' | 'finalizar'

type StatusSessao = SessaoTemporal['status_sessao']
type DadosSessao = Pick<SessaoTemporal, 'status_sessao' | 'pausada_em' | 'pausa_acumulada_ms' | 'extensao_minutos'>
type TransicaoSessao = Pick<SessaoTemporal, 'status_sessao'> &
    Partial<Pick<SessaoTemporal, 'iniciada_em' | 'pausada_em' | 'finalizada_em' | 'pausa_acumulada_ms' | 'extensao_minutos'>>

abstract class EstadoSessao {
    iniciar(_sessao: DadosSessao, _agora: Date): TransicaoSessao {
        throw new BadRequestException('Esta sessão já foi iniciada.')
    }

    pausar(_sessao: DadosSessao, _agora: Date): TransicaoSessao {
        return this.rejeitarSessaoFechada()
    }

    retomar(_sessao: DadosSessao, _agora: Date): TransicaoSessao {
        return this.rejeitarSessaoFechada()
    }

    estender(_sessao: DadosSessao, _agora: Date): TransicaoSessao {
        return this.rejeitarSessaoFechada()
    }

    finalizar(_sessao: DadosSessao, _agora: Date): TransicaoSessao {
        return this.rejeitarSessaoFechada()
    }

    private rejeitarSessaoFechada(): never {
        throw new BadRequestException('A sessão não está aberta.')
    }
}

class SessaoAgendada extends EstadoSessao {
    iniciar(_sessao: DadosSessao, agora: Date): TransicaoSessao {
        return { status_sessao: 'EM_ANDAMENTO', iniciada_em: agora }
    }
}

abstract class SessaoAberta extends EstadoSessao {
    estender(sessao: DadosSessao): TransicaoSessao {
        if (sessao.extensao_minutos > 0) throw new BadRequestException('A sessão já foi estendida.')
        return { status_sessao: sessao.status_sessao, extensao_minutos: 10 }
    }

    finalizar(sessao: DadosSessao, agora: Date): TransicaoSessao {
        return {
            status_sessao: 'FINALIZADA',
            finalizada_em: agora,
            pausada_em: null,
            pausa_acumulada_ms: this.calcularPausaAcumulada(sessao, agora),
        }
    }

    protected calcularPausaAcumulada(sessao: DadosSessao, agora: Date) {
        if (!sessao.pausada_em) return sessao.pausa_acumulada_ms
        return sessao.pausa_acumulada_ms + Math.max(0, agora.getTime() - sessao.pausada_em.getTime())
    }
}

class SessaoEmAndamento extends SessaoAberta {
    pausar(_sessao: DadosSessao, agora: Date): TransicaoSessao {
        return { status_sessao: 'PAUSADA', pausada_em: agora }
    }

    retomar(): TransicaoSessao {
        throw new BadRequestException('A sessão não está pausada.')
    }
}

class SessaoPausada extends SessaoAberta {
    pausar(): TransicaoSessao {
        throw new BadRequestException('A sessão já está pausada.')
    }

    retomar(sessao: DadosSessao, agora: Date): TransicaoSessao {
        return {
            status_sessao: 'EM_ANDAMENTO',
            pausada_em: null,
            pausa_acumulada_ms: this.calcularPausaAcumulada(sessao, agora),
        }
    }
}

class SessaoFinalizada extends EstadoSessao { }

const estados: Record<StatusSessao, EstadoSessao> = {
    AGENDADA: new SessaoAgendada(),
    EM_ANDAMENTO: new SessaoEmAndamento(),
    PAUSADA: new SessaoPausada(),
    FINALIZADA: new SessaoFinalizada(),
}

export function estadoSessao(status: StatusSessao): EstadoSessao {
    return estados[status]
}
