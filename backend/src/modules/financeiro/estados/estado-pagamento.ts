import { BadRequestException } from '@nestjs/common'
import { FormaPagamento, StatusPagamento } from '@prisma/client'

// State: cada status de pagamento decide como ficam a data e a forma de pagamento.
export interface EstadoPagamento {
    readonly status: StatusPagamento
    dataPagamento(dataAtual: Date | null): Date | null
    formaPagamento(nova: FormaPagamento | undefined, atual: FormaPagamento | null): FormaPagamento | null
}

class EstadoPaga implements EstadoPagamento {
    readonly status = StatusPagamento.PAGA

    dataPagamento(dataAtual: Date | null) {
        return dataAtual ?? new Date()
    }

    formaPagamento(nova: FormaPagamento | undefined, atual: FormaPagamento | null) {
        const forma = nova ?? atual
        if (!forma) throw new BadRequestException('Informe a forma de pagamento.')
        return forma
    }
}

class EstadoPendente implements EstadoPagamento {
    readonly status = StatusPagamento.PENDENTE

    dataPagamento() {
        return null
    }

    formaPagamento() {
        return null
    }
}

const estados: Record<StatusPagamento, EstadoPagamento> = {
    PAGA: new EstadoPaga(),
    PENDENTE: new EstadoPendente(),
}

export function estadoPagamento(status: StatusPagamento): EstadoPagamento {
    return estados[status]
}
