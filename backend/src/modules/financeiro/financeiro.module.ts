import { Module } from '@nestjs/common'
import { PrismaModule } from '@common/prisma/prisma.module'
import { JwtAuthGuard } from '@common/auth/auth.guard'
import { RoleGuard } from '@common/role/role.guard'
import { UserModule } from '@modules/usuario/usuario.module'
import { FinanceiroController } from './financeiro.controller'
import { FinanceiroService } from './financeiro.service'

@Module({
    imports: [PrismaModule, UserModule],
    controllers: [FinanceiroController],
    providers: [FinanceiroService, JwtAuthGuard, RoleGuard],
})
export class FinanceiroModule {}
