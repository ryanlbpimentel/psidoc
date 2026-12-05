import type { ReactElement } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, MapPin, MessageCircle, Pencil, Play, Trash2, X } from 'lucide-react'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { formatBRL } from '@/shared/lib/format'
import { SESSION_STATUS_LABEL } from '../lib/calendar'
import { appointmentInterval, fmtActualDuration, fmtDateBr, fmtTime, isOngoing } from '../lib/time'
import type { Consulta } from '../types'

interface ConsultaDetailsDialogProps {
  consulta: Consulta
  now: number
  onClose: () => void
  onEdit: (consulta: Consulta) => void
  onDelete: (consulta: Consulta) => void
  onChangeLocation: (consulta: Consulta) => void
  onReminder: (consulta: Consulta) => void
  onStart: (consulta: Consulta) => void
  startDisabled: boolean
  starting: boolean
}

export function ConsultaDetailsDialog({
  consulta,
  now,
  onClose,
  onEdit,
  onDelete,
  onChangeLocation,
  onReminder,
  onStart,
  startDisabled,
  starting
}: ConsultaDetailsDialogProps): ReactElement {
  const ongoing = isOngoing(consulta)
  const canChange = consulta.status_sessao === 'AGENDADA'
  const interval = appointmentInterval(consulta)
  const reminderProblem =
    consulta.status_lembrete === 'FALHOU' ||
    (consulta.status_lembrete === 'ENVIANDO' &&
      consulta.lembrete_tentado_em !== null &&
      now - Date.parse(consulta.lembrete_tentado_em) >= 120_000)
  const reminderLabel =
    consulta.status_lembrete === 'ENVIADO'
      ? 'Enviado'
      : consulta.status_lembrete === 'ENVIANDO'
        ? 'Em envio'
        : consulta.status_lembrete === 'FALHOU'
          ? 'Falha no envio'
          : 'Envio automático pendente'
  return (
    <Modal open onClose={onClose} labelledBy="consulta-details-title" className="max-w-[540px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-caption text-muted">{SESSION_STATUS_LABEL[consulta.status_sessao]}</p>
          <h2 id="consulta-details-title" className="mt-1 text-lead font-bold text-ink">
            {consulta.paciente.nome}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-2 text-muted hover:bg-slate-100"
          aria-label="Fechar detalhes"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <dl className="mt-5 space-y-4 text-body">
        {consulta.status_sessao === 'FINALIZADA' && <div>
          <dt className="text-caption text-muted">Atendimento realizado</dt>
          <dd className="mt-1 font-semibold text-ink">{fmtDateBr(interval.inicio)} · {fmtTime(interval.inicio)} até {fmtTime(interval.fim)}{fmtDateBr(interval.inicio) !== fmtDateBr(interval.fim) ? ` de ${fmtDateBr(interval.fim)}` : ''}</dd>
          <dd className="mt-1 text-caption text-muted">{fmtActualDuration(consulta)} de atendimento, sem pausas</dd>
        </div>}
        <div>
          <dt className="flex items-center gap-2 text-caption text-muted">
            <CalendarDays className="size-4" aria-hidden /> Horário agendado
          </dt>
          <dd className="mt-1 font-semibold text-ink">
            {fmtDateBr(consulta.inicio_agendado)} · {fmtTime(consulta.inicio_agendado)} até{' '}
            {fmtTime(consulta.fim_agendado)}
            {fmtDateBr(consulta.inicio_agendado) !== fmtDateBr(consulta.fim_agendado)
              ? ` de ${fmtDateBr(consulta.fim_agendado)}`
              : ''}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-2 text-caption text-muted">
            <MapPin className="size-4" aria-hidden /> Local
          </dt>
          <dd className="mt-1 break-words text-ink">{consulta.local}</dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Cobrança</dt>
          <dd className="mt-1 text-ink">
            {consulta.id_pacote_paciente
              ? 'Sessão incluída no pacote'
              : formatBRL(consulta.valor_cobrado ?? 200)}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-muted">Lembrete</dt>
          <dd className="mt-1 text-ink">
            {!canChange && consulta.status_lembrete !== 'ENVIADO'
              ? 'Envio indisponível após o início da sessão'
              : reminderProblem
                ? 'Lembrete sem confirmação ou com falha'
                : reminderLabel}
          </dd>
        </div>
        {consulta.iniciada_em && (
          <div>
            <dt className="text-caption text-muted">Início real</dt>
            <dd className="mt-1 text-ink">
              {fmtDateBr(consulta.iniciada_em)} · {fmtTime(consulta.iniciada_em)}
            </dd>
          </div>
        )}
        {consulta.finalizada_em && (
          <div>
            <dt className="text-caption text-muted">Finalização</dt>
            <dd className="mt-1 text-ink">
              {fmtDateBr(consulta.finalizada_em)} · {fmtTime(consulta.finalizada_em)}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
        {canChange && (
          <Button
            size="sm"
            disabled={startDisabled}
            loading={starting}
            onClick={() => onStart(consulta)}
            title={startDisabled ? 'Finalize a sessão aberta para iniciar outra.' : undefined}
          >
            <Play className="size-4" aria-hidden /> Iniciar sessão
          </Button>
        )}
        {canChange && (
          <Button variant="outline" size="sm" onClick={() => onEdit(consulta)}>
            <Pencil className="size-4" aria-hidden /> Alterar sessão
          </Button>
        )}
        {consulta.status_sessao === 'FINALIZADA' && (
          <Button variant="outline" size="sm" onClick={() => onChangeLocation(consulta)}>
            <MapPin className="size-4" aria-hidden /> Alterar local
          </Button>
        )}
        {canChange && reminderProblem && (
          <Button variant="outline" size="sm" onClick={() => onReminder(consulta)}>
            <MessageCircle className="size-4" aria-hidden /> Reenviar ou copiar
          </Button>
        )}
        {canChange && (
          <Button variant="ghost" size="sm" onClick={() => onDelete(consulta)}>
            <Trash2 className="size-4" aria-hidden /> Excluir
          </Button>
        )}
      </div>
      <div className="mt-4 flex flex-wrap justify-end gap-3">
        {ongoing && (
          <Link
            to="/sessao"
            className="py-2 text-body font-semibold text-brand-700 hover:underline"
          >
            Ver sessão em andamento
          </Link>
        )}
        <Button variant="outline" size="sm" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </Modal>
  )
}
