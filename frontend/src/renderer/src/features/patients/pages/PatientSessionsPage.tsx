import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { useOutletContext } from 'react-router-dom'
import { CalendarDays, ChevronDown, CloudOff, Funnel, History, RefreshCw } from 'lucide-react'
import { getErrorMessage } from '@/core/http/errors'
import { endOfDayIso, fmtDateBr, fmtRange, startOfDayIso } from '@/features/agenda/lib/time'
import { StateCard } from '@/shared/components/StateCard'
import { Pager } from '@/shared/components/Pager'
import { Button } from '@/shared/components/ui/Button'
import { Notice } from '@/shared/components/ui/Notice'
import { PickerField } from '@/shared/components/ui/PickerField'
import { formatDateTimeBr } from '@/shared/lib/date'
import { patientsService } from '../services/patients.service'
import type { Patient, PatientSession, PatientSessionsPage as SessionsPage } from '../types'
import type { PatientOutletContext } from './PatientShell'

interface Filters {
  from: string
  to: string
  search: string
  order: 'asc' | 'desc'
  pageSize: number
}

interface Result {
  key: string
  data?: SessionsPage
  error?: string
}

const DEFAULT_FILTERS: Filters = { from: '', to: '', search: '', order: 'asc', pageSize: 10 }

export function PatientSessionsPage(): ReactElement {
  const { patient } = useOutletContext<PatientOutletContext>()
  return <SessionHistory key={patient.id} patient={patient} />
}

