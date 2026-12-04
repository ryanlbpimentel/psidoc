import { Module } from '@nestjs/common'
import { PrismaModule } from '@common/prisma/prisma.module'
import { JwtAuthGuard } from '@common/auth/auth.guard'
import { RoleGuard } from '@common/role/role.guard'
import { UserModule } from '@modules/usuario/usuario.module'
import { FinanceiroController } from './financeiro.controller'
import { FinanceiroService } from './financeiro.service'
import { PagamentoService } from './pagamentos/pagamento.service'
import { FaturamentoService } from './faturamento/faturamento.service'
import { PacoteService } from './pacotes/pacote.service'
import { PendenciasService } from './pendencias/pendencias.service'

@Module({
    imports: [PrismaModule, UserModule],
    controllers: [FinanceiroController],
    providers: [FinanceiroService, PagamentoService, FaturamentoService, PacoteService, PendenciasService, JwtAuthGuard, RoleGuard],
    exports: [PagamentoService],
})
export class FinanceiroModule { }
