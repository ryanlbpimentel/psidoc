import { useRef, useState, type ReactElement } from 'react'
import { MapPin } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { useSessions } from '@/features/session/SessionProvider'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import type { Consulta } from '../types'

interface ChangeLocationDialogProps {
  consulta: Consulta
  onClose: () => void
  onSaved: (id: string, local: string) => void
}

/** Montado com key da consulta para reiniciar o formulário a cada abertura. */
export function ChangeLocationDialog({ consulta, onClose, onSaved }: ChangeLocationDialogProps): ReactElement {
  const { changeLocation } = useSessions()
  const [local, setLocal] = useState(consulta.local)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saving = useRef(false)

  const close = (): void => { if (!saving.current) onClose() }
  const save = async (): Promise<void> => {
    if (saving.current) return
    const value = local.trim()
    if (!value) { setError('Informe o local da sessão.'); return }
    if (value.length > 255) { setError('O local deve ter no máximo 255 caracteres.'); return }
    saving.current = true
    setBusy(true)
    setError(null)
    try {
      const saved = await changeLocation(consulta.id, value)
      onSaved(consulta.id, saved)
      onClose()
    } catch (reason) {
      setError(normalizeError(reason).message)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="session-location-title" className="max-w-[460px]">
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <MapPin className="size-6 text-brand-700" aria-hidden />
        <h2 id="session-location-title" className="mt-3 text-lead font-bold text-ink">Alterar local da sessão</h2>
        <p className="mt-2 text-body text-muted">{consulta.paciente.nome} · {consulta.status_sessao === 'FINALIZADA' ? 'Sessão finalizada' : 'Sessão agendada'}</p>
        <label htmlFor="session-location" className="mt-5 block text-body font-semibold text-ink">Local</label>
        <input id="session-location" value={local} onChange={(event) => setLocal(event.target.value)} maxLength={255} required disabled={busy} autoComplete="off" className="mt-1 h-11 w-full rounded-xl border border-line px-3" />
        {error && <Notice tone="error" className="mt-4"><p role="alert">{error}</p></Notice>}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={close} disabled={busy}>Cancelar</Button>
          <Button type="submit" loading={busy}>Salvar local</Button>
        </div>
      </form>
    </Modal>
  )
}
