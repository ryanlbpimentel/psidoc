import { useCallback, useEffect, useState } from 'react'
import { getErrorMessage } from '@/core/http/errors'
import { financeiroService } from '@/features/financeiro/services/financeiro.service'
import type { Faturamento, PaginaPendencias } from '@/features/financeiro/types'
import { dashboardService } from '../services/dashboard.service'
import type { DashboardResumo, DashboardResource } from '../types'

function useResource<T>(
  key: string,
  request: (signal: AbortSignal) => Promise<T>
): DashboardResource<T> {
  const [result, setResult] = useState<{ key: string; data?: T; error?: string } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    request(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, error: getErrorMessage(error) })
      })
    return () => controller.abort()
  }, [key, request])
  return result?.key === key
    ? { loading: false, data: result.data, error: result.error }
    : { loading: true }
}

export function useDashboard(
  day: string,
  revision: string
): {
  resumo: DashboardResource<DashboardResumo>
  atual: DashboardResource<Faturamento>
  anterior: DashboardResource<Faturamento>
  pendencias: DashboardResource<PaginaPendencias>
} {
  const month = day.slice(0, 7)
  const [year, number] = month.split('-').map(Number)
  const previous = new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7)
  const resumo = useCallback((signal: AbortSignal) => dashboardService.resumo(signal), [])
  const atual = useCallback(
    (signal: AbortSignal) => financeiroService.faturamento(month, signal),
    [month]
  )
  const anterior = useCallback(
    (signal: AbortSignal) => financeiroService.faturamento(previous, signal),
    [previous]
  )
  const pendencias = useCallback(
    (signal: AbortSignal) =>
      financeiroService.pendencias({ situacao: 'VENCIDAS', pagina: 1, limite: 5 }, signal),
    []
  )
  const key = `${day}:${revision}`
  return {
    resumo: useResource(key, resumo),
    atual: useResource(`${key}:${month}`, atual),
    anterior: useResource(`${key}:${previous}`, anterior),
    pendencias: useResource(key, pendencias)
  }
}
