import { IsInt, IsString, Matches, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class ConsultarPagamentosDto {
    @Type(() => Number)
    @IsInt()
    @Min(1)
    id_paciente: number
}

export class ConsultarFaturamentoDto {
    @IsString()
    @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Informe o mês no formato AAAA-MM.' })
    mes: string
}
