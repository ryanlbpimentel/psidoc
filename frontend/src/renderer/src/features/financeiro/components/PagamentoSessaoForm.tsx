import { useState, type JSX } from 'react'
import { normalizeError } from '@/core/http/errors'
import { fmtYmdBr } from '@/features/agenda/lib/time'
import { Button } from '@/shared/components/ui/Button'
import { Notice } from '@/shared/components/ui/Notice'
import { SelectField } from '@/shared/components/ui/SelectField'
import { TextField } from '@/shared/components/ui/TextField'
import { formatBRL } from '@/shared/lib/format'
import { maskMoney } from '../lib/format'
import { preverPagamento, type PagamentoFormulario } from '../lib/pagamento'
import { financeiroService } from '../services/financeiro.service'
import { FORMA_PAGAMENTO_LABEL, type FormaPagamento, type PagamentoSessao } from '../types'
import { StatusBadge } from './FinanceiroHeader'

const formas = (Object.keys(FORMA_PAGAMENTO_LABEL) as FormaPagamento[]).map((key) => ({
  value: key,
  label: FORMA_PAGAMENTO_LABEL[key]
}))

export function PagamentoSessaoForm({
  value,
  onChange,
  disabled = false
}: {
  value: PagamentoFormulario
  onChange: (value: PagamentoFormulario) => void
  disabled?: boolean
}): JSX.Element {
  const update = (patch: Partial<PagamentoFormulario>): void => onChange({ ...value, ...patch })
  const preview = preverPagamento(value)
  const separado =
    value.situacao === 'PARCIAL' ||
    (value.situacao === 'PENDENTE' && value.modalidade === 'PARCELADA')
  return (
    <fieldset disabled={disabled} className="space-y-4 disabled:opacity-60">
      <SelectField
        label="O cliente já pagou?"
        value={value.situacao}
        onChange={(e) =>
          update({ situacao: e.target.value as PagamentoFormulario['situacao'], quantidade: 1 })
        }
        options={[
          { value: 'PAGO', label: 'Sim, integralmente' },
          { value: 'PARCIAL', label: 'Pagou uma parte' },
          { value: 'PENDENTE', label: 'Ainda não pagou' }
        ]}
      />
      <TextField
        label="Valor total da sessão (R$)"
        inputMode="numeric"
        value={value.valor}
        onChange={(e) => update({ valor: maskMoney(e.target.value) })}
      />
      <SelectField
        label={
          value.situacao === 'PENDENTE'
            ? 'Forma de pagamento prevista'
            : 'Forma de pagamento recebida'
        }
        value={value.forma}
        onChange={(e) => update({ forma: e.target.value as FormaPagamento, quantidade: 1 })}
        options={formas}
      />
      {value.situacao === 'PARCIAL' && (
        <TextField
          label="Valor já recebido (entrada em R$)"
          inputMode="numeric"
          value={value.recebido}
          onChange={(e) => update({ recebido: maskMoney(e.target.value) })}
        />
      )}
      {value.situacao === 'PENDENTE' && (
        <SelectField
          label="Como será cobrado?"
          value={value.modalidade}
          onChange={(e) =>
            update({
              modalidade: e.target.value as PagamentoFormulario['modalidade'],
              quantidade: 1
            })
          }
          options={[
            { value: 'UNICA', label: 'Uma cobrança pelo valor total' },
            { value: 'PARCELADA', label: 'Cobranças separadas, mês a mês' }
          ]}
        />
      )}
      {(separado || value.forma === 'CARTAO_CREDITO') && (
        <label className="block space-y-1.5 text-body font-medium text-ink">
          <span>
            {value.situacao === 'PARCIAL'
              ? 'Quantidade de parcelas do saldo'
              : separado
                ? 'Quantidade de cobranças mensais'
                : 'Parcelas do cartão na mesma cobrança'}
          </span>
          <input
            type="number"
            min={1}
            max={36}
            value={value.quantidade}
            onChange={(e) => update({ quantidade: Number(e.target.value) })}
            className="h-11 w-full rounded-xl border border-line bg-slate-50 px-3.5 outline-none focus:border-brand-700"
          />
        </label>
      )}
      {value.situacao !== 'PAGO' && (
        <TextField
          label={separado ? 'Primeiro vencimento do saldo' : 'Vencimento'}
          type="date"
          value={value.vencimento}
          onChange={(e) => update({ vencimento: e.target.value })}
        />
      )}
      {value.forma === 'CARTAO_CREDITO' && value.situacao === 'PAGO' && (
        <p className="text-caption text-muted">
          Confirme apenas se a cobrança pelo valor total já foi aprovada. Para cobranças mensais,
          registre uma parte recebida ou configure as cobranças pendentes.
        </p>
      )}
      {preview.erro ? (
        <Notice tone="warning">
          <p>{preview.erro}</p>
        </Notice>
      ) : (
        <div className="rounded-xl border border-line p-3">
          <p className="text-caption font-semibold text-ink">Prévia do pagamento</p>
          <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-caption text-muted">
            {preview.parcelas.map((parcela, i) => (
              <li key={i}>
                {parcela.paga
                  ? 'Recebido agora'
                  : `Cobrança ${i + 1} · ${fmtYmdBr(parcela.vencimento)}`}{' '}
                — {formatBRL(parcela.valor)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  )
}

export function ResumoPagamentoSessao({ sessao }: { sessao: PagamentoSessao }): JSX.Element {
  return (
    <div className="rounded-xl bg-brand-100/60 p-3 text-body">
      <StatusBadge status={sessao.status} />
      <p className="mt-2">
        Recebido: <strong>{formatBRL(sessao.total_pago)}</strong> · Saldo:{' '}
        <strong>{formatBRL(sessao.saldo)}</strong>
      </p>
      {sessao.modalidade_cobranca === 'UNICA' && sessao.quantidade_parcelas > 1 && (
        <p className="mt-1 text-caption text-muted">
          Uma cobrança · {sessao.quantidade_parcelas} parcelas informadas no cartão.
        </p>
      )}
    </div>
  )
}

export function ParcelasSessao({
  sessao,
  onSaved,
  onBusyChange
}: {
  sessao: PagamentoSessao
  onSaved: (sessao: PagamentoSessao) => void
  onBusyChange?: (busy: boolean) => void
}): JSX.Element {
  const [forma, setForma] = useState<FormaPagamento>(sessao.forma_pagamento)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reverting, setReverting] = useState<string | null>(null)
  const save = async (id: string, paga: boolean): Promise<void> => {
    setBusy(id)
    onBusyChange?.(true)
    setError(null)
    try {
      onSaved(
        await financeiroService.registrarParcelaSessao(sessao.id, id, {
          status_pagamento: paga ? 'PAGA' : 'PENDENTE',
          forma_pagamento: forma
        })
      )
      setReverting(null)
    } catch (e) {
      setError(normalizeError(e).message)
    } finally {
      setBusy(null)
      onBusyChange?.(false)
    }
  }
  return (
    <div className="space-y-3">
      <SelectField
        label="Forma de pagamento para a próxima baixa"
        value={forma}
        disabled={busy !== null}
        onChange={(e) => setForma(e.target.value as FormaPagamento)}
        options={formas}
      />
      <ul className="space-y-2">
        {sessao.parcelas.map((parcela) => (
          <li key={parcela.id} className="rounded-xl border border-line p-3 text-caption">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Parcela {parcela.numero} · {fmtYmdBr(parcela.vencimento)} ·{' '}
                <strong>{formatBRL(parcela.valor)}</strong>
              </span>
              <StatusBadge status={parcela.status} />
            </div>
            {parcela.pago_em && (
              <p className="mt-1 text-muted">
                Recebida em{' '}
                {new Date(parcela.pago_em).toLocaleDateString('pt-BR', {
                  timeZone: 'America/Sao_Paulo'
                })}{' '}
                ·{' '}
                {parcela.forma_pagamento ? FORMA_PAGAMENTO_LABEL[parcela.forma_pagamento] : 'Outro'}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {parcela.status === 'PENDENTE' ? (
                <Button
                  size="sm"
                  disabled={busy !== null}
                  loading={busy === parcela.id}
                  onClick={() => void save(parcela.id, true)}
                >
                  Confirmar recebimento
                </Button>
              ) : reverting === parcela.id ? (
                <>
                  <span>Reverter este recebimento?</span>
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busy !== null}
                    loading={busy === parcela.id}
                    onClick={() => void save(parcela.id, false)}
                  >
                    Confirmar reversão
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    onClick={() => setReverting(null)}
                  >
                    Cancelar
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => setReverting(parcela.id)}
                >
                  Reverter recebimento
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && (
        <Notice tone="error">
          <p>{error}</p>
        </Notice>
      )}
    </div>
  )
}
