import { Type } from 'class-transformer'
import { ArrayMaxSize, ArrayUnique, IsArray, IsEnum, IsInt, IsNotEmptyObject, IsOptional, Min, ValidateNested } from 'class-validator'
import { FormaPagamento } from '@prisma/client'
import { RegistrarPagamentoDto } from '../../financeiro/dto/registrar-pagamento.dto'

class RecebimentoSessaoDto {
    @IsInt()
    @Min(1)
    id_parcela: number

    @IsEnum(FormaPagamento)
    forma_pagamento: FormaPagamento
}

export class FinalizarConsultaDto {
    @IsOptional()
    @IsNotEmptyObject()
    @ValidateNested()
    @Type(() => RegistrarPagamentoDto)
    pagamento?: RegistrarPagamentoDto

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(37)
    @ArrayUnique((item: RecebimentoSessaoDto | null) => item?.id_parcela)
    @ValidateNested({ each: true })
    @Type(() => RecebimentoSessaoDto)
    parcelas_recebidas?: RecebimentoSessaoDto[]
}
