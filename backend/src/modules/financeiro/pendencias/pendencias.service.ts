import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '@common/prisma/prisma.service'
import { extrairPaginacao, formatarPaginacao } from '@common/pagination/pagination.util'
import { ConsultarPendenciasDto } from '../dto/consultar-pendencias.dto'

export interface Pendencia {
    id: string
    tipo: 'SESSAO' | 'PARCELA_SESSAO' | 'PARCELA_PACOTE'
    id_consulta: number | null
    id_parcela: number | null
    numero_parcela: number | null
    paciente: { id: number; nome: string }
    descricao: string
    vencimento: string
    valor: number
    prevista: boolean
}

interface ResultadoPendencias {
    itens: Pendencia[]
    total: number
    pacientes: number
    valor_total: number
    valor_vencido: number
    valor_hoje: number
    valor_futuro: number
    valor_previsto: number
    agrupamento: 'MES' | 'SEMANA' | 'DIA'
}

@Injectable()
export class PendenciasService {
    constructor(private readonly prisma: PrismaService) {}

    async pendencias(idPsicologo: number, dto: ConsultarPendenciasDto, agora = new Date()) {
        const { skip, take, pagina, limite } = extrairPaginacao(dto)
        const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
        const somenteVencidas = dto.situacao !== 'EM_ABERTO'
        // A união, os totais e a página compartilham o snapshot de uma única consulta.
        const [resultado] = await this.prisma.$queryRaw<ResultadoPendencias[]>(Prisma.sql`
            WITH cobrancas AS (
                SELECT 'SESSAO'::text AS tipo, c.id_consulta AS id_origem,
                       c.id_consulta, NULL::integer AS id_parcela, NULL::integer AS numero_parcela,
                       p.id_paciente, p.nome AS nome_paciente, 'Sessão avulsa'::text AS descricao,
                       (c.inicio AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo')::date AS vencimento,
                       c.valor_cobrado AS valor, c.status_sessao <> 'FINALIZADA' AS prevista
                FROM consulta c
                JOIN paciente p ON p.id_paciente = c.id_paciente
                LEFT JOIN pagamento pg ON pg.id_consulta = c.id_consulta
                WHERE c.id_psicologo = ${idPsicologo} AND p.id_psicologo = ${idPsicologo}
                  AND c.id_pacote_paciente IS NULL AND c.valor_cobrado > 0
                  AND (pg.id_pagamento IS NULL OR pg.status_pagamento <> 'PAGA')
                  AND NOT EXISTS (SELECT 1 FROM parcela_sessao ps WHERE ps.id_pagamento = pg.id_pagamento)
                  AND (${somenteVencidas} = false OR c.status_sessao = 'FINALIZADA')
                UNION ALL
                SELECT 'PARCELA_SESSAO', ps.id_parcela_sessao, c.id_consulta, ps.id_parcela_sessao, ps.numero,
                       p.id_paciente, p.nome, 'Parcela ' || ps.numero || ' da sessão', ps.vencimento, ps.valor, c.status_sessao <> 'FINALIZADA'
                FROM parcela_sessao ps
                JOIN pagamento pg ON pg.id_pagamento = ps.id_pagamento
                JOIN consulta c ON c.id_consulta = pg.id_consulta
                JOIN paciente p ON p.id_paciente = c.id_paciente
                WHERE c.id_psicologo = ${idPsicologo} AND p.id_psicologo = ${idPsicologo}
                  AND c.id_pacote_paciente IS NULL AND ps.status = 'PENDENTE' AND ps.valor > 0
                  AND (${somenteVencidas} = false OR c.status_sessao = 'FINALIZADA')
                UNION ALL
                SELECT 'PARCELA_PACOTE', pa.id_parcela, NULL::integer, pa.id_parcela, pa.numero,
                       p.id_paciente, p.nome, pc.nome || ' · parcela ' || pa.numero, pa.vencimento, pa.valor, false
                FROM parcela pa
                JOIN pacote_paciente pp ON pp.id_pacote_paciente = pa.id_pacote_paciente
                JOIN pacote pc ON pc.id_pacote = pp.id_pacote
                JOIN paciente p ON p.id_paciente = pp.id_paciente
                WHERE p.id_psicologo = ${idPsicologo} AND pa.status = 'PENDENTE' AND pa.valor > 0
            ), filtradas AS (
                SELECT * FROM cobrancas
                WHERE (${somenteVencidas} = false OR vencimento < ${hoje}::date)
                  ${dto.id_paciente === undefined ? Prisma.empty : Prisma.sql`AND id_paciente = ${dto.id_paciente}`}
                  ${dto.tipo === undefined ? Prisma.empty : Prisma.sql`AND tipo = ${dto.tipo}`}
                  ${dto.busca ? Prisma.sql`AND strpos(lower(nome_paciente), lower(${dto.busca})) > 0` : Prisma.empty}
            ), pagina AS (
                SELECT * FROM filtradas ORDER BY vencimento, tipo, id_origem LIMIT ${take} OFFSET ${skip}
            )
            SELECT count(*)::integer AS total, count(DISTINCT id_paciente)::integer AS pacientes,
                   coalesce(sum(valor), 0)::double precision AS valor_total,
                   coalesce(sum(valor) FILTER (WHERE vencimento < ${hoje}::date AND NOT prevista), 0)::double precision AS valor_vencido,
                   coalesce(sum(valor) FILTER (WHERE vencimento = ${hoje}::date), 0)::double precision AS valor_hoje,
                   coalesce(sum(valor) FILTER (WHERE vencimento > ${hoje}::date), 0)::double precision AS valor_futuro,
                   coalesce(sum(valor) FILTER (WHERE prevista), 0)::double precision AS valor_previsto,
                   CASE WHEN min(date_trunc('month', vencimento)) <> max(date_trunc('month', vencimento)) THEN 'MES'
                        WHEN min(date_trunc('week', vencimento)) <> max(date_trunc('week', vencimento)) THEN 'SEMANA'
                        ELSE 'DIA' END AS agrupamento,
                   coalesce((SELECT jsonb_agg(jsonb_build_object(
                       'id', tipo || ':' || id_origem, 'tipo', tipo,
                       'id_consulta', id_consulta, 'id_parcela', id_parcela, 'numero_parcela', numero_parcela,
                       'paciente', jsonb_build_object('id', id_paciente, 'nome', nome_paciente),
                       'descricao', descricao, 'vencimento', to_char(vencimento, 'YYYY-MM-DD'), 'valor', valor, 'prevista', prevista
                   ) ORDER BY vencimento, tipo, id_origem) FROM pagina), '[]'::jsonb) AS itens
            FROM filtradas
        `)
        return {
            ...formatarPaginacao(resultado.itens, resultado.total, pagina, limite),
            hoje,
            agrupamento: resultado.agrupamento,
            resumo: {
                pacientes: resultado.pacientes,
                valor_total: resultado.valor_total,
                valor_vencido: resultado.valor_vencido,
                valor_hoje: resultado.valor_hoje,
                valor_futuro: resultado.valor_futuro,
                valor_previsto: resultado.valor_previsto,
            },
        }
    }
}
