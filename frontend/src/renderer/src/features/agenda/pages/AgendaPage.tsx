import { useEffect, useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarSearch, CloudOff, Funnel, Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/shared/components/ui/Button'
import { PageHeader } from '@/shared/components/PageHeader'
import { Notice } from '@/shared/components/ui/Notice'
import { PickerField } from '@/shared/components/ui/PickerField'
import { StateCard } from '@/shared/components/StateCard'
import { useNow } from '@/shared/hooks/useNow'
import { useSessions } from '@/features/session/SessionProvider'
import { ConsultaRow } from '../components/ConsultaRow'
import { NewConsultaDialog } from '../components/NewConsultaDialog'
import { ReminderDialog } from '../components/ReminderDialog'
import { ManageConsultaDialog } from '../components/ManageConsultaDialog'
import { ChangeLocationDialog } from '../components/ChangeLocationDialog'
import { AgendaCalendar } from '../components/AgendaCalendar'
import { ConsultaDetailsDialog } from '../components/ConsultaDetailsDialog'
import type { CalendarMode, CalendarSlot } from '../lib/calendar'
import { addDays, appointmentInterval, dayKey, endOfDayIso, fmtDateBr, fmtDayHeader, fmtPeriod, fmtRange, fmtYmdBr, groupByDay, startOfDayIso, toYmd, todayYmd } from '../lib/time'
import { consultaService } from '../services/consulta.service'
import { normalizeError } from '@/core/http/errors'
import type { Consulta } from '../types'

interface Period {
  from: string // AAAA-MM-DD
  to: string
}

// Sem período o back devolve a agenda inteira; por isso sempre há um período aplicado (hoje e amanhã, como no Figma).
const defaultPeriod = (): Period => ({ from: todayYmd(), to: addDays(todayYmd(), 1) })

export function AgendaPage(): ReactElement {
  const now = useNow(1_000)
  const { refresh: refreshSessions, sessions, lastEnded, revision, start, loaded, failed } = useSessions()
  const navigate = useNavigate()
  const [startingId, setStartingId] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const [applied, setApplied] = useState<Period>(defaultPeriod)
  const [draft, setDraft] = useState<Period>(defaultPeriod)
  const [periodError, setPeriodError] = useState<string | null>(null)
  const [items, setItems] = useState<Consulta[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [reloadKey, setReloadKey] = useState(0)
  const [creating, setCreating] = useState(false)
  const [reminderFor, setReminderFor] = useState<Consulta | null>(null)
  const [created, setCreated] = useState<Consulta | null>(null)
  const [managing, setManaging] = useState<{ consulta: Consulta; action: 'edit' | 'delete' } | null>(null)
  const [editingLocation, setEditingLocation] = useState<Consulta | null>(null)
  const [view, setView] = useState<'calendario' | 'lista'>('calendario')
  const [calendarDate, setCalendarDate] = useState(todayYmd)
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('SEMANA')
  const [creationDefaults, setCreationDefaults] = useState<CalendarSlot | null>(null)
  const [detailed, setDetailed] = useState<Consulta | null>(null)

  useEffect(() => {
    if (view !== 'lista') return
    let cancelled = false
    setStatus('loading')
    consultaService
      .list({ from: startOfDayIso(applied.from), to: endOfDayIso(applied.to), referencia: 'ATENDIMENTO' })
      .then((result) => {
        if (cancelled) return
        setItems([...result].sort((a, b) => a.inicio.localeCompare(b.inicio)))
        setStatus('ready')
      })
      .catch(() => !cancelled && setStatus('error'))
    return () => {
      cancelled = true
    }
  }, [applied, reloadKey, revision, view])

  const openCreate = (slot: CalendarSlot): void => {
    setCreated(null)
    setCreationDefaults(slot)
    setCreating(true)
  }

  const handleStart = async (consulta: Consulta): Promise<void> => {
    if (startingId) return
    setStartingId(consulta.id)
    setStartError(null)
    try {
      await start(consulta.id)
      navigate('/sessao')
    } catch (error) {
      setStartError(normalizeError(error).message)
      void refreshSessions()
    } finally {
      setStartingId(null)
    }
  }

  const applyPeriod = () => {
    if (!draft.from || !draft.to) return setPeriodError('Informe a data inicial e a data final.')
    if (draft.from > draft.to) return setPeriodError('A data final não pode ser anterior à data inicial.')
    setPeriodError(null)
    setCreated(null)
    setApplied({ ...draft })
  }

  const clearFilters = () => {
    const base = defaultPeriod()
    setPeriodError(null)
    setCreated(null)
    setDraft(base)
    setApplied(base)
  }

  const handleCreated = (consulta: Consulta) => {
    // Se a nova consulta cai fora do período exibido, ampliamos o período para ela aparecer.
    const day = dayKey(consulta.inicio)
    const next = { from: day < applied.from ? day : applied.from, to: day > applied.to ? day : applied.to }
    setCreated(consulta)
    if (view === 'calendario') setCalendarDate(day)
    else { setDraft(next); setApplied(next) }
    setReloadKey((k) => k + 1)
    void refreshSessions()
  }

  const today = toYmd(new Date(now))
  const orderedItems = [...items].sort((a, b) => appointmentInterval(a).inicio.localeCompare(appointmentInterval(b).inicio))
  const sections = [
    { label: 'Em aberto', items: orderedItems.filter((item) => item.status_sessao !== 'FINALIZADA') },
    { label: 'Finalizadas', items: orderedItems.filter((item) => item.status_sessao === 'FINALIZADA') }
  ]
  const resolveSelection = (consulta: Consulta | null): Consulta | null => consulta
    ? sessions.find((session) => session.id === consulta.id)
      ?? (lastEnded?.id === consulta.id ? lastEnded : undefined)
      ?? items.find((item) => item.id === consulta.id)
      ?? consulta
    : null
  const detail = resolveSelection(detailed)

  return (
    <div className="@container/page w-full">
      <PageHeader
        title="Agenda"
        description="Consulte seus horários e organize os próximos atendimentos."
        actions={
          <Button onClick={() => openCreate({ date: view === 'calendario' ? calendarDate : applied.from > today ? applied.from : today, time: '09:00' })}>
            <Plus className="size-4" aria-hidden /> Nova consulta
          </Button>
        }
      />

      <div role="group" aria-label="Visualização da agenda" className="mt-5 flex gap-2">
        <Button variant={view === 'calendario' ? 'primary' : 'outline'} aria-pressed={view === 'calendario'} onClick={() => setView('calendario')}>Calendário</Button>
        <Button variant={view === 'lista' ? 'primary' : 'outline'} aria-pressed={view === 'lista'} onClick={() => setView('lista')}>Lista</Button>
      </div>

      {startError && <Notice tone="error" className="mt-5"><p>{startError}</p></Notice>}
      {created && (
        <Notice tone="success" className="mt-5">
          <p className="font-semibold">Consulta agendada</p>
          <p>{created.paciente.nome} · {fmtDateBr(created.inicio)} · {fmtRange(created)} · {created.local}</p>
        </Notice>
      )}

      {view === 'calendario' && <AgendaCalendar date={calendarDate} mode={calendarMode} now={now} revision={`${reloadKey}:${revision}`} onDateChange={setCalendarDate} onModeChange={setCalendarMode} onCreate={openCreate} onSelect={setDetailed} />}

      {view === 'lista' && <>
      <section aria-label="Filtro por período" className="mt-5 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div className="w-[190px]">
            <PickerField label="Data inicial" type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))} />
          </div>
          <div className="w-[190px]">
            <PickerField label="Data final" type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))} />
          </div>
          <Button onClick={applyPeriod}>
            <Funnel className="size-4" aria-hidden /> Aplicar período
          </Button>
          <Button variant="outline" onClick={clearFilters}>Limpar filtros</Button>
        </div>
        {periodError && <p role="alert" className="mt-3 text-caption text-danger">{periodError}</p>}
      </section>

      <div className="mt-5">
        {status === 'loading' && items.length === 0 && (
          <ul aria-busy="true" aria-label="Carregando agenda" className="space-y-3">
            {[0, 1, 2].map((i) => <li key={i} className="h-[66px] animate-pulse rounded-2xl border border-line bg-slate-100/70" />)}
          </ul>
        )}

        {status === 'error' && (
          <StateCard icon={CloudOff} tone="danger" title="Não foi possível carregar a agenda"
            actions={<Button onClick={() => setReloadKey((k) => k + 1)}><RefreshCw className="size-4" aria-hidden /> Tentar novamente</Button>}>
            Não conseguimos consultar seus horários agora. Tente novamente.
          </StateCard>
        )}

        {status === 'ready' && items.length === 0 && (
          <StateCard icon={CalendarSearch} title="Nenhuma consulta neste período"
            actions={<>
              <Button onClick={clearFilters}>Limpar filtros</Button>
              <Button variant="outline" onClick={() => openCreate({ date: applied.from > today ? applied.from : today, time: '09:00' })}>Nova consulta</Button>
            </>}>
            Não há consultas de {fmtYmdBr(applied.from)} a {fmtYmdBr(applied.to)}. Altere o período ou agende uma nova consulta.
          </StateCard>
        )}

        {status !== 'error' && items.length > 0 && (
          <div className={status === 'loading' ? 'opacity-60 transition-opacity' : undefined}>
            <p className="mb-4 text-caption text-muted">
              {fmtPeriod(applied.from, applied.to)} · {items.length} {items.length === 1 ? 'consulta' : 'consultas'}
            </p>
            <div className="space-y-6">
              {sections.map((section) => (
                <section key={section.label} aria-label={section.label} className="space-y-4">
                  <h2 className="flex items-center gap-2 text-lead font-semibold text-ink">
                    {section.label}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-caption text-muted">
                      {section.items.length}
                    </span>
                  </h2>
                  {section.items.length === 0 ? (
                    <p className="text-body text-muted">Nenhuma sessão {section.label === 'Finalizadas' ? 'finalizada' : 'em aberto'} neste período.</p>
                  ) : groupByDay(section.items, 'ATENDIMENTO').map((group) => (
                    <div key={group.key}>
                      <h3 className="mb-2 text-caption font-medium text-muted">{fmtDayHeader(group.key)}</h3>
                      <ul className="space-y-2.5">
                        {group.items.map((consulta) => (
                          <ConsultaRow key={consulta.id} consulta={consulta} highlighted={created?.id === consulta.id} onSelect={setDetailed} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          </div>
        )}
      </div>
      </>}

      <NewConsultaDialog open={creating} defaultDate={creationDefaults?.date ?? today} defaultTime={creationDefaults?.time} onClose={() => setCreating(false)} onCreated={handleCreated} />
      {detail && <ConsultaDetailsDialog consulta={detail} now={now} onClose={() => setDetailed(null)} onEdit={(consulta) => { setDetailed(null); setManaging({ consulta, action: 'edit' }) }} onDelete={(consulta) => { setDetailed(null); setManaging({ consulta, action: 'delete' }) }} onChangeLocation={(consulta) => { setDetailed(null); setEditingLocation(consulta) }} onReminder={(consulta) => { setDetailed(null); setReminderFor(consulta) }} onStart={(consulta) => { setDetailed(null); void handleStart(consulta) }} startDisabled={!loaded || failed || sessions.length > 0 || startingId !== null} starting={startingId === detail.id} />}
      <ReminderDialog key={reminderFor?.id ?? "closed"} consulta={resolveSelection(reminderFor)} onClose={() => setReminderFor(null)} onUpdated={() => { setReloadKey((key) => key + 1); void refreshSessions() }} />
      {editingLocation && <ChangeLocationDialog key={editingLocation.id} consulta={editingLocation} onClose={() => setEditingLocation(null)} onSaved={(id, local) => {
        setItems((current) => current.map((c) => c.id === id ? { ...c, local } : c))
        setCreated((current) => current?.id === id ? { ...current, local } : current)
        setReloadKey((key) => key + 1)
      }} />}
      <ManageConsultaDialog consulta={managing?.consulta ?? null} action={managing?.action ?? 'edit'} onClose={() => setManaging(null)} onChanged={() => { setCreated(null); setReloadKey((key) => key + 1); void refreshSessions() }} />
    </div>
  )
}
