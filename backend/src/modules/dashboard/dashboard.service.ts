import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { PrismaService } from '@common/prisma/prisma.service'

export interface ResumoDashboard {
    hoje: string
    mes: string
    inicio_dia: string
    fim_dia: string
    pacientes_ativos: number
    sessoes_hoje: number
    finalizadas_hoje: number
    finalizadas_mes: number
    minutos_realizados_mes: number
    lembretes_com_problema: number
    semana: { data: string; total: number; finalizadas: number }[]
}

@Injectable()
export class DashboardService {
    constructor(private readonly prisma: PrismaService) {}

    async resumo(idPsicologo: number, agora = new Date()) {
        const [resumo] = await this.prisma.$queryRaw<ResumoDashboard[]>(Prisma.sql`
            WITH referencia AS (
                SELECT ${agora.toISOString()}::timestamptz AT TIME ZONE 'America/Sao_Paulo' AS local,
                       ${agora.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS agora
            ), limites AS (
                SELECT local::date AS hoje,
                       date_trunc('day', local) AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC' AS dia_inicio,
                       (date_trunc('day', local) + interval '1 day') AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC' AS dia_fim,
                       date_trunc('month', local) AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC' AS mes_inicio,
                       (date_trunc('month', local) + interval '1 month') AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC' AS mes_fim,
                       date_trunc('week', local)::date AS semana_inicio, agora
                FROM referencia
            ), consultas AS (
                SELECT c.inicio, c.status_sessao, c.iniciada_em, c.finalizada_em, c.pausa_acumulada_ms, c.status_lembrete, c.lembrete_tentado_em
                FROM consulta c JOIN paciente p ON p.id_paciente = c.id_paciente CROSS JOIN limites l
                WHERE c.id_psicologo = ${idPsicologo} AND p.id_psicologo = ${idPsicologo}
                  AND ((c.inicio >= (l.semana_inicio::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC')
                        AND c.inicio < ((l.semana_inicio + 7)::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC'))
                       OR (c.status_sessao = 'FINALIZADA' AND c.finalizada_em >= l.mes_inicio AND c.finalizada_em < l.mes_fim))
            ), dias AS (
                SELECT l.semana_inicio + n AS data FROM limites l CROSS JOIN generate_series(0, 6) AS n
            )
            SELECT to_char(l.hoje, 'YYYY-MM-DD') AS hoje, to_char(l.hoje, 'YYYY-MM') AS mes,
                   to_char(l.dia_inicio, 'YYYY-MM-DD"T"HH24:MI:SS".000Z"') AS inicio_dia,
                   to_char(l.dia_fim - interval '1 millisecond', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS fim_dia,
                   (SELECT count(*)::integer FROM paciente WHERE id_psicologo = ${idPsicologo} AND status = 'ATIVO') AS pacientes_ativos,
                   (SELECT count(*)::integer FROM consultas WHERE inicio >= l.dia_inicio AND inicio < l.dia_fim) AS sessoes_hoje,
                   (SELECT count(*)::integer FROM consultas WHERE inicio >= l.dia_inicio AND inicio < l.dia_fim AND status_sessao = 'FINALIZADA') AS finalizadas_hoje,
                   (SELECT count(*)::integer FROM consultas WHERE status_sessao = 'FINALIZADA' AND finalizada_em >= l.mes_inicio AND finalizada_em < l.mes_fim) AS finalizadas_mes,
                   (SELECT coalesce(sum(greatest(0, extract(epoch FROM (finalizada_em - iniciada_em)) * 1000 - pausa_acumulada_ms)) / 60000, 0)::double precision
                    FROM consultas WHERE status_sessao = 'FINALIZADA' AND iniciada_em IS NOT NULL AND finalizada_em >= l.mes_inicio AND finalizada_em < l.mes_fim) AS minutos_realizados_mes,
                   (SELECT count(*)::integer FROM consultas WHERE status_sessao = 'AGENDADA' AND inicio >= l.dia_inicio AND inicio < l.dia_fim
                       AND (status_lembrete = 'FALHOU' OR (status_lembrete = 'ENVIANDO' AND lembrete_tentado_em <= l.agora - interval '2 minutes'))) AS lembretes_com_problema,
                   (SELECT jsonb_agg(jsonb_build_object(
                       'data', to_char(d.data, 'YYYY-MM-DD'),
                       'total', (SELECT count(*)::integer FROM consultas c WHERE c.inicio >= (d.data::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC') AND c.inicio < ((d.data + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC')),
                       'finalizadas', (SELECT count(*)::integer FROM consultas c WHERE c.status_sessao = 'FINALIZADA' AND c.inicio >= (d.data::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC') AND c.inicio < ((d.data + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC'))
                   ) ORDER BY d.data) FROM dias d) AS semana
            FROM limites l
        `)
        return { ...resumo, atualizado_em: agora.toISOString() }
    }
}
