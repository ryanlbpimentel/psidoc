import { FormaPagamento, StatusPagamento } from '@prisma/client'
import { IsEnum, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator'

export class RegistrarPagamentoDto {
    @IsEnum(StatusPagamento)
    status_pagamento: StatusPagamento

    @IsEnum(FormaPagamento)
    forma_pagamento: FormaPagamento

    @IsInt()
    @Min(1)
    @Max(36)
    quantidade_parcelas: number

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    valor_cobrado?: number
}
