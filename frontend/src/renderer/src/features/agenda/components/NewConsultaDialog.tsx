import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarPlus, Clock, MapPin, X } from 'lucide-react'
import { normalizeError } from '@/core/http/errors'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { Notice } from '@/shared/components/ui/Notice'
import { PickerField } from '@/shared/components/ui/PickerField'
import { TextField } from '@/shared/components/ui/TextField'
import { SelectField } from '@/shared/components/ui/SelectField'
import { financeiroService } from '@/features/financeiro/services/financeiro.service'
import { maskMoney, parseMoney } from '@/features/financeiro/lib/format'
import type { PacotePaciente } from '@/features/financeiro/types'
import { consultaSchema, type ConsultaValues } from '../schemas'
import { consultaService } from '../services/consulta.service'
import { describeConflict, type ConflictInfo } from '../lib/conflict'
import { addMinutesIso, combineToIso, fmtDateBr, fmtDuration, fmtTime, limitDurationInput, parseDuration } from '../lib/time'
import type { Consulta } from '../types'
import { PatientCombobox } from './PatientCombobox'

interface NewConsultaDialogProps {
  open: boolean
  defaultDate: string // AAAA-MM-DD
  defaultTime?: string // HH:mm; preenchido ao clicar na grade.
  onClose: () => void
  onCreated: (consulta: Consulta) => void
}

