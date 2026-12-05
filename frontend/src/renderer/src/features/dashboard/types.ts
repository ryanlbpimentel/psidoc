export interface DashboardResumo {
  atualizado_em: string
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

export interface DashboardResource<T> {
  loading: boolean
  data?: T
  error?: string
}