function SessionHistory({ patient }: { patient: Patient }): ReactElement {
  const [draft, setDraft] = useState<Filters>(DEFAULT_FILTERS)
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [filterError, setFilterError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const requestKey = JSON.stringify([patient.id, filters, page, reload])

  useEffect(() => {
    const controller = new AbortController()
    patientsService.listSessions(patient.id, {
      data_inicio: filters.from ? startOfDayIso(filters.from) : undefined,
      data_fim: filters.to ? endOfDayIso(filters.to) : undefined,
      busca: filters.search || undefined,
      ordem: filters.order,
      pagina: page,
      limite: filters.pageSize,
    }, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        if (page > data.totalPages) {
          setPage(data.totalPages)
          return
        }
        setResult({ key: requestKey, data })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, error: getErrorMessage(error) })
      })
    return () => controller.abort()
  }, [patient.id, filters, page, requestKey])

  const loading = result?.key !== requestKey
  const data = loading ? undefined : result?.data
  const error = loading ? undefined : result?.error
  const hasFilters = Boolean(filters.from || filters.to || filters.search)

  const apply = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError('A data inicial não pode ser posterior à data final.')
      return
    }
    setFilterError(null)
    setFilters({ from: draft.from, to: draft.to, search: draft.search.trim(), order: draft.order, pageSize: draft.pageSize })
    setPage(1)
  }

  const clear = (): void => {
    setDraft(DEFAULT_FILTERS)
    setFilters(DEFAULT_FILTERS)
    setFilterError(null)
    setPage(1)
  }

  return (
    <section className="space-y-5" aria-labelledby="session-history-title" aria-busy={loading}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="session-history-title" className="text-lead font-semibold text-ink">Sessões anteriores</h2>
          <p className="mt-1 text-body text-muted">Consulte os atendimentos finalizados de {patient.nome}.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setReload((value) => value + 1)} disabled={loading}><RefreshCw className="size-4" aria-hidden /> Atualizar</Button>
      </div>

      {patient.status === 'ARQUIVADO' && <Notice tone="info">Paciente arquivado. O histórico de sessões permanece disponível para consulta.</Notice>}

      <form onSubmit={apply} className="space-y-4 rounded-2xl border border-line bg-white p-5" aria-label="Filtrar sessões">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <PickerField label="Data inicial" type="date" value={draft.from} onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))} />
          <PickerField label="Data final" type="date" value={draft.to} onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))} error={filterError ?? undefined} />
          <label className="space-y-1.5">
            <span className="block text-body font-medium text-ink">Local da sessão</span>
            <input value={draft.search} onChange={(event) => setDraft((current) => ({ ...current, search: event.target.value }))} placeholder="Buscar por local" maxLength={255} className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-body outline-none focus:border-brand-700" />
          </label>
          <label className="space-y-1.5">
            <span className="block text-body font-medium text-ink">Ordem das sessões</span>
            <select value={draft.order} onChange={(event) => setDraft((current) => ({ ...current, order: event.target.value as Filters['order'] }))} className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-body outline-none focus:border-brand-700">
              <option value="asc">Mais antigas primeiro</option>
              <option value="desc">Mais recentes primeiro</option>
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-body font-medium text-ink">Sessões por página</span>
            <select value={draft.pageSize} onChange={(event) => setDraft((current) => ({ ...current, pageSize: Number(event.target.value) }))} className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 text-body outline-none focus:border-brand-700">
              {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <Button type="submit"><Funnel className="size-4" aria-hidden /> Aplicar filtros</Button>
            <Button variant="outline" onClick={clear}>Limpar</Button>
          </div>
        </div>
        <p className="text-caption text-muted">O período e a ordem consideram a data agendada da sessão.</p>
      </form>

      {loading ? <p role="status" className="py-10 text-center text-body text-muted">Carregando sessões…</p> : error ? (
        <StateCard icon={CloudOff} tone="danger" title="Não foi possível carregar as sessões" actions={<Button variant="outline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</Button>}>{error}</StateCard>
      ) : data?.items.length === 0 ? (
        <StateCard icon={History} title={hasFilters ? 'Nenhuma sessão encontrada' : 'Nenhuma sessão finalizada'} actions={hasFilters ? <Button variant="outline" onClick={clear}>Limpar filtros</Button> : undefined}>
          {hasFilters ? 'Ajuste o período ou o local para consultar outras sessões.' : 'Os atendimentos aparecerão aqui depois de serem finalizados.'}
        </StateCard>
      ) : data && (
        <>
          <p role="status" className="text-caption text-muted">{data.total} {data.total === 1 ? 'sessão finalizada' : 'sessões finalizadas'} · {filters.order === 'asc' ? 'Mais antigas primeiro' : 'Mais recentes primeiro'}</p>
          <ol className="space-y-3" aria-label="Histórico de sessões">
            {data.items.map((session) => <SessionEntry key={session.id} session={session} />)}
          </ol>
          <div className="flex flex-wrap items-center justify-between gap-3 text-caption text-muted">
            <span>Exibindo {(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} de {data.total}</span>
            <div className="max-w-full overflow-x-auto"><Pager page={data.page} totalPages={data.totalPages} onChange={setPage} /></div>
          </div>
        </>
      )}
    </section>
  )
}

function SessionEntry({ session }: { session: PatientSession }): ReactElement {
  const activeMs = session.iniciada_em && session.finalizada_em ? Math.max(0, Date.parse(session.finalizada_em) - Date.parse(session.iniciada_em) - session.pausa_acumulada_ms) : null
  return (
    <li>
      <details className="group rounded-2xl border border-line bg-white">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
          <CalendarDays className="size-5 shrink-0 text-brand-700" aria-hidden />
          <div className="min-w-0 flex-1">
            <h3 className="text-body font-semibold text-ink">{fmtDateBr(session.inicio)} · {fmtRange(session)}</h3>
            <p className="mt-0.5 break-words text-caption text-muted">Sessão #{session.id} · {session.local}</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-caption font-medium text-emerald-700">Finalizada</span>
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <dl className="grid gap-4 border-t border-line px-5 py-4 text-body sm:grid-cols-2">
          <div><dt className="text-caption text-muted">Início do atendimento</dt><dd className="mt-1 font-medium text-ink">{session.iniciada_em ? formatDateTimeBr(session.iniciada_em) : 'Não registrado'}</dd></div>
          <div><dt className="text-caption text-muted">Fim do atendimento</dt><dd className="mt-1 font-medium text-ink">{session.finalizada_em ? formatDateTimeBr(session.finalizada_em) : 'Não registrado'}</dd></div>
          <div><dt className="text-caption text-muted">Tempo de atendimento, sem pausas</dt><dd className="mt-1 font-medium text-ink">{activeMs === null ? 'Não registrado' : `${Math.round(activeMs / 60_000)} minutos`}</dd></div>
          <div><dt className="text-caption text-muted">Pausas acumuladas</dt><dd className="mt-1 font-medium text-ink">{Math.round(session.pausa_acumulada_ms / 60_000)} minutos</dd></div>
          {session.extensao_minutos !== 0 && <div><dt className="text-caption text-muted">{session.extensao_minutos > 0 ? 'Extensão da sessão' : 'Redução da duração'}</dt><dd className="mt-1 font-medium text-ink">{Math.abs(session.extensao_minutos)} minutos</dd></div>}
        </dl>
      </details>
    </li>
  )
}
