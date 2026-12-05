import { Controller, Get, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Role } from '@prisma/client'
import { CurrentUser } from '@common/auth/auth.decorator'
import { JwtAuthGuard, type JwtPayload } from '@common/auth/auth.guard'
import { ExigirNivel } from '@common/role/role.decorator'
import { RoleGuard } from '@common/role/role.guard'
import { DashboardService } from './dashboard.service'

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RoleGuard)
@ExigirNivel(Role.PSICOLOGO)
@Controller('dashboard')
export class DashboardController {
    constructor(private readonly dashboardService: DashboardService) {}

    @Get('resumo')
    @ApiOperation({ summary: 'Consulta indicadores e distribuição semanal dos atendimentos do psicólogo' })
    resumo(@CurrentUser() usuario: JwtPayload) {
        return this.dashboardService.resumo(usuario.id_usuario)
    }
}