export function NewConsultaDialog({ open, defaultDate, defaultTime = '', onClose, onCreated }: NewConsultaDialogProps) {
  const [conflict, setConflict] = useState<ConflictInfo | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [pacotes, setPacotes] = useState<PacotePaciente[]>([])
  const [pacoteId, setPacoteId] = useState('')
  const {
    register, control, handleSubmit, reset, watch,
    formState: { errors, isSubmitting }
  } = useForm<ConsultaValues>({
    resolver: zodResolver(consultaSchema),
    defaultValues: { paciente: null, data: defaultDate, hora: defaultTime, local: '', valor: 'R$ 200,00', duracao_horas: '1', duracao_minutos: '0' }
  })

  useEffect(() => {
    if (open) {
      reset({ paciente: null, data: defaultDate, hora: defaultTime, local: '', valor: 'R$ 200,00', duracao_horas: '1', duracao_minutos: '0' })
      setConflict(null)
      setServerError(null)
      setPacotes([])
      setPacoteId('')
    }
  }, [open, defaultDate, defaultTime, reset])

  const [data, hora, hours, minutes] = watch(['data', 'hora', 'duracao_horas', 'duracao_minutos'])
  const pacienteId = watch('paciente')?.id
  useEffect(() => {
    if (!open || !pacienteId) return
    let cancelled = false
    setPacotes([])
    setPacoteId('')
    financeiroService.pacotesDoPaciente(pacienteId).then((result) => {
      if (!cancelled) setPacotes(result.filter((pacote) => pacote.sessoes_utilizadas < pacote.quantidade_sessoes))
    }).catch(() => { if (!cancelled) setPacotes([]) })
    return () => { cancelled = true }
  }, [open, pacienteId])
  const duration = parseDuration(hours, minutes)
  const end = data && hora && duration !== null ? addMinutesIso(combineToIso(data, hora), duration) : null
  const endLabel = end ? `${fmtDateBr(end)} às ${fmtTime(end)}` : null
  const hasErrors = Object.keys(errors).length > 0

  const onSubmit = handleSubmit(async (values) => {
    setConflict(null)
    setServerError(null)
    if (!values.paciente) return
    const inicio = combineToIso(values.data, values.hora)
    try {
      const created = await consultaService.schedule({ pacienteId: values.paciente.id, inicio, local: values.local.trim(), duracaoMinutos: Number(values.duracao_horas) * 60 + Number(values.duracao_minutos), pacoteId: pacoteId || undefined, valor: parseMoney(values.valor) })
      onCreated({ ...created, paciente: { nome: values.paciente.nome } })
      onClose()
    } catch (error) {
      const err = normalizeError(error)
      if (err.status === 409) setConflict(await describeConflict(inicio, err.message, Number(values.duracao_horas) * 60 + Number(values.duracao_minutos)))
      else setServerError(err.message)
    }
  })

  const close = () => !isSubmitting && onClose()

  return (
    <Modal open={open} onClose={close} labelledBy="new-consulta-title" className="max-w-[500px]">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
          <CalendarPlus className="size-5" aria-hidden />
        </span>
        <h2 id="new-consulta-title" className="flex-1 text-lead font-bold text-ink">Nova consulta</h2>
        <button type="button" onClick={close} aria-label="Fechar janela" className="cursor-pointer rounded-lg p-1.5 text-muted transition hover:bg-slate-100 hover:text-ink">
          <X className="size-4" />
        </button>
      </div>
      <p className="mt-4 text-body text-muted">Informe o paciente, o início, a duração e o local do atendimento.</p>
      <p className="mt-0.5 text-caption text-muted">* Campos obrigatórios</p>

      <form onSubmit={onSubmit} noValidate className="mt-3 space-y-4">
        <Controller
          control={control}
          name="paciente"
          render={({ field }) => <PatientCombobox value={field.value} onChange={field.onChange} error={errors.paciente?.message} />}
        />
        {pacotes.length > 0 && <SelectField label="Cobrança da consulta" value={pacoteId} onChange={(event) => setPacoteId(event.target.value)} options={[{ value: '', label: 'Sessão avulsa' }, ...pacotes.map((pacote) => ({ value: pacote.id, label: `Pacote de ${pacote.quantidade_sessoes} sessões · ${pacote.sessoes_utilizadas} utilizadas` }))]} />}
        <div className="grid grid-cols-2 gap-3">
          <PickerField label="Data de início *" type="date" error={errors.data?.message} {...register('data')} />
          <PickerField label="Hora de início *" type="time" error={errors.hora?.message} {...register('hora')} />
        </div>
        <fieldset>
          <legend className="mb-2 text-body font-medium text-ink">Duração da sessão *</legend>
          <div className="grid grid-cols-2 gap-3">
            <Controller control={control} name="duracao_horas" render={({ field }) => <TextField label="Horas" type="number" min={0} max={10} step={1} error={errors.duracao_horas?.message} {...field} onChange={(event) => field.onChange(limitDurationInput(event.target.value, 10))} />} />
            <Controller control={control} name="duracao_minutos" render={({ field }) => <TextField label="Minutos" type="number" min={0} max={59} step={1} error={errors.duracao_minutos?.message} {...field} onChange={(event) => field.onChange(limitDurationInput(event.target.value, 59))} />} />
          </div>
        </fieldset>
        <TextField label="Local *" placeholder="Informe o local" trailing={<MapPin className="size-4 text-ink" aria-hidden />} error={errors.local?.message} {...register('local')} />
        {!pacoteId && <Controller control={control} name="valor" render={({ field }) => <TextField label="Valor da sessão (R$) *" inputMode="numeric" value={field.value} onChange={(event) => field.onChange(maskMoney(event.target.value))} onBlur={field.onBlur} ref={field.ref} error={errors.valor?.message} />} />}

        <Notice tone="info" icon={Clock} className="bg-brand-100/60 text-slate-600">
          <p className="font-semibold text-brand-900">Duração: {duration === null ? 'Informe horas e minutos' : fmtDuration(duration)}</p>
          <p>{endLabel ? `Término previsto: ${endLabel} · calculado a partir do início` : 'Informe o início para calcular o término.'}</p>
        </Notice>

        {conflict && (
          <Notice tone="error">
            <p className="font-semibold">{conflict.title}</p>
            <p>{conflict.detail}</p>
          </Notice>
        )}
        {serverError && <Notice tone="error">{serverError}</Notice>}
        {hasErrors && !conflict && !serverError && <span className="sr-only" role="alert">Preencha os campos indicados para continuar.</span>}

        <div className="flex justify-end gap-2.5 border-t border-line pt-4">
          <Button variant="outline" onClick={close} disabled={isSubmitting}>Cancelar</Button>
          <Button type="submit" loading={isSubmitting}>Agendar consulta</Button>
        </div>
      </form>
    </Modal>
  )
}
