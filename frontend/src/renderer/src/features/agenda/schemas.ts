import { z } from 'zod'
import { parseMoney } from '@/features/financeiro/lib/format'
import { parseDuration } from './lib/time'

export const consultaSchema = z.object({
  // Começa nulo (nenhum paciente escolhido). O `: boolean` evita que o TS estreite o tipo e quebre o resolver.
  paciente: z
    .custom<{ id: string; nome: string } | null>()
    .refine((v): boolean => v !== null && v !== undefined, { message: 'Selecione o paciente da consulta.' }),
  data: z.string().min(1, 'Informe a data de início.'),
  hora: z.string().min(1, 'Informe a hora de início.'),
  duracao_horas: z.string().regex(/^\d+$/, 'Informe horas inteiras entre 0 e 10.').refine((value) => Number(value) <= 10, 'Informe no máximo 10 horas.'),
  duracao_minutos: z.string().regex(/^\d+$/, 'Informe minutos inteiros entre 0 e 59.').refine((value) => Number(value) <= 59, 'Informe minutos entre 0 e 59.'),
  valor: z.string().refine((value) => parseMoney(value) > 0, 'Informe um valor maior que zero.'),
  local: z.string().trim().min(1, 'Informe o local do atendimento.').max(255, 'O local deve ter no máximo 255 caracteres.')
}).refine((values) => parseDuration(values.duracao_horas, values.duracao_minutos) !== null, {
  message: 'A duração deve ser de 1 minuto a 10 horas e 59 minutos.',
  path: ['duracao_minutos']
})

export type ConsultaValues = z.infer<typeof consultaSchema>
