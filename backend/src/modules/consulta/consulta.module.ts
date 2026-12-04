import { Module } from '@nestjs/common'
import { MensagemModule } from '@common/mensagem/mensagem.module'
import { UserModule } from '@modules/usuario/usuario.module'
import { ConsultaController } from './consulta.controller'
import { ConsultaService } from './consulta.service'
import { LembreteService } from './lembrete.service'
import { LembreteScheduler } from './lembrete.scheduler'
import { FinanceiroModule } from '../financeiro/financeiro.module'

@Module({
    imports: [UserModule, MensagemModule, FinanceiroModule],
    controllers: [ConsultaController],
    providers: [ConsultaService, LembreteService, LembreteScheduler],
})
export class ConsultaModule { }
