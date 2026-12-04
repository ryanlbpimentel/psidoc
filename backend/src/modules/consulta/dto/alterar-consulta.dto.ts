import { IsDateString, IsNumber, IsOptional, Matches, Min } from 'class-validator'

export class AlterarConsultaDto {
    @IsDateString()
    @Matches(/T\d{2}:\d{2}/)
    inicio: string

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    valor_cobrado?: number
}
