import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
    IsDateString,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsNumber,
    Min,
    IsString,
    Matches,
    MaxLength,
    Max,
    ValidateIf,
} from 'class-validator'

export class AgendarConsultaDto {
    @ApiProperty({ description: 'ID do paciente', example: 1 })
    @IsInt({ message: 'O paciente da consulta é obrigatório' })
    id_paciente: number

    @ApiProperty({ description: 'Atribuição de pacote que cobre esta consulta', required: false })
    @IsOptional()
    @IsInt()
    id_pacote_paciente?: number

    @ApiProperty({ description: 'Valor da sessão avulsa em reais', required: false, example: 200 })
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    valor_cobrado?: number

    @ApiProperty({ description: 'Data e horário de início (ISO 8601)', example: '2026-10-25T14:00:00-03:00' })
    @IsDateString({}, { message: 'Informe uma data e um horário de início válidos' })
    @Matches(/T\d{2}:\d{2}/, { message: 'O horário de início é obrigatório (ex.: 2026-10-25T14:00:00-03:00)' })
    inicio: string

    @ApiProperty({ description: 'Duração agendada em minutos (até 10h59)', required: false, default: 60, minimum: 1, maximum: 659, example: 90 })
    @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
    @IsInt({ message: 'A duração deve ser um número inteiro de minutos.' })
    @Min(1, { message: 'A duração deve ser de pelo menos um minuto.' })
    @Max(659, { message: 'A duração deve ser de no máximo 10 horas e 59 minutos.' })
    duracao_minutos?: number

    @ApiProperty({ description: 'Local do atendimento', example: 'Consultório Centro' })
    @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @IsNotEmpty({ message: 'O local da consulta é obrigatório' })
    @MaxLength(255, { message: 'O local da consulta deve ter no máximo 255 caracteres' })
    local: string
}
