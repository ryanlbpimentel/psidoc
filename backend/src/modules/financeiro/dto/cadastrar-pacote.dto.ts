import { Type } from 'class-transformer'
import { IsInt, IsNumber, IsString, MaxLength, Min, MinLength } from 'class-validator'

export class CadastrarPacoteDto {
    @IsString()
    @MinLength(1)
    @MaxLength(100)
    nome: string

    @Type(() => Number)
    @IsInt()
    @Min(1)
    quantidade_sessoes: number

    @Type(() => Number)
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    valor_total: number
}
