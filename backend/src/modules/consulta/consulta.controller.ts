import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { Role } from '@prisma/client'
import { CurrentUser } from '@common/auth/auth.decorator'
import { JwtAuthGuard } from '@common/auth/auth.guard'
import type { JwtPayload } from '@common/auth/auth.guard'
import { ExigirNivel } from '@common/role/role.decorator'
import { RoleGuard } from '@common/role/role.guard'
import { ConsultaService } from './consulta.service'
import { AgendarConsultaDto } from './dto/agendar-consulta.dto'
import { ConsultarAgendaDto } from './dto/consultar-agenda.dto'
import { EnviarLembreteDto } from './dto/enviar-lembrete.dto'
import { AlterarConsultaDto } from './dto/alterar-consulta.dto'
import { AlterarLocalConsultaDto } from './dto/alterar-local-consulta.dto'
import { FinalizarConsultaDto } from './dto/finalizar-consulta.dto'

@ApiTags('Consultas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RoleGuard)
@ExigirNivel(Role.PSICOLOGO)
@Controller('consulta')
export class ConsultaController {
    constructor(private readonly consultaService: ConsultaService) { }

    @Post('agendar')
    @ApiOperation({ summary: 'Agenda uma consulta com duração informada para um paciente do psicólogo' })
    @ApiResponse({ status: HttpStatus.CREATED, description: 'Consulta agendada com sucesso.' })
    @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Dados de validação inválidos.' })
    @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Paciente não encontrado.' })
    @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Já existe uma consulta neste horário.' })
    agendarConsulta(
        @CurrentUser() usuario: JwtPayload,
        @Body() dto: AgendarConsultaDto,
    ) {
        return this.consultaService.agendarConsulta(usuario.id_usuario, dto)
    }

    @Get()
    @ApiOperation({ summary: 'Lista as consultas do psicólogo por data e horário, com filtro opcional por período' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Consultas retornadas (lista vazia se não houver nenhuma).' })
    @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Período inválido.' })
    consultarAgenda(
        @CurrentUser() usuario: JwtPayload,
        @Query() dto: ConsultarAgendaDto,
    ) {
        return this.consultaService.consultarAgenda(usuario.id_usuario, dto)
    }

    @Post(':id/lembrete')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Envia por WhatsApp ou SMS o lembrete da consulta ao telefone do paciente' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Lembrete enviado com sucesso.' })
    @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Canal inválido ou paciente sem telefone cadastrado.' })
    @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Consulta não encontrada.' })
    @ApiResponse({ status: HttpStatus.BAD_GATEWAY, description: 'Falha no envio pelo provedor de mensagens.' })
    enviarLembrete(
        @CurrentUser() usuario: JwtPayload,
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: EnviarLembreteDto,
    ) {
        return this.consultaService.enviarLembrete(usuario.id_usuario, id, dto)
    }

    @Get('em-andamento')
    @ApiOperation({ summary: 'Lista a sessão aberta, inclusive pausada ou com tempo esgotado, até a finalização manual' })
    @ApiResponse({
        status: HttpStatus.OK,
        description: 'Sessão aberta (lista vazia se não houver nenhuma). "alertar" é true quando não pausada e restam 10 minutos ou menos.',
    })
    consultarEmAndamento(@CurrentUser() usuario: JwtPayload) {
        return this.consultaService.consultarEmAndamento(usuario.id_usuario)
    }

    @Patch(':id/estender')
    @ApiOperation({ summary: 'Estende em 10 minutos a consulta em andamento (uma vez só)' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Consulta estendida com sucesso.' })
    @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Consulta fora de andamento ou já estendida.' })
    @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Consulta não encontrada.' })
    estenderConsulta(
        @CurrentUser() usuario: JwtPayload,
        @Param('id', ParseIntPipe) id: number,
    ) {
        return this.consultaService.estenderConsulta(usuario.id_usuario, id)
    }

    @Patch(':id/finalizar')
    @ApiOperation({ summary: 'Finaliza manualmente uma sessão aberta, inclusive pausada ou com tempo esgotado' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Consulta finalizada.' })
    @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Consulta fora de andamento.' })
    @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Consulta não encontrada.' })
    finalizarConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number, @Body() dto: FinalizarConsultaDto) {
        return this.consultaService.finalizarConsulta(usuario.id_usuario, id, dto)
    }

    @Patch(':id/iniciar')
    @ApiOperation({ summary: 'Inicia a sessão agora, desde que não exista outra sessão aberta' })
    iniciarConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.consultaService.iniciarConsulta(usuario.id_usuario, id)
    }

    @Patch(':id/pausar')
    @ApiOperation({ summary: 'Pausa a contagem sem liberar o profissional' })
    pausarConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.consultaService.pausarConsulta(usuario.id_usuario, id)
    }

    @Patch(':id/retomar')
    @ApiOperation({ summary: 'Retoma a sessão e acrescenta a pausa à previsão de término' })
    retomarConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.consultaService.retomarConsulta(usuario.id_usuario, id)
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Exclui uma consulta e seu pagamento' })
    excluirConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.consultaService.excluirConsulta(usuario.id_usuario, id)
    }

    @Patch(':id/remarcar')
    @ApiOperation({ summary: 'Altera data, horário, duração e local de uma consulta ainda não iniciada' })
    remarcarConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number, @Body() dto: AlterarConsultaDto) {
        return this.consultaService.remarcarConsulta(usuario.id_usuario, id, dto)
    }

    @Patch(':id/local')
    @ApiOperation({ summary: 'Altera o local de uma sessão agendada ou finalizada' })
    @ApiResponse({ status: HttpStatus.OK, description: 'Local atualizado.' })
    @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Local inválido ou sessão aberta.' })
    @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Consulta não encontrada.' })
    alterarLocalConsulta(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number, @Body() dto: AlterarLocalConsultaDto) {
        return this.consultaService.alterarLocalConsulta(usuario.id_usuario, id, dto)
    }
}
