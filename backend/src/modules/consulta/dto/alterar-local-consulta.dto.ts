import { Transform } from 'class-transformer'
import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export class AlterarLocalConsultaDto {
    @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
    @IsString()
    @IsNotEmpty({ message: 'O local da sessão é obrigatório.' })
    @MaxLength(255, { message: 'O local deve ter no máximo 255 caracteres.' })
    local: string
}
