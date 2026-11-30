import { IsEnum, IsOptional } from 'class-validator'
import { FormaPagamento, StatusPagamento } from '@prisma/client'

export class RegistrarParcelaDto {
    @IsEnum(StatusPagamento)
    status_pagamento: StatusPagamento

    @IsOptional()
    @IsEnum(FormaPagamento)
    forma_pagamento?: FormaPagamento
}
