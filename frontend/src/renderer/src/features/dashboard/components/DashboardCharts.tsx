import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { fromYmd, fmtYmdBr } from '@/features/agenda/lib/time'
import type { Faturamento } from '@/features/financeiro/types'
import { formatBRL } from '@/shared/lib/format'
import type { DashboardResumo } from '../types'

export function WeeklyActivity({
  days,
  today
}: {
  days: DashboardResumo['semana']
  today: string
}): ReactElement {
  const maximum = Math.max(1, ...days.map((day) => day.total))
  const total = days.reduce((sum, day) => sum + day.total, 0)
  return (
    <figure aria-label="Agendamentos da semana atual">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lead font-semibold text-ink">Sua semana</h2>
        <span className="text-caption text-muted">
          {total} {total === 1 ? 'sessão' : 'sessões'}
        </span>
      </figcaption>
      <p className="mt-1 text-caption text-muted">
        Distribuição pelo dia agendado, de segunda a domingo.
      </p>
      <ul className="mt-5 grid grid-cols-7 gap-2">
        {days.map((day) => (
          <li
            key={day.data}
            className="text-center"
            aria-label={`${fmtYmdBr(day.data)}: ${day.total} agendamentos, ${day.finalizadas} finalizados`}
          >
            <div className="flex h-[110px] flex-col justify-end gap-1" aria-hidden>
              <span className="text-caption font-semibold text-ink">{day.total}</span>
              <div
                className="relative mx-auto w-full max-w-10 overflow-hidden rounded-t-md bg-brand-100"
                style={{ height: (day.total / maximum) * 88 }}
              >
                <div
                  className="absolute bottom-0 w-full bg-brand-700"
                  style={{ height: day.total ? (day.finalizadas / day.total) * 100 + '%' : 0 }}
                />
              </div>
            </div>
            <p
              className={`border-t border-line pt-2 text-caption ${day.data === today ? 'font-bold text-brand-700' : 'text-muted'}`}
            >
              {fromYmd(day.data).toLocaleDateString('pt-BR', { weekday: 'short' })}
            </p>
            <p className="text-[11px] text-muted">{fromYmd(day.data).getDate()}</p>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-caption">
        <p className="flex items-center gap-2 text-muted">
          <span className="size-2.5 rounded bg-brand-100" aria-hidden /> Agendamentos{' '}
          <span className="ml-1 size-2.5 rounded bg-brand-700" aria-hidden /> Finalizados
        </p>
        <Link to="/agenda" className="font-semibold text-brand-700 hover:underline">
          Ver agenda
        </Link>
      </div>
    </figure>
  )
}

export function RevenueComposition({ revenue }: { revenue: Faturamento }): ReactElement {
  const sessions = revenue.recebimentos
    .filter((receipt) => receipt.tipo === 'SESSAO')
    .reduce((sum, receipt) => sum + Math.round(receipt.valor * 100), 0)
  const packages = revenue.recebimentos
    .filter((receipt) => receipt.tipo === 'PARCELA_PACOTE')
    .reduce((sum, receipt) => sum + Math.round(receipt.valor * 100), 0)
  const total = sessions + packages
  return (
    <figure aria-label="Composição dos recebimentos do mês">
      <figcaption className="text-body font-semibold text-ink">Origem dos recebimentos</figcaption>
      <dl className="mt-4 space-y-4">
        {[
          { label: 'Sessões', cents: sessions },
          { label: 'Parcelas de pacotes', cents: packages }
        ].map((source) => (
          <div key={source.label}>
            <div className="flex flex-wrap justify-between gap-2 text-caption">
              <dt className="text-muted">{source.label}</dt>
              <dd className="font-semibold text-ink">{formatBRL(source.cents / 100)}</dd>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
              <div
                className="h-full rounded-full bg-brand-700"
                style={{ width: total ? `${(source.cents / total) * 100}%` : '0%' }}
              />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-caption text-muted">
        {total
          ? 'Considera apenas valores recebidos. Parcelas futuras ficam fora deste total.'
          : 'Nenhum recebimento registrado neste mês.'}
      </p>
    </figure>
  )
}
