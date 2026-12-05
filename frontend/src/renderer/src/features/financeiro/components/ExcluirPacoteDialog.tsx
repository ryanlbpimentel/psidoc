import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { formatBRL } from '@/shared/lib/format'
import type { Pacote } from '../types'

interface ExcluirPacoteDialogProps {
  pacote: Pacote | null
  onClose: () => void
  onConfirm: (pacote: Pacote) => Promise<void>
}

export function ExcluirPacoteDialog({ pacote, onClose, onConfirm }: ExcluirPacoteDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!pacote) return null

  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }
  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await onConfirm(pacote)
      onClose()
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="excluir-pacote-title" className="max-w-[460px]">
      <span className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-danger">
        <AlertTriangle className="size-5" aria-hidden />
      </span>
      <h2 id="excluir-pacote-title" className="mt-4 text-lead font-bold text-ink">Excluir este pacote?</h2>
      <p className="mt-1.5 text-body text-muted">{pacote.nome} · {pacote.quantidade_sessoes} sessões · {formatBRL(pacote.valor_total)}. A exclusão remove também atribuições, consultas previstas, parcelas e recebimentos associados. Esta ação é permanente.</p>
      {error && <Notice tone="error" className="mt-4"><p className="font-semibold">Não foi possível excluir o pacote</p><p>{error}</p></Notice>}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="outline" onClick={close} disabled={busy}>Manter pacote</Button>
        <Button variant="danger" loading={busy} onClick={() => void confirm()}>Excluir pacote</Button>
      </div>
    </Modal>
  )
}
