import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { consultaService } from '@/features/agenda/services/consulta.service'
import type { Consulta, Sessao } from '@/features/agenda/types'
import type { FinalizarSessaoInput } from '@/features/financeiro/types'

const POLL_MS = 30_000
const LOOKAHEAD_MS = 24 * 60 * 60_000

interface SessionContextValue {
  /** No máximo uma sessão aberta por profissional, inclusive pausada. */
  sessions: Sessao[]
  agenda: Consulta[]
  revision: number
  loaded: boolean
  failed: boolean
  /** Última sessão encerrada manualmente. */
  lastEnded: Sessao | null
  refresh: () => Promise<void>
  extend: (id: string) => Promise<void>
  finish: (id: string, input?: FinalizarSessaoInput) => Promise<void>
  start: (id: string) => Promise<void>
  pause: (id: string) => Promise<void>
  resume: (id: string) => Promise<void>
  changeLocation: (id: string, local: string) => Promise<string>
  dismissEnded: () => void
}

const SessionContext = createContext<SessionContextValue | null>(null)

/** Atualiza os avisos de agendamento e a sessão aberta, sem iniciar ou encerrar automaticamente. */
export function SessionProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [sessions, setSessions] = useState<Sessao[]>([])
  const [agenda, setAgenda] = useState<Consulta[]>([])
  const [revision, setRevision] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [lastEnded, setLastEnded] = useState<Sessao | null>(null)
  const [nextStart, setNextStart] = useState<number | null>(null)
  const previous = useRef<Sessao[]>([])
  const requestId = useRef(0)

  const refresh = useCallback(async () => {
    if (!enabled) return
    const currentRequest = ++requestId.current
    const now = Date.now()
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    // A agenda inclui consultas futuras, que /em-andamento ainda não retorna.
    // Esta busca não bloqueia a exibição da sessão em andamento.
    void consultaService.list({ from: today.toISOString(), to: new Date(now + LOOKAHEAD_MS).toISOString() })
      .then((consultas) => {
        if (currentRequest !== requestId.current) return
        setAgenda(consultas)
        const starts = consultas.filter((c) => c.status_sessao === 'AGENDADA').map((c) => new Date(c.inicio_agendado).getTime()).filter((inicio) => inicio > now)
        setNextStart(starts.length > 0 ? Math.min(...starts) : null)
      })
      .catch(() => {
        // Preserva o início conhecido; o polling tenta novamente se a agenda falhar.
      })

    try {
      const next = await consultaService.ongoing()
      if (currentRequest !== requestId.current) return
      const ids = new Set(next.map((s) => s.id))
      const ended = previous.current.find((s) => !ids.has(s.id))
      if (ended) setLastEnded(ended)
      previous.current = next
      setSessions(next)
      setRevision((value) => value + 1)
      setFailed(false)
    } catch {
      if (currentRequest === requestId.current) setFailed(true) // mantém o último estado conhecido
    } finally {
      if (currentRequest === requestId.current) setLoaded(true)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    void refresh()
    const id = setInterval(() => void refresh(), POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      requestId.current += 1
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [enabled, refresh])

  // Atualiza o aviso no horário agendado; iniciar exige ação do profissional.
  useEffect(() => {
    if (!enabled || nextStart === null) return
    const timeout = setTimeout(() => void refresh(), Math.max(0, nextStart - Date.now() + 250))
    return () => clearTimeout(timeout)
  }, [enabled, nextStart, refresh])

  const updateSession = useCallback((result: Consulta): void => {
    const next = [{ ...result, minutos_restantes: 0, alertar: false }]
    previous.current = next
    setSessions(next)
    setLoaded(true)
    setFailed(false)
    setRevision((value) => value + 1)
  }, [])

  const extend = useCallback(
    async (id: string) => {
      updateSession(await consultaService.extend(id))
      void refresh()
    },
    [refresh, updateSession]
  )
  const finish = useCallback(async (id: string, input: FinalizarSessaoInput = {}) => {
    const result = await consultaService.finish(id, input)
    previous.current = []
    setSessions([])
    setLastEnded({ ...result, minutos_restantes: 0, alertar: false })
    setRevision((value) => value + 1)
    void refresh()
  }, [refresh])
  const start = useCallback(async (id: string) => {
    updateSession(await consultaService.start(id))
    setLastEnded(null)
    void refresh()
  }, [refresh, updateSession])
  const pause = useCallback(async (id: string) => {
    updateSession(await consultaService.pause(id))
    void refresh()
  }, [refresh, updateSession])
  const resume = useCallback(async (id: string) => {
    updateSession(await consultaService.resume(id))
    void refresh()
  }, [refresh, updateSession])
  const dismissEnded = useCallback(() => setLastEnded(null), [])
  const changeLocation = useCallback(async (id: string, local: string): Promise<string> => {
    const saved = await consultaService.changeLocation(id, local)
    requestId.current += 1
    previous.current = previous.current.map((s) => s.id === id ? { ...s, local: saved } : s)
    setSessions((current) => current.map((s) => s.id === id ? { ...s, local: saved } : s))
    setAgenda((current) => current.map((c) => c.id === id ? { ...c, local: saved } : c))
    setLastEnded((current) => current?.id === id ? { ...current, local: saved } : current)
    setRevision((value) => value + 1)
    void refresh()
    return saved
  }, [refresh])

  const value = useMemo(
    () => ({ sessions, agenda, revision, loaded, failed, lastEnded, refresh, start, pause, resume, extend, finish, dismissEnded, changeLocation }),
    [sessions, agenda, revision, loaded, failed, lastEnded, refresh, start, pause, resume, extend, finish, dismissEnded, changeLocation]
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSessions() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSessions deve ser usado dentro de <SessionProvider>')
  return ctx
}
