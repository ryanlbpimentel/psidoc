import { api } from '@/core/http/api'
import type { DashboardResumo } from '../types'

export const dashboardService = {
  async resumo(signal?: AbortSignal): Promise<DashboardResumo> {
    const { data } = await api.get<DashboardResumo>('/dashboard/resumo', { signal })
    return data
  }
}
