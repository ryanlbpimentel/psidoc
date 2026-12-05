import { Type } from 'class-transformer'
import { ArrayMinSize, IsArray, IsDateString, IsInt, IsNotEmpty, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator'

export class AtendimentoPrevistoDto {
    @IsDateString()
    inicio: string

    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    local: string
}

export class AtribuirPacoteDto {
    @Type(() => Number)
    @IsInt()
    @Min(1)
    id_paciente: number

    @Type(() => Number)
    @IsInt()
    @Min(1)
    id_pacote: number

    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(36)
    quantidade_parcelas: number

    @IsDateString()
    @Matches(/^\d{4}-\d{2}-\d{2}$/)
    primeiro_vencimento: string

    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => AtendimentoPrevistoDto)
    atendimentos: AtendimentoPrevistoDto[]
}
