import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CirclePlus, RefreshCw, UserPlus } from 'lucide-react'
import { useAuth } from '@/core/auth/AuthContext'
import { Button } from '@/shared/components/ui/Button'
import { PageHeader } from '@/shared/components/PageHeader'
import { Notice } from '@/shared/components/ui/Notice'
import { formatBRL, greeting } from '@/shared/lib/format'
import { useNow } from '@/shared/hooks/useNow'
import { NewPatientDialog } from '@/features/patients/components/NewPatientDialog'
import { TodayAgenda } from '@/features/agenda/components/TodayAgenda'
import { NewConsultaDialog } from '@/features/agenda/components/NewConsultaDialog'
import { fmtDateBr, fmtTime, fmtYmdBr } from '@/features/agenda/lib/time'
import { useSessions } from '@/features/session/SessionProvider'
import { dataFinanceira } from '@/features/financeiro/lib/pendencias'
import { fmtMonth } from '@/features/financeiro/lib/format'
import { WeeklyActivity, RevenueComposition } from './components/DashboardCharts'
import { useDashboard } from './hooks/useDashboard'

const card = 'rounded-2xl border border-line bg-surface p-5'

export function DashboardPage(): ReactElement {
  const { user } = useAuth()
  const { sessions, revision, failed: sessionFailed, refresh } = useSessions()
  const now = useNow(60_000)
  const day = dataFinanceira(new Date(now))
  const [reload, setReload] = useState(0)
  const [newPatientOpen, setNewPatientOpen] = useState(false)
  const [newConsultaOpen, setNewConsultaOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const { resumo, atual, anterior, pendencias } = useDashboard(day, revision + ':' + reload)
  const update = (): void => setReload((value) => value + 1)
  useEffect(() => {
    const onFocus = (): void => setReload((value) => value + 1)
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])
  const summary = resumo.data
  const revenue = atual.data
  const pending = pendencias.data
  const minutes = Math.floor(summary?.minutos_realizados_mes ?? 0)
  const comparison = anterior.loading
    ? 'Carregando comparação…'
    : anterior.error
      ? 'Comparação indisponível'
      : anterior.data && revenue
        ? anterior.data.total > 0
          ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(
              ((revenue.total - anterior.data.total) / anterior.data.total) * 100
            ) + '% em relação ao mês anterior'
          : revenue.total > 0
            ? 'Mês anterior sem recebimentos'
            : 'Sem recebimentos nos dois meses'
        : ''
  const pendingCaption = pending
    ? pending.total + ' cobranças · ' + pending.resumo.pacientes + ' pacientes'
    : 'Somente valores vencidos'
  return (
    <div className="@container/page w-full">
      <PageHeader
        title="Painel"
        description={`${greeting(new Date(now))}${user?.name ? ', ' + user.name : ''}. Veja o resumo do seu dia.`}
        actions={
          <>
            <Button size="sm" variant="ghost" onClick={update} aria-label="Atualizar dashboard">
              <RefreshCw className="size-4" aria-hidden />
            </Button>
            <Button size="sm" onClick={() => setNewConsultaOpen(true)}>
              <CirclePlus className="size-4" aria-hidden /> Nova consulta
            </Button>
            <Button variant="outline" size="sm" onClick={() => setNewPatientOpen(true)}>
              <UserPlus className="size-4" aria-hidden /> Novo paciente
            </Button>
          </>
        }
      >
        <p className="mt-1 text-caption text-muted">
          {fmtYmdBr(day)} · {fmtMonth(day.slice(0, 7))}
        </p>
      </PageHeader>
      {notice && (
        <Notice tone="success" className="mt-4">
          {notice}{' '}
          <Link to="/agenda" className="font-semibold underline">
            Ver agenda
          </Link>
        </Notice>
      )}
      {sessionFailed && (
        <Notice tone="warning" className="mt-4">
          Não foi possível atualizar a sessão em andamento.{' '}
          <Link to="/sessao" className="font-semibold underline">
            Consultar sessão
          </Link>
        </Notice>
      )}
      {sessions[0] && (
        <Notice tone="info" className="mt-4">
          <span className="font-semibold">
            {sessions[0].status_sessao === 'PAUSADA' ? 'Sessão pausada' : 'Sessão em andamento'}:{' '}
            {sessions[0].paciente.nome}.
          </span>{' '}
          <Link to="/sessao" className="font-semibold underline">
            Continuar atendimento
          </Link>
        </Notice>
      )}
      <div className="mt-6 grid gap-4 @min-[440px]/page:grid-cols-2 @min-[900px]/page:grid-cols-4">
        <Metric
          label="Pacientes ativos"
          value={summary?.pacientes_ativos.toString()}
          detail="Acompanhamentos ativos"
          to="/pacientes"
          loading={resumo.loading}
          error={resumo.error}
          onRetry={update}
        />
        <Metric
          label="Sessões de hoje"
          value={summary?.sessoes_hoje.toString()}
          detail={
            summary
              ? summary.finalizadas_hoje + ' finalizadas · pelo dia agendado'
              : 'Pelo dia agendado'
          }
          to="/agenda"
          loading={resumo.loading}
          error={resumo.error}
          onRetry={update}
        />
        <Metric
          label="Recebido no mês"
          value={revenue ? formatBRL(revenue.total) : undefined}
          detail={comparison}
          to="/financeiro/faturamento"
          loading={atual.loading}
          error={atual.error}
          onRetry={update}
        />
        <Metric
          label="A receber em atraso"
          value={pending ? formatBRL(pending.resumo.valor_total) : undefined}
          detail={pendingCaption}
          to="/financeiro"
          loading={pendencias.loading}
          error={pendencias.error}
          onRetry={update}
        />
      </div>
      <div className="mt-5 grid items-start gap-5 @min-[900px]/page:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="min-w-0 space-y-5">
          <section className={card} aria-labelledby="agenda-title">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="agenda-title" className="text-lead font-semibold text-ink">
                Agenda de hoje
              </h2>
              <Link
                to="/agenda"
                className="text-caption font-semibold text-brand-700 hover:underline"
              >
                Abrir calendário
              </Link>
            </div>
            {summary && summary.lembretes_com_problema > 0 && (
              <Notice tone="warning" className="mb-3">
                {summary.lembretes_com_problema}{' '}
                {summary.lembretes_com_problema === 1 ? 'lembrete precisa' : 'lembretes precisam'}{' '}
                de atenção. Abra os detalhes da sessão para reenviar ou copiar.
              </Notice>
            )}
            <TodayAgenda
              period={summary ? { from: summary.inicio_dia, to: summary.fim_dia } : undefined}
              refreshKey={reload}
              onChanged={update}
            />
          </section>
          <section className={card}>
            <SectionState loading={resumo.loading} error={resumo.error} onRetry={update}>
              {summary && <WeeklyActivity days={summary.semana} today={day} />}
            </SectionState>
          </section>
          <section className={card} aria-labelledby="pending-title">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 id="pending-title" className="text-lead font-semibold text-ink">
                Cobranças vencidas
              </h2>
              <Link
                to="/financeiro"
                className="text-caption font-semibold text-brand-700 hover:underline"
              >
                Ver todas
              </Link>
            </div>
            <p className="mb-4 text-caption text-muted">
              As cinco mais antigas, incluindo parcelas e saldos parciais.
            </p>
            <SectionState loading={pendencias.loading} error={pendencias.error} onRetry={update}>
              {pending?.total === 0 ? (
                <p className="py-3 text-body text-muted">
                  Nenhuma cobrança vencida. Os pagamentos futuros continuam disponíveis no
                  Financeiro.
                </p>
              ) : (
                <ul className="@container/charges space-y-2.5">
                  {pending?.itens.map((item) => (
                    <li
                      key={item.id}
                      className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-3 rounded-xl border border-line px-3 py-3 @min-[560px]/charges:grid-cols-[minmax(0,1fr)_128px_96px]"
                    >
                      <div className="col-span-2 min-w-0 @min-[560px]/charges:col-span-1">
                        <Link
                          to={'/pacientes/' + item.paciente.id + '/financeiro'}
                          className="text-body font-semibold text-ink hover:underline"
                        >
                          {item.paciente.nome}
                        </Link>
                        <p className="mt-0.5 text-caption text-muted">
                          {item.descricao} · {fmtYmdBr(item.vencimento)}
                        </p>
                      </div>
                      <span className="text-right text-body font-bold whitespace-nowrap text-ink tabular-nums">{formatBRL(item.valor)}</span>
                      <Link
                        to={'/pacientes/' + item.paciente.id + '/financeiro'}
                        className="text-center text-caption font-semibold whitespace-nowrap text-brand-700 hover:underline"
                      >
                        Ver cobrança
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </SectionState>
          </section>
        </div>
        <div className="grid min-w-0 gap-5 @min-[600px]/page:grid-cols-2 @min-[900px]/page:grid-cols-1">
          <section className={card} aria-labelledby="summary-title">
            <h2 id="summary-title" className="text-body font-semibold text-ink">
              Atendimentos no mês
            </h2>
            <p className="mt-1 text-caption text-muted">{fmtMonth(day.slice(0, 7))}</p>
            <SectionState loading={resumo.loading} error={resumo.error} onRetry={update}>
              {summary && (
                <dl className="mt-4 space-y-4">
                  <div>
                    <dt className="text-caption text-muted">Sessões finalizadas</dt>
                    <dd className="mt-1 text-title font-bold text-ink">
                      {summary.finalizadas_mes}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Tempo efetivamente realizado</dt>
                    <dd className="mt-1 text-lead font-bold text-ink">
                      {Math.floor(minutes / 60)}h {String(minutes % 60).padStart(2, '0')}min
                    </dd>
                  </div>
                </dl>
              )}
              <p className="mt-4 text-caption text-muted">
                Pela data de finalização. O tempo considera início e fim reais e desconta as pausas
                registradas.
              </p>
            </SectionState>
          </section>
          <section className={card}>
            <SectionState loading={atual.loading} error={atual.error} onRetry={update}>
              {revenue && <RevenueComposition revenue={revenue} />}
            </SectionState>
            <Link
              to="/financeiro/faturamento"
              className="mt-4 inline-block text-caption font-semibold text-brand-700 hover:underline"
            >
              Consultar recebimentos
            </Link>
          </section>
        </div>
      </div>
      <NewConsultaDialog
        open={newConsultaOpen}
        defaultDate={day}
        defaultTime="09:00"
        onClose={() => setNewConsultaOpen(false)}
        onCreated={(consulta) => {
          setNotice(
            'Consulta agendada para ' +
              fmtDateBr(consulta.inicio_agendado) +
              ' às ' +
              fmtTime(consulta.inicio_agendado) +
              '.'
          )
          update()
          void refresh()
        }}
      />
      <NewPatientDialog open={newPatientOpen} onClose={() => setNewPatientOpen(false)} />
    </div>
  )
}

function Metric({
  label,
  value,
  detail,
  to,
  loading,
  error,
  onRetry
}: {
  label: string
  value?: string
  detail: string
  to: string
  loading: boolean
  error?: string
  onRetry: () => void
}): ReactElement {
  return (
    <section className={card} aria-label={label} aria-busy={loading}>
      <Link
        to={to}
        className="text-caption font-medium text-muted hover:text-brand-700 hover:underline"
      >
        {label}
      </Link>
      <p className="mt-2 text-[26px] leading-tight font-bold text-ink tabular-nums">
        {loading ? '…' : error ? '—' : value}
      </p>
      {error ? (
        <div className="mt-2">
          <p role="alert" className="text-caption text-danger">
            Não foi possível consultar.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 cursor-pointer text-caption font-semibold text-brand-700 hover:underline"
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <p className="mt-2 text-caption text-muted">{loading ? 'Carregando…' : detail}</p>
      )}
    </section>
  )
}

function SectionState({
  loading,
  error,
  onRetry,
  children
}: {
  loading: boolean
  error?: string
  onRetry: () => void
  children: ReactNode
}): ReactElement {
  if (loading)
    return (
      <div role="status" className="h-[100px] animate-pulse rounded-xl bg-slate-100/70">
        <span className="sr-only">Carregando indicadores…</span>
      </div>
    )
  if (error)
    return (
      <div role="alert">
        <p className="text-body text-muted">Não foi possível consultar esta seção.</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          Tentar novamente
        </Button>
      </div>
    )
  return <>{children}</>
}
