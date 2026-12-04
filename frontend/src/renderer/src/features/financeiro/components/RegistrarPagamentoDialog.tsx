import { useState, type JSX } from 'react'
import { Wallet } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { fmtDateBr } from '@/features/agenda/lib/time'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { formularioPagamento, montarPagamento, preverPagamento } from '../lib/pagamento'
import { financeiroService } from '../services/financeiro.service'
import type { PagamentoSessao } from '../types'
import { PagamentoSessaoForm, ParcelasSessao, ResumoPagamentoSessao } from './PagamentoSessaoForm'

interface RegistrarPagamentoDialogProps {
  sessao: PagamentoSessao | null
  pacienteNome: string
  onClose: () => void
  onSaved: (sessao: PagamentoSessao) => void
}

export function RegistrarPagamentoDialog(props: RegistrarPagamentoDialogProps): JSX.Element | null {
  if (!props.sessao) return null
  return (
    <PagamentoDialog
      key={props.sessao.id}
      sessao={props.sessao}
      pacienteNome={props.pacienteNome}
      onClose={props.onClose}
      onSaved={props.onSaved}
    />
  )
}

function PagamentoDialog({
  sessao,
  pacienteNome,
  onClose,
  onSaved
}: RegistrarPagamentoDialogProps & { sessao: PagamentoSessao }): JSX.Element {
  const [current, setCurrent] = useState(sessao)
  const [form, setForm] = useState(() => formularioPagamento(sessao))
  const [editing, setEditing] = useState(sessao.parcelas.length === 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasPayments = current.total_pago > 0
  const saved = (next: PagamentoSessao): void => {
    setCurrent(next)
    setForm(formularioPagamento(next))
    setEditing(false)
    onSaved(next)
  }
  const save = async (): Promise<void> => {
    const preview = preverPagamento(form)
    if (preview.erro) {
      setError(preview.erro)
      return
    }
    setBusy(true)
    setError(null)
    try {
      saved(await financeiroService.registrarPagamento(current.id, montarPagamento(form)))
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      labelledBy="pagamento-title"
      className="max-w-[580px]"
    >
      <div className="flex items-center gap-3">
        <Wallet className="size-5 text-brand-700" aria-hidden />
        <h2 id="pagamento-title" className="text-lead font-bold text-ink">
          Pagamento da sessão
        </h2>
      </div>
      <p className="mt-2 text-body text-muted">
        {pacienteNome} · {fmtDateBr(current.inicio)}
      </p>
      <div className="mt-4">
        <ResumoPagamentoSessao sessao={current} />
      </div>
      {current.coberta_por_pacote ? (
        <Notice tone="info" className="mt-4">
          <p>Registre o pagamento nas parcelas do pacote.</p>
        </Notice>
      ) : editing && !hasPayments ? (
        <div className="mt-4">
          <PagamentoSessaoForm value={form} onChange={setForm} disabled={busy} />
        </div>
      ) : (
        <div className="mt-4">
          <ParcelasSessao
            key={current.id}
            sessao={current}
            onSaved={saved}
            onBusyChange={setBusy}
          />
          {hasPayments && (
            <p className="mt-3 text-caption text-muted">
              Os recebimentos registrados são preservados. Para corrigir um lançamento, use a
              reversão na parcela correspondente.
            </p>
          )}
        </div>
      )}
      {error && (
        <Notice tone="error" className="mt-3">
          <p>{error}</p>
        </Notice>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2.5 border-t border-line pt-4">
        {!editing && !hasPayments && !current.coberta_por_pacote && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setEditing(true)
              setError(null)
            }}
          >
            Editar cobrança
          </Button>
        )}
        {editing && current.parcelas.length > 0 && (
          <Button variant="outline" disabled={busy} onClick={() => setEditing(false)}>
            Voltar às parcelas
          </Button>
        )}
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Fechar
        </Button>
        {editing && !current.coberta_por_pacote && (
          <Button
            loading={busy}
            disabled={!!preverPagamento(form).erro}
            onClick={() => void save()}
          >
            Salvar pagamento
          </Button>
        )}
      </div>
    </Modal>
  )
}
