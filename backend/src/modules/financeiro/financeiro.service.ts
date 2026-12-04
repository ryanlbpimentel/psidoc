import { Injectable } from '@nestjs/common'
import { CadastrarPacoteDto } from './dto/cadastrar-pacote.dto'
import { AlterarValorPacoteDto } from './dto/alterar-valor-pacote.dto'
import { RegistrarPagamentoDto } from './dto/registrar-pagamento.dto'
import { AtribuirPacoteDto } from './dto/atribuir-pacote.dto'
import { RegistrarParcelaDto } from './dto/registrar-parcela.dto'
import { PagamentoService } from './pagamentos/pagamento.service'
import { FaturamentoService } from './faturamento/faturamento.service'
import { PacoteService } from './pacotes/pacote.service'
import { ConsultarPendenciasDto } from './dto/consultar-pendencias.dto'
import { PendenciasService } from './pendencias/pendencias.service'

// Facade: ponto único de entrada do módulo; o controller não conhece os services internos.
@Injectable()
export class FinanceiroService {
    constructor(
        private readonly pagamentoService: PagamentoService,
        private readonly faturamentoService: FaturamentoService,
        private readonly pacoteService: PacoteService,
        private readonly pendenciasService: PendenciasService,
    ) { }

    pagamentos(idPsicologo: number, idPaciente: number) {
        return this.pagamentoService.pagamentos(idPsicologo, idPaciente)
    }

    pendencias(idPsicologo: number, dto: ConsultarPendenciasDto) {
        return this.pendenciasService.pendencias(idPsicologo, dto)
    }

    pagamentoSessao(idPsicologo: number, idConsulta: number) {
        return this.pagamentoService.pagamentoSessao(idPsicologo, idConsulta)
    }

    registrarParcelaSessao(idPsicologo: number, idConsulta: number, idParcela: number, dto: RegistrarParcelaDto) {
        return this.pagamentoService.registrarParcelaSessao(idPsicologo, idConsulta, idParcela, dto)
    }

    registrarPagamento(idPsicologo: number, idConsulta: number, dto: RegistrarPagamentoDto) {
        return this.pagamentoService.registrarPagamento(idPsicologo, idConsulta, dto)
    }

    registrarParcela(idPsicologo: number, idParcela: number, dto: RegistrarParcelaDto) {
        return this.pagamentoService.registrarParcela(idPsicologo, idParcela, dto)
    }

    faturamento(idPsicologo: number, mes: string) {
        return this.faturamentoService.faturamento(idPsicologo, mes)
    }

    pacotes() {
        return this.pacoteService.pacotes()
    }

    cadastrarPacote(dto: CadastrarPacoteDto) {
        return this.pacoteService.cadastrarPacote(dto)
    }

    atribuirPacote(idPsicologo: number, dto: AtribuirPacoteDto) {
        return this.pacoteService.atribuirPacote(idPsicologo, dto)
    }

    alterarValorPacote(idPsicologo: number, idAtribuicao: number, dto: AlterarValorPacoteDto) {
        return this.pacoteService.alterarValorPacote(idPsicologo, idAtribuicao, dto)
    }

    desatribuirPacote(idPsicologo: number, idAtribuicao: number) {
        return this.pacoteService.desatribuirPacote(idPsicologo, idAtribuicao)
    }

    excluirPacote(idPsicologo: number, idPacote: number) {
        return this.pacoteService.excluirPacote(idPsicologo, idPacote)
    }

    pacotesDoPaciente(idPsicologo: number, idPaciente: number) {
        return this.pacoteService.pacotesDoPaciente(idPsicologo, idPaciente)
    }
}
