import { useState } from 'react'
import { CircleStop } from 'lucide-react'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { fmtDateBr } from '@/features/agenda/lib/time'
import type { Sessao } from '@/features/agenda/types'

interface FinishDialogProps {
  session: Sessao | null
  onClose: () => void
  onConfirm: () => Promise<void>
}

export function FinishDialog({ session, onClose, onConfirm }: FinishDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!session) return null

  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }
  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
    } catch {
      setError('Não foi possível finalizar a sessão. Atualize a tela e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="finish-title" className="max-w-[460px]">
      <span className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-danger">
        <CircleStop className="size-5" aria-hidden />
      </span>
      <h2 id="finish-title" className="mt-4 text-lead font-bold text-ink">Finalizar esta sessão agora?</h2>
      <p className="mt-1.5 text-body text-muted">A sessão de {session.paciente.nome}, iniciada em {fmtDateBr(session.inicio)}, será encerrada e o próximo atendimento ficará disponível para início manual. Esta ação não pode ser desfeita.</p>
      {error && <Notice tone="error" className="mt-4"><p>{error}</p></Notice>}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="outline" onClick={close} disabled={busy}>Continuar sessão</Button>
        <Button variant="danger" loading={busy} onClick={() => void confirm()}>Finalizar sessão</Button>
      </div>
    </Modal>
  )
}
