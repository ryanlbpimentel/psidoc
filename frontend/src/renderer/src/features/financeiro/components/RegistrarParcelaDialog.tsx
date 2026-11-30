import { useEffect, useState } from 'react'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { SelectField } from '@/shared/components/ui/SelectField'
import { formatBRL } from '@/shared/lib/format'
import { fmtYmdBr } from '@/features/agenda/lib/time'
import { financeiroService } from '../services/financeiro.service'
import { FORMA_PAGAMENTO_LABEL, type FormaPagamento, type Parcela, type StatusPagamento } from '../types'

export function RegistrarParcelaDialog({ parcela, onClose, onSaved }: { parcela: Parcela | null; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState<StatusPagamento>('PENDENTE')
  const [forma, setForma] = useState<FormaPagamento>('PIX')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!parcela) return
    setStatus(parcela.status)
    setForma(parcela.forma_pagamento ?? 'PIX')
    setError(null)
  }, [parcela])

  if (!parcela) return null
  const close = () => !busy && onClose()
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await financeiroService.registrarParcela(parcela.id, { status_pagamento: status, forma_pagamento: status === 'PAGA' ? forma : undefined })
      onSaved()
      onClose()
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="registrar-parcela-title" className="max-w-[460px]">
      <h2 id="registrar-parcela-title" className="text-lead font-bold text-ink">Registrar pagamento da parcela</h2>
      <p className="mt-2 text-body text-muted">Parcela {parcela.numero} · vencimento {fmtYmdBr(parcela.vencimento)} · {formatBRL(parcela.valor)}</p>
      <div className="mt-5 space-y-4">
        <SelectField label="Status" value={status} onChange={(event) => setStatus(event.target.value as StatusPagamento)} options={[{ value: 'PENDENTE', label: 'Pendente' }, { value: 'PAGA', label: 'Paga' }]} />
        {status === 'PAGA' && <SelectField label="Forma de pagamento" value={forma} onChange={(event) => setForma(event.target.value as FormaPagamento)} options={(Object.keys(FORMA_PAGAMENTO_LABEL) as FormaPagamento[]).map((key) => ({ value: key, label: FORMA_PAGAMENTO_LABEL[key] }))} />}
      </div>
      {error && <Notice tone="error" className="mt-4"><p>{error}</p></Notice>}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button>
        <Button onClick={() => void save()} loading={busy}>Salvar pagamento</Button>
      </div>
    </Modal>
  )
}
