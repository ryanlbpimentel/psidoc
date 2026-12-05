/** Regras puras de tempo; os horários agendados nunca são sobrescritos. */
export interface SessaoTemporal {
    id_consulta: number
    inicio: Date
    fim: Date
    status_sessao: 'AGENDADA' | 'EM_ANDAMENTO' | 'PAUSADA' | 'FINALIZADA'
    iniciada_em: Date | null
    pausada_em: Date | null
    finalizada_em: Date | null
    pausa_acumulada_ms: number
    extensao_minutos: number
}

export function duracaoAtiva(consulta: SessaoTemporal): number {
    return consulta.fim.getTime() - consulta.inicio.getTime() + consulta.extensao_minutos * 60_000
}

export function tempoRestante(consulta: SessaoTemporal, agora: number): number {
    if (!consulta.iniciada_em) return duracaoAtiva(consulta)
    const referencia = consulta.finalizada_em?.getTime() ?? consulta.pausada_em?.getTime() ?? agora
    return Math.max(0, duracaoAtiva(consulta) - (referencia - consulta.iniciada_em.getTime() - consulta.pausa_acumulada_ms))
}

export function projetarAgenda<T extends SessaoTemporal>(consultas: T[], agora: number) {
    let disponivel = -Infinity
    // A sessão efetivamente iniciada tem prioridade sobre horários planejados.
    const aberta = consultas.find((c) => c.status_sessao === 'EM_ANDAMENTO' || c.status_sessao === 'PAUSADA')
    if (aberta) disponivel = agora + tempoRestante(aberta, agora)

    return [...consultas].sort((a, b) => a.inicio.getTime() - b.inicio.getTime() || a.id_consulta - b.id_consulta).map((consulta) => {
        const restante = tempoRestante(consulta, agora)
        let inicio = consulta.iniciada_em?.getTime() ?? consulta.inicio.getTime()
        let fim: number
        if (consulta.status_sessao === 'FINALIZADA') {
            fim = consulta.finalizada_em?.getTime() ?? consulta.fim.getTime()
            disponivel = Math.max(disponivel, fim)
        } else if (consulta.status_sessao === 'AGENDADA') {
            inicio = Math.max(inicio, disponivel)
            fim = inicio + duracaoAtiva(consulta)
            disponivel = fim
        } else {
            fim = agora + restante
        }
        return {
            ...consulta,
            inicio_previsto: new Date(inicio),
            fim_previsto: new Date(fim),
            duracao_ativa_ms: duracaoAtiva(consulta),
            restante_ms: restante,
            minutos_restantes: Math.ceil(restante / 60_000),
            alertar: consulta.status_sessao === 'EM_ANDAMENTO' && restante <= 10 * 60_000,
        }
    })
}
