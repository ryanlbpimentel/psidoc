import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import { PaginationDto } from '@common/pagination/pagination.dto'

export class ConsultarSessoesPacienteDto extends PaginationDto {
    @ApiPropertyOptional({ description: 'Início do período, inclusive, pelo horário agendado', example: '2026-12-01T00:00:00-03:00' })
    @IsOptional()
    @IsDateString({ strict: true }, { message: 'Informe uma data inicial válida (ISO 8601)' })
    data_inicio?: string

    @ApiPropertyOptional({ description: 'Fim do período, inclusive, pelo horário agendado', example: '2026-12-31T23:59:59.999-03:00' })
    @IsOptional()
    @IsDateString({ strict: true }, { message: 'Informe uma data final válida (ISO 8601)' })
    data_fim?: string

    @ApiPropertyOptional({ description: 'Termo de busca para filtrar pelo local da sessão', example: 'Consultório', maxLength: 255 })
    @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
    @IsOptional()
    @IsString({ message: 'A busca deve ser um texto' })
    @MaxLength(255, { message: 'A busca deve ter no máximo 255 caracteres' })
    busca?: string

    @ApiPropertyOptional({ description: 'asc para mais antigas primeiro; desc para mais recentes', enum: ['asc', 'desc'], default: 'asc' })
    @IsOptional()
    @IsIn(['asc', 'desc'], { message: 'Use asc ou desc para ordenar as sessões' })
    ordem: 'asc' | 'desc' = 'asc'
}
