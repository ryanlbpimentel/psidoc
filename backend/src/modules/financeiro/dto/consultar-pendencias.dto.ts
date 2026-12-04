import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator'
import { PaginationDto } from '@common/pagination/pagination.dto'

export class ConsultarPendenciasDto extends PaginationDto {
    @ApiPropertyOptional({ description: 'Vencidas ou todas as cobranças em aberto, incluindo futuras', enum: ['VENCIDAS', 'EM_ABERTO'], default: 'VENCIDAS' })
    @IsOptional()
    @IsIn(['VENCIDAS', 'EM_ABERTO'])
    situacao: 'VENCIDAS' | 'EM_ABERTO' = 'VENCIDAS'

    @ApiPropertyOptional({ description: 'Busca pelo nome do paciente', maxLength: 100 })
    @Transform(({ value }) => typeof value === 'string' ? value.trim() || undefined : value)
    @IsOptional()
    @IsString()
    @MaxLength(100)
    busca?: string

    @ApiPropertyOptional({ description: 'Identificador do paciente' })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    id_paciente?: number

    @ApiPropertyOptional({ description: 'Origem da cobrança', enum: ['SESSAO', 'PARCELA_SESSAO', 'PARCELA_PACOTE'] })
    @IsOptional()
    @IsIn(['SESSAO', 'PARCELA_SESSAO', 'PARCELA_PACOTE'])
    tipo?: 'SESSAO' | 'PARCELA_SESSAO' | 'PARCELA_PACOTE'
}
