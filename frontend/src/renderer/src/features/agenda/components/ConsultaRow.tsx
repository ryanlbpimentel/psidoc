import type { ReactElement } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/shared/lib/cn'
import { SESSION_STATUS_LABEL } from '../lib/calendar'
import { fmtTime } from '../lib/time'
import type { Consulta } from '../types'

interface ConsultaRowProps {
  consulta: Consulta
  highlighted?: boolean
  onSelect: (consulta: Consulta) => void
}

export function ConsultaRow({ consulta, highlighted, onSelect }: ConsultaRowProps): ReactElement {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(consulta)}
        aria-label={`Ver detalhes da sessão de ${consulta.paciente.nome}`}
        className={cn(
          'grid min-h-[72px] w-full cursor-pointer grid-cols-[112px_minmax(0,1fr)_112px_16px] items-center gap-x-4 rounded-xl border bg-surface px-4 py-3 text-left transition-colors hover:border-brand-700/40 hover:bg-brand-100/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700',
          highlighted ? 'border-brand-700/40 bg-brand-100/50' : 'border-line'
        )}
      >
        <span className="text-center text-body font-semibold whitespace-nowrap text-brand-700 tabular-nums">
          {fmtTime(consulta.inicio_agendado)} – {fmtTime(consulta.fim_agendado)}
        </span>
        <span className="min-w-0 text-left">
          <span className="block truncate text-body font-semibold text-ink">
            {consulta.paciente.nome}
          </span>
          <span className="block min-h-4 truncate text-caption text-muted">{consulta.local}</span>
        </span>
        <span className="text-center text-caption whitespace-nowrap text-muted">
          {SESSION_STATUS_LABEL[consulta.status_sessao]}
        </span>
        <ChevronRight className="size-4 justify-self-end text-muted" aria-hidden />
      </button>
    </li>
  )
}
