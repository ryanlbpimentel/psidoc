import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Role } from '@prisma/client'
import { CurrentUser } from '@common/auth/auth.decorator'
import { JwtAuthGuard, type JwtPayload } from '@common/auth/auth.guard'
import { ExigirNivel } from '@common/role/role.decorator'
import { RoleGuard } from '@common/role/role.guard'
import { CadastrarPacoteDto } from './dto/cadastrar-pacote.dto'
import { AlterarValorPacoteDto } from './dto/alterar-valor-pacote.dto'
import { AtribuirPacoteDto } from './dto/atribuir-pacote.dto'
import { ConsultarFaturamentoDto, ConsultarPagamentosDto } from './dto/consultar-financeiro.dto'
import { RegistrarPagamentoDto } from './dto/registrar-pagamento.dto'
import { RegistrarParcelaDto } from './dto/registrar-parcela.dto'
import { FinanceiroService } from './financeiro.service'
import { ConsultarPendenciasDto } from './dto/consultar-pendencias.dto'

@ApiTags('Financeiro')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RoleGuard)
@ExigirNivel(Role.PSICOLOGO)
@Controller('financeiro')
export class FinanceiroController {
    constructor(private readonly financeiroService: FinanceiroService) {}

    @Get('pendencias')
    @ApiOperation({ summary: 'Lista cobranças vencidas ou em aberto, com filtros, agrupamento e paginação' })
    pendencias(@CurrentUser() usuario: JwtPayload, @Query() dto: ConsultarPendenciasDto) {
        return this.financeiroService.pendencias(usuario.id_usuario, dto)
    }

    @Get('pagamentos')
    @ApiOperation({ summary: 'Lista pagamentos e consultas de um paciente do psicólogo' })
    pagamentos(@CurrentUser() usuario: JwtPayload, @Query() dto: ConsultarPagamentosDto) {
        return this.financeiroService.pagamentos(usuario.id_usuario, dto.id_paciente)
    }

    @Patch('pagamentos/:id_consulta')
    @ApiOperation({ summary: 'Registra ou atualiza o status de pagamento de uma consulta' })
    registrarPagamento(@CurrentUser() usuario: JwtPayload, @Param('id_consulta', ParseIntPipe) id: number, @Body() dto: RegistrarPagamentoDto) {
        return this.financeiroService.registrarPagamento(usuario.id_usuario, id, dto)
    }

    @Get('pagamentos/sessao/:id')
    @ApiOperation({ summary: 'Consulta o pagamento e as parcelas de uma sessão' })
    pagamentoSessao(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.financeiroService.pagamentoSessao(usuario.id_usuario, id)
    }

    @Patch('pagamentos/:id/parcelas/:id_parcela')
    @ApiOperation({ summary: 'Registra ou reverte o recebimento de uma parcela da sessão' })
    registrarParcelaSessao(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number, @Param('id_parcela', ParseIntPipe) idParcela: number, @Body() dto: RegistrarParcelaDto) {
        return this.financeiroService.registrarParcelaSessao(usuario.id_usuario, id, idParcela, dto)
    }

    @Patch('parcelas/:id')
    @ApiOperation({ summary: 'Registra o recebimento de uma parcela de pacote' })
    registrarParcela(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number, @Body() dto: RegistrarParcelaDto) {
        return this.financeiroService.registrarParcela(usuario.id_usuario, id, dto)
    }

    @Get('faturamento')
    @ApiOperation({ summary: 'Consulta os recebimentos de sessões em um mês' })
    faturamento(@CurrentUser() usuario: JwtPayload, @Query() dto: ConsultarFaturamentoDto) {
        return this.financeiroService.faturamento(usuario.id_usuario, dto.mes)
    }

    @Get('pacotes')
    @ApiOperation({ summary: 'Lista os pacotes de sessões cadastrados' })
    pacotes() {
        return this.financeiroService.pacotes()
    }

    @Post('pacotes')
    @ApiOperation({ summary: 'Cadastra um pacote de sessões' })
    cadastrarPacote(@Body() dto: CadastrarPacoteDto) {
        return this.financeiroService.cadastrarPacote(dto)
    }

    @Post('pacotes/atribuir')
    @ApiOperation({ summary: 'Atribui um pacote a um paciente e gera as parcelas' })
    atribuirPacote(@CurrentUser() usuario: JwtPayload, @Body() dto: AtribuirPacoteDto) {
        return this.financeiroService.atribuirPacote(usuario.id_usuario, dto)
    }

    @Patch('pacotes/atribuicao/:id/valor')
    @ApiOperation({ summary: 'Altera o valor do pacote atribuído e redistribui as parcelas pendentes' })
    alterarValorPacote(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number, @Body() dto: AlterarValorPacoteDto) {
        return this.financeiroService.alterarValorPacote(usuario.id_usuario, id, dto)
    }

    @Delete('pacotes/atribuicao/:id')
    @ApiOperation({ summary: 'Desatribui um pacote e exclui suas consultas e parcelas' })
    desatribuirPacote(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.financeiroService.desatribuirPacote(usuario.id_usuario, id)
    }

    @Delete('pacotes/:id')
    @ApiOperation({ summary: 'Exclui um pacote, suas atribuições, consultas e parcelas' })
    excluirPacote(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.financeiroService.excluirPacote(usuario.id_usuario, id)
    }

    @Get('pacotes/paciente/:id')
    @ApiOperation({ summary: 'Lista os pacotes e parcelas de um paciente do psicólogo' })
    pacotesDoPaciente(@CurrentUser() usuario: JwtPayload, @Param('id', ParseIntPipe) id: number) {
        return this.financeiroService.pacotesDoPaciente(usuario.id_usuario, id)
    }
}
