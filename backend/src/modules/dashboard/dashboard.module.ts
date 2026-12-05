import { Module } from '@nestjs/common'
import { PrismaModule } from '@common/prisma/prisma.module'
import { JwtAuthGuard } from '@common/auth/auth.guard'
import { RoleGuard } from '@common/role/role.guard'
import { UserModule } from '@modules/usuario/usuario.module'
import { DashboardController } from './dashboard.controller'
import { DashboardService } from './dashboard.service'

@Module({
    imports: [PrismaModule, UserModule],
    controllers: [DashboardController],
    providers: [DashboardService, JwtAuthGuard, RoleGuard],
})
export class DashboardModule {}
