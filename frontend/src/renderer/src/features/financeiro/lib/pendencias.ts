import type { AgrupamentoPendencias, PendenciaFinanceira } from '../types'

export const dataFinanceira = (data = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(data)

const dataCivil = (ymd: string): Date => new Date(`${ymd}T00:00:00.000Z`)

export function inicioSemanaFinanceira(ymd: string): string {
  const data = dataCivil(ymd)
  data.setUTCDate(data.getUTCDate() - ((data.getUTCDay() + 6) % 7))
  return data.toISOString().slice(0, 10)
}

export function agrupamentoPendencias(datas: string[]): AgrupamentoPendencias {
  if (new Set(datas.map((data) => data.slice(0, 7))).size > 1) return 'MES'
  if (new Set(datas.map(inicioSemanaFinanceira)).size > 1) return 'SEMANA'
  return 'DIA'
}

export function agruparPendencias(
  itens: PendenciaFinanceira[],
  agrupamento: AgrupamentoPendencias
): { chave: string; titulo: string; itens: PendenciaFinanceira[] }[] {
  const grupos = new Map<string, { chave: string; titulo: string; itens: PendenciaFinanceira[] }>()
  const formatar = (data: Date, options: Intl.DateTimeFormatOptions): string =>
    data.toLocaleDateString('pt-BR', { ...options, timeZone: 'UTC' })
  for (const item of itens) {
    const chave =
      agrupamento === 'MES'
        ? item.vencimento.slice(0, 7)
        : agrupamento === 'SEMANA'
          ? inicioSemanaFinanceira(item.vencimento)
          : item.vencimento
    let grupo = grupos.get(chave)
    if (!grupo) {
      const data = dataCivil(agrupamento === 'MES' ? `${chave}-01` : chave)
      let titulo: string
      if (agrupamento === 'MES') titulo = formatar(data, { month: 'long', year: 'numeric' })
      else if (agrupamento === 'SEMANA') {
        const fim = new Date(data)
        fim.setUTCDate(fim.getUTCDate() + 6)
        titulo = `Semana de ${formatar(data, { day: '2-digit', month: '2-digit' })} a ${formatar(fim, { day: '2-digit', month: '2-digit', year: 'numeric' })}`
      } else
        titulo = formatar(data, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
      grupo = { chave, titulo: titulo.charAt(0).toUpperCase() + titulo.slice(1), itens: [] }
      grupos.set(chave, grupo)
    }
    grupo.itens.push(item)
  }
  return Array.from(grupos.values())
}
