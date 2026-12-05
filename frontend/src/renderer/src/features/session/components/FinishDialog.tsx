import { useEffect, useState, type JSX } from 'react'
import { Link } from 'react-router-dom'
import { CircleStop } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { fmtDateBr, fmtYmdBr } from '@/features/agenda/lib/time'
import type { Sessao } from '@/features/agenda/types'
import {
  PagamentoSessaoForm,
  ResumoPagamentoSessao
} from '@/features/financeiro/components/PagamentoSessaoForm'
import {
  formularioPagamento,
  montarPagamento,
  preverPagamento,
  type PagamentoFormulario
} from '@/features/financeiro/lib/pagamento'
import { financeiroService } from '@/features/financeiro/services/financeiro.service'
import {
  FORMA_PAGAMENTO_LABEL,
  type FinalizarSessaoInput,
  type FormaPagamento,
  type PagamentoSessao
} from '@/features/financeiro/types'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { SelectField } from '@/shared/components/ui/SelectField'
import { formatBRL } from '@/shared/lib/format'

interface FinishDialogProps {
  session: Sessao | null
  onClose: () => void
  onConfirm: (input?: FinalizarSessaoInput) => Promise<void>
}

export function FinishDialog(props: FinishDialogProps): JSX.Element | null {
  if (!props.session) return null
  return (
    <FinishContent
      key={props.session.id}
      session={props.session}
      onClose={props.onClose}
      onConfirm={props.onConfirm}
    />
  )
}

function FinishContent({
  session,
  onClose,
  onConfirm
}: FinishDialogProps & { session: Sessao }): JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [payment, setPayment] = useState<PagamentoSessao | null>(null)
  const [form, setForm] = useState<PagamentoFormulario | null>(null)
  const [mode, setMode] = useState('DEPOIS')
  const [selected, setSelected] = useState<string[]>([])
  const [forma, setForma] = useState<FormaPagamento>('PIX')
  const [retry, setRetry] = useState(0)
  const pacote = !!session.id_pacote_paciente
  useEffect(() => {
    if (pacote) return
    const controller = new AbortController()
    financeiroService
      .pagamentoSessao(session.id, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setPayment(data)
        setForm(formularioPagamento(data))
        setForma(data.forma_pagamento === 'OUTRO' ? 'PIX' : data.forma_pagamento)
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setLoadError(normalizeError(cause).message)
      })
    return () => controller.abort()
  }, [session.id, pacote, retry])
  const close = (): void => {
    if (!busy) onClose()
  }
  const pending = payment?.parcelas.filter((parcela) => parcela.status === 'PENDENTE') ?? []
  const options = [{ value: 'DEPOIS', label: 'Informar depois / manter o registro atual' }]
  if (payment && payment.total_pago === 0)
    options.push({ value: 'NOVO', label: 'Informar pagamento ou parcelamento agora' })
  if (pending.length)
    options.push({ value: 'PARCELAS', label: 'Confirmar recebimento de parcelas existentes' })
  const invalid =
    mode === 'NOVO'
      ? !form || !!preverPagamento(form).erro
      : mode === 'PARCELAS' && selected.length === 0
  const confirm = async (): Promise<void> => {
    if (invalid) return
    setBusy(true)
    setError(null)
    try {
      const input: FinalizarSessaoInput =
        mode === 'NOVO' && form
          ? { pagamento: montarPagamento(form) }
          : mode === 'PARCELAS'
            ? {
                parcelas_recebidas: selected.map((id) => ({
                  id_parcela: id,
                  forma_pagamento: forma
                }))
              }
            : {}
      await onConfirm(input)
    } catch (cause) {
      setError(normalizeError(cause).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={close} labelledBy="finish-title" className="max-w-[580px]">
      <span className="flex size-11 items-center justify-center rounded-xl bg-red-50 text-danger">
        <CircleStop className="size-5" aria-hidden />
      </span>
      <h2 id="finish-title" className="mt-4 text-lead font-bold text-ink">
        Finalizar esta sessão agora?
      </h2>
      <p className="mt-1.5 text-body text-muted">
        A sessão de {session.paciente.nome}, iniciada em {fmtDateBr(session.inicio)}, será encerrada
        e o próximo atendimento ficará disponível para início manual.
      </p>
      <div className="mt-4 space-y-4">
        {pacote ? (
          <Notice tone="info">
            <p>
              Esta sessão está incluída em um pacote. Os pagamentos são registrados nas parcelas do
              pacote, no Financeiro.
            </p>
          </Notice>
        ) : (
          <>
            {payment && <ResumoPagamentoSessao sessao={payment} />}
            {!payment && !loadError && (
              <p aria-live="polite" className="text-caption text-muted">
                Consultando o pagamento. Você pode finalizar e informar depois.
              </p>
            )}
            {loadError && (
              <Notice tone="warning">
                <p>Não foi possível consultar o pagamento: {loadError}</p>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setLoadError(null)
                    setRetry((value) => value + 1)
                  }}
                >
                  Tentar novamente
                </Button>
                <p>Você pode finalizar e registrar o pagamento depois no Financeiro.</p>
              </Notice>
            )}
            <SelectField
              label="Registro do pagamento"
              value={mode}
              disabled={busy}
              onChange={(e) => {
                setMode(e.target.value)
                setError(null)
                setSelected([])
              }}
              options={options}
            />
            {mode === 'NOVO' && form && (
              <PagamentoSessaoForm value={form} onChange={setForm} disabled={busy} />
            )}
            {mode === 'PARCELAS' && (
              <fieldset disabled={busy} className="space-y-3">
                <legend className="mb-2 text-body font-semibold text-ink">
                  Quais parcelas foram recebidas?
                </legend>
                {pending.map((parcela) => (
                  <label
                    key={parcela.id}
                    className="flex items-center gap-3 rounded-xl border border-line p-3 text-body"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(parcela.id)}
                      onChange={(e) =>
                        setSelected((current) =>
                          e.target.checked
                            ? [...current, parcela.id]
                            : current.filter((id) => id !== parcela.id)
                        )
                      }
                    />
                    <span>
                      Parcela {parcela.numero} · {fmtYmdBr(parcela.vencimento)} ·{' '}
                      {formatBRL(parcela.valor)}
                    </span>
                  </label>
                ))}
                <SelectField
                  label="Forma de pagamento recebida"
                  value={forma}
                  onChange={(e) => setForma(e.target.value as FormaPagamento)}
                  options={(Object.keys(FORMA_PAGAMENTO_LABEL) as FormaPagamento[]).map((key) => ({
                    value: key,
                    label: FORMA_PAGAMENTO_LABEL[key]
                  }))}
                />
              </fieldset>
            )}
            {mode === 'DEPOIS' && (
              <p className="text-caption text-muted">
                O pagamento atual será preservado. Você poderá registrá-lo ou atualizá-lo na aba de
                pagamentos do{' '}
                <Link to="/financeiro" className="font-semibold text-brand-700 underline">
                  Financeiro
                </Link>
                .
              </p>
            )}
          </>
        )}
      </div>
      {error && (
        <Notice tone="error" className="mt-4">
          <p>{error}</p>
        </Notice>
      )}
      <div className="mt-5 flex justify-end gap-2.5">
        <Button variant="outline" onClick={close} disabled={busy}>
          Continuar sessão
        </Button>
        <Button variant="danger" loading={busy} disabled={invalid} onClick={() => void confirm()}>
          Finalizar sessão
        </Button>
      </div>
    </Modal>
  )
}
