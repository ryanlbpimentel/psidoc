import { useEffect, useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { getErrorMessage } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Notice } from '@/shared/components/ui/Notice'
import { useNow } from '@/shared/hooks/useNow'
import { consultaService } from '../services/consulta.service'
import { endOfDayIso, startOfDayIso, todayYmd } from '../lib/time'
import type { Consulta } from '../types'
import { useSessions } from '@/features/session/SessionProvider'
import { ConsultaRow } from './ConsultaRow'
import { ConsultaDetailsDialog } from './ConsultaDetailsDialog'
import { ManageConsultaDialog } from './ManageConsultaDialog'
import { ChangeLocationDialog } from './ChangeLocationDialog'
import { ReminderDialog } from './ReminderDialog'

export function TodayAgenda({
  period,
  refreshKey = 0,
  onChanged
}: {
  period?: { from: string; to: string }
  refreshKey?: number
  onChanged?: () => void
}): ReactElement {
  const { revision, sessions, lastEnded, loaded, failed, start, refresh } = useSessions()
  const now = useNow(1_000)
  const navigate = useNavigate()
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<{ key: string; items?: Consulta[]; error?: string } | null>(
    null
  )
  const [selected, setSelected] = useState<Consulta | null>(null)
  const [starting, setStarting] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [managing, setManaging] = useState<{
    consulta: Consulta
    action: 'edit' | 'delete'
  } | null>(null)
  const [location, setLocation] = useState<Consulta | null>(null)
  const [reminder, setReminder] = useState<Consulta | null>(null)
  const day = todayYmd()
  const from = period?.from ?? startOfDayIso(day)
  const to = period?.to ?? endOfDayIso(day)
  const key = JSON.stringify([from, to, revision, refreshKey, reload])

  useEffect(() => {
    const controller = new AbortController()
    consultaService
      .list({ from, to, referencia: 'ATENDIMENTO' }, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setResult({ key, items })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key, error: getErrorMessage(error) })
      })
    return () => controller.abort()
  }, [from, to, key])

  const loading = result?.key !== key
  const items = loading ? undefined : result?.items
  const error = loading ? undefined : result?.error
  const detail = selected
    ? (sessions.find((session) => session.id === selected.id) ??
      (lastEnded?.id === selected.id ? lastEnded : undefined) ??
      items?.find((item) => item.id === selected.id) ??
      selected)
    : null
  const reminderDetail = reminder
    ? (sessions.find((session) => session.id === reminder.id) ??
      (lastEnded?.id === reminder.id ? lastEnded : undefined) ??
      items?.find((item) => item.id === reminder.id) ??
      reminder)
    : null
  const startDisabled = !loaded || failed || sessions.length > 0 || starting !== null
  const changed = (): void => {
    setReload((value) => value + 1)
    onChanged?.()
    void refresh()
  }
  const begin = async (consulta: Consulta): Promise<void> => {
    if (startDisabled) return
    setStarting(consulta.id)
    setActionError(null)
    try {
      await start(consulta.id)
      setSelected(null)
      navigate('/sessao')
    } catch (cause) {
      setActionError(getErrorMessage(cause))
      void refresh()
    } finally {
      setStarting(null)
    }
  }

  return (
    <>
      {actionError && (
        <Notice tone="error" className="mb-3">
          {actionError}
        </Notice>
      )}
      {loading ? (
        <div role="status" className="h-[120px] animate-pulse rounded-xl bg-slate-100/70">
          <span className="sr-only">Carregando agenda de hoje…</span>
        </div>
      ) : error ? (
        <div role="alert" className="py-3">
          <p className="text-body text-muted">Não foi possível carregar a agenda de hoje.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => setReload((value) => value + 1)}
          >
            <RefreshCw className="size-4" aria-hidden /> Tentar novamente
          </Button>
        </div>
      ) : items?.length === 0 ? (
        <p className="py-4 text-body text-muted">
          Nenhuma consulta agendada para hoje. Use “Nova consulta” para reservar um horário.
        </p>
      ) : (
        <ul className="max-h-[420px] space-y-2.5 overflow-y-auto">
          {items?.map((consulta) => (
            <ConsultaRow key={consulta.id} consulta={consulta} onSelect={setSelected} />
          ))}
        </ul>
      )}
      {detail && (
        <ConsultaDetailsDialog
          consulta={detail}
          now={now}
          onClose={() => setSelected(null)}
          onStart={(consulta) => void begin(consulta)}
          startDisabled={startDisabled}
          starting={starting === detail.id}
          onEdit={(consulta) => {
            setSelected(null)
            setManaging({ consulta, action: 'edit' })
          }}
          onDelete={(consulta) => {
            setSelected(null)
            setManaging({ consulta, action: 'delete' })
          }}
          onChangeLocation={(consulta) => {
            setSelected(null)
            setLocation(consulta)
          }}
          onReminder={(consulta) => {
            setSelected(null)
            setReminder(consulta)
          }}
        />
      )}
      <ManageConsultaDialog
        consulta={managing?.consulta ?? null}
        action={managing?.action ?? 'edit'}
        onClose={() => setManaging(null)}
        onChanged={changed}
      />
      {location && (
        <ChangeLocationDialog
          consulta={location}
          onClose={() => setLocation(null)}
          onSaved={changed}
        />
      )}
      <ReminderDialog
        key={reminder?.id ?? 'closed'}
        consulta={reminderDetail}
        onClose={() => setReminder(null)}
        onUpdated={changed}
      />
    </>
  )
}
