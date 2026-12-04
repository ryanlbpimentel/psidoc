import { useEffect, useState } from 'react'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { TextField } from '@/shared/components/ui/TextField'
import { formatBRL } from '@/shared/lib/format'
import { maskMoney, parseMoney } from '../lib/format'
import { financeiroService } from '../services/financeiro.service'
import type { PacotePaciente } from '../types'

export function EditarValorPacoteDialog({ pacote, onClose, onSaved }: { pacote: PacotePaciente | null; onClose: () => void; onSaved: (pacote: PacotePaciente) => void }) {
  const [valor, setValor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!pacote) return
    setValor(formatBRL(pacote.valor_total))
    setError(null)
  }, [pacote])

  if (!pacote) return null
  const totalPagoCentavos = pacote.parcelas.filter((parcela) => parcela.status === 'PAGA').reduce((total, parcela) => total + Math.round(parcela.valor * 100), 0)
  const pendentes = pacote.parcelas.filter((parcela) => parcela.status === 'PENDENTE')
  const novoTotalCentavos = Math.round(parseMoney(valor) * 100)
  const restante = novoTotalCentavos - totalPagoCentavos
  const base = pendentes.length > 0 && restante >= 0 ? Math.floor(restante / pendentes.length) : 0
  const extras = pendentes.length > 0 && restante >= 0 ? restante % pendentes.length : 0
  const valid = novoTotalCentavos >= totalPagoCentavos && novoTotalCentavos > 0 && pendentes.length > 0
  const changed = novoTotalCentavos !== Math.round(pacote.valor_total * 100)

  const close = () => !busy && onClose()
  const save = async () => {
    if (!valid || !changed) return
    setBusy(true)
    setError(null)
    try {
      const atualizada = await financeiroService.alterarValorPacote(pacote.id, parseMoney(valor))
      onSaved(atualizada)
      onClose()
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={close} labelledBy="editar-valor-pacote-title" className="max-w-[500px]">
      <h2 id="editar-valor-pacote-title" className="text-lead font-bold text-ink">Editar valor do pacote</h2>
      <p className="mt-1 text-body text-muted">{pacote.nome} · {pacote.quantidade_sessoes} sessões</p>
      <div className="mt-5"><TextField label="Novo valor total (R$)" inputMode="numeric" value={valor} onChange={(event) => setValor(maskMoney(event.target.value))} /></div>
      <p className="mt-2 text-caption text-muted">Já pago: {formatBRL(totalPagoCentavos / 100)}. As {pendentes.length} parcelas pendentes dividem o valor restante. Parcelas pagas não são alteradas.</p>
      {novoTotalCentavos < totalPagoCentavos && <Notice tone="error" className="mt-4">O novo valor total não pode ser menor que o valor já pago.</Notice>}
      {valid && changed && (
        <div className="mt-4 rounded-xl border border-line bg-slate-50 p-4">
          <p className="text-body font-semibold text-ink">Prévia das parcelas pendentes</p>
          <ul className="mt-2 space-y-1 text-body text-muted">
            {pendentes.map((parcela, index) => <li key={parcela.id} className="flex justify-between gap-3"><span>Parcela {parcela.numero}</span><span className="font-semibold text-ink">{formatBRL((base + (index < extras ? 1 : 0)) / 100)}</span></li>)}
          </ul>
        </div>
      )}
      {error && <Notice tone="error" className="mt-4">{error}</Notice>}
      <div className="mt-5 flex justify-end gap-2.5 border-t border-line pt-4">
        <Button variant="outline" onClick={close} disabled={busy}>Cancelar</Button>
        <Button onClick={() => void save()} loading={busy} disabled={!valid || !changed}>Salvar novo valor</Button>
      </div>
    </Modal>
  )
}
