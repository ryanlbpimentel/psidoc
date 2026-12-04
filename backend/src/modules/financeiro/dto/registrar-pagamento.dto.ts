import { FormaPagamento, ModalidadeCobranca } from '@prisma/client'
import { IsEnum, IsInt, IsNumber, IsOptional, Matches, Max, Min } from 'class-validator'

export class RegistrarPagamentoDto {
    @IsEnum(FormaPagamento)
    forma_pagamento: FormaPagamento

    @IsEnum(ModalidadeCobranca)
    modalidade_cobranca: ModalidadeCobranca

    @IsInt()
    @Min(1)
    @Max(36)
    quantidade_parcelas: number

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(99999999.99)
    valor_cobrado: number

    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    valor_recebido: number

    @IsOptional()
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    primeiro_vencimento?: string
}
