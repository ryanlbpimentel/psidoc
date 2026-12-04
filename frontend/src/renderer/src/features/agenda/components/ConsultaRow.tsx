import { Link } from 'react-router-dom'
import { ArrowRight, MessageCircle, Pencil, Trash2, Play, MapPin } from 'lucide-react'
import { Button } from '@/shared/components/ui/Button'
import { cn } from '@/shared/lib/cn'
import { durationMin, fmtRange, fmtTime, isOngoing } from '../lib/time'
import type { Consulta } from '../types'

interface ConsultaRowProps {
  consulta: Consulta
  highlighted?: boolean
  onReminder: (consulta: Consulta) => void
  onEdit: (consulta: Consulta) => void
  onDelete: (consulta: Consulta) => void
  onChangeLocation: (consulta: Consulta) => void
  onStart: (consulta: Consulta) => void
  startDisabled: boolean
  starting: boolean
}

export function ConsultaRow({ consulta, highlighted, onReminder, onEdit, onDelete, onChangeLocation, onStart, startDisabled, starting }: ConsultaRowProps) {
  const ongoing = isOngoing(consulta)
  return (
    <li
      className={cn(
        'flex items-center gap-4 rounded-2xl border bg-surface px-5 py-3.5 transition-colors',
        highlighted ? 'border-brand-700/40 bg-brand-100/50' : 'border-line'
      )}
    >
      <div className="w-[108px] shrink-0">
        <p className="text-body font-bold text-brand-700">{fmtRange(consulta)}</p>
        {consulta.inicio !== consulta.inicio_agendado && <p className="text-caption text-muted">Previsto · agendado {fmtTime(consulta.inicio_agendado)}</p>}
        <p className="text-caption text-muted">{durationMin(consulta)} minutos</p>
      </div>
      <span aria-hidden className="h-9 w-px shrink-0 bg-line" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-bold text-ink">{consulta.paciente.nome}</p>
        <p className="truncate text-caption text-muted">{consulta.local}</p>
      </div>
      {ongoing && <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-caption font-medium text-emerald-700">{consulta.status_sessao === 'PAUSADA' ? 'Pausada' : 'Em andamento'}</span>}
      {consulta.status_sessao === 'FINALIZADA' && <span className="text-caption text-muted">Finalizada</span>}
      {consulta.status_sessao === 'AGENDADA' && <Button size="sm" disabled={startDisabled} loading={starting} onClick={() => onStart(consulta)} title={startDisabled ? 'Finalize a sessão aberta para iniciar outra.' : undefined}><Play className="size-4" aria-hidden /> Iniciar</Button>}
      <Button variant="outline" size="sm" onClick={() => onReminder(consulta)} className="shrink-0">
        <MessageCircle className="size-4" aria-hidden /> Enviar lembrete
      </Button>
      {(consulta.status_sessao === 'AGENDADA' || consulta.status_sessao === 'FINALIZADA') && <Button variant="ghost" size="sm" onClick={() => onChangeLocation(consulta)} aria-label={`Alterar local da sessão de ${consulta.paciente.nome}`} title="Alterar local"><MapPin className="size-4" aria-hidden /></Button>}
      {consulta.status_sessao === 'AGENDADA' && <>
        <Button variant="ghost" size="sm" onClick={() => onEdit(consulta)} aria-label={`Alterar data da sessão de ${consulta.paciente.nome}`}><Pencil className="size-4" aria-hidden /></Button>
        <Button variant="ghost" size="sm" onClick={() => onDelete(consulta)} aria-label={`Excluir sessão de ${consulta.paciente.nome}`}><Trash2 className="size-4" aria-hidden /></Button>
      </>}
      <Link
        to={ongoing ? '/sessao' : `/pacientes/${consulta.id_paciente}`}
        className="flex w-[104px] shrink-0 items-center justify-end gap-1 text-body font-semibold text-brand-700 hover:underline"
      >
        {ongoing ? 'Ver sessão' : 'Ver detalhes'} <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </li>
  )
}
