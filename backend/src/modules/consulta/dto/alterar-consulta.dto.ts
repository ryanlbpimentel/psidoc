import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsDateString, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator'

export class AlterarConsultaDto {
    @IsDateString()
    @Matches(/T\d{2}:\d{2}/)
    inicio: string

    @ApiPropertyOptional({ description: 'Duração agendada em minutos (até 10h59)', minimum: 1, maximum: 659, example: 90 })
    @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
    @IsInt({ message: 'A duração deve ser um número inteiro de minutos.' })
    @Min(1, { message: 'A duração deve ser de pelo menos um minuto.' })
    @Max(659, { message: 'A duração deve ser de no máximo 10 horas e 59 minutos.' })
    duracao_minutos?: number

    @ApiPropertyOptional({ description: 'Local do atendimento', example: 'Consultório Centro' })
    @ValidateIf((_object: unknown, value: unknown) => value !== undefined)
    @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @IsNotEmpty({ message: 'O local da consulta é obrigatório.' })
    @MaxLength(255, { message: 'O local deve ter no máximo 255 caracteres.' })
    local?: string

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    valor_cobrado?: number
}
