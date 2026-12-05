import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { CloudOff, Funnel, ReceiptText, RefreshCw } from 'lucide-react'
import { getErrorMessage } from '@/core/http/errors'
import { fmtYmdBr } from '@/features/agenda/lib/time'
import { Pager } from '@/shared/components/Pager'
import { StateCard } from '@/shared/components/StateCard'
import { Button } from '@/shared/components/ui/Button'
import { Modal } from '@/shared/components/ui/Modal'
import { SelectField } from '@/shared/components/ui/SelectField'
import { TextField } from '@/shared/components/ui/TextField'
import { useNow } from '@/shared/hooks/useNow'
import { formatBRL } from '@/shared/lib/format'
import { agruparPendencias, dataFinanceira } from '../lib/pendencias'
import { financeiroService } from '../services/financeiro.service'
import type {
  PagamentoSessao,
  PaginaPendencias,
  PendenciaFinanceira,
  SituacaoPendencia,
  TipoPendencia
} from '../types'
import { RegistrarPagamentoDialog } from './RegistrarPagamentoDialog'
import { RegistrarParcelaDialog } from './RegistrarParcelaDialog'

interface Filtros {
  situacao: SituacaoPendencia
  busca: string
  tipo: TipoPendencia | ''
  limite: number
}

const PADRAO: Filtros = { situacao: 'VENCIDAS', busca: '', tipo: '', limite: 10 }

export function PendenciasFinanceiras(): ReactElement {
  const [rascunho, setRascunho] = useState<Filtros>(PADRAO)
  const [filtros, setFiltros] = useState<Filtros>(PADRAO)
  const [pagina, setPagina] = useState(1)
  const [revisao, setRevisao] = useState(0)
  const [resultado, setResultado] = useState<{
    chave: string
    data?: PaginaPendencias
    erro?: string
  } | null>(null)
  const [editing, setEditing] = useState<PendenciaFinanceira | null>(null)
  const dia = dataFinanceira(new Date(useNow(60_000)))
  const chave = JSON.stringify([filtros, pagina, revisao, dia])

  useEffect(() => {
    const controller = new AbortController()
    financeiroService
      .pendencias(
        {
          situacao: filtros.situacao,
          busca: filtros.busca || undefined,
          tipo: filtros.tipo || undefined,
          pagina,
          limite: filtros.limite
        },
        controller.signal
      )
      .then((data) => {
        if (controller.signal.aborted) return
        if (pagina > data.total_paginas) {
          setPagina(data.total_paginas)
          return
        }
        setResultado({ chave, data })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setResultado({ chave, erro: getErrorMessage(error) })
      })
    return () => controller.abort()
  }, [filtros, pagina, chave])

  const carregando = resultado?.chave !== chave
  const data = carregando ? undefined : resultado?.data
  const erro = carregando ? undefined : resultado?.erro
  const atualizar = (): void => setRevisao((valor) => valor + 1)
  const aplicar = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setFiltros({
      situacao: rascunho.situacao,
      busca: rascunho.busca.trim(),
      tipo: rascunho.tipo,
      limite: rascunho.limite
    })
    setPagina(1)
  }
  const limpar = (): void => {
    setRascunho(PADRAO)
    setFiltros(PADRAO)
    setPagina(1)
  }

  return (
    <section className="mt-5 space-y-5" aria-label="Pendências financeiras" aria-busy={carregando}>
      <form
        onSubmit={aplicar}
        className="rounded-2xl border border-line bg-surface p-5"
        aria-label="Filtrar pendências"
      >
        <div className="grid items-end gap-4 @min-[520px]/page:grid-cols-2 @min-[1000px]/page:grid-cols-4">
          <SelectField
            label="Exibir cobranças"
            value={rascunho.situacao}
            onChange={(event) =>
              setRascunho((atual) => ({
                ...atual,
                situacao: event.target.value as SituacaoPendencia
              }))
            }
            options={[
              { value: 'VENCIDAS', label: 'Vencidas' },
              { value: 'EM_ABERTO', label: 'Todas em aberto (inclui futuras)' }
            ]}
          />
          <TextField
            label="Nome do paciente"
            value={rascunho.busca}
            maxLength={100}
            placeholder="Buscar paciente"
            onChange={(event) => setRascunho((atual) => ({ ...atual, busca: event.target.value }))}
          />
          <SelectField
            label="Tipo de cobrança"
            value={rascunho.tipo}
            onChange={(event) =>
              setRascunho((atual) => ({ ...atual, tipo: event.target.value as Filtros['tipo'] }))
            }
            options={[
              { value: '', label: 'Todos os tipos' },
              { value: 'SESSAO', label: 'Sessões sem plano' },
              { value: 'PARCELA_SESSAO', label: 'Parcelas de sessão' },
              { value: 'PARCELA_PACOTE', label: 'Parcelas de pacote' }
            ]}
          />
          <SelectField
            label="Cobranças por página"
            value={rascunho.limite}
            onChange={(event) =>
              setRascunho((atual) => ({ ...atual, limite: Number(event.target.value) }))
            }
            options={[10, 20, 50].map((valor) => ({ value: String(valor), label: String(valor) }))}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button type="submit">
            <Funnel className="size-4" aria-hidden /> Aplicar filtros
          </Button>
          <Button variant="outline" onClick={limpar}>
            Limpar filtros
          </Button>
          <Button variant="ghost" onClick={atualizar} disabled={carregando}>
            <RefreshCw className="size-4" aria-hidden /> Atualizar
          </Button>
        </div>
        <p className="mt-3 text-caption text-muted">
          Mais antigas primeiro, sem limite de período. Sessões sem plano usam a data agendada;
          parcelas usam o vencimento. Vencidas considera apenas dias anteriores a hoje e sessões já
          finalizadas.
        </p>
      </form>

      {carregando ? (
        <p role="status" className="py-10 text-center text-body text-muted">
          Carregando pendências…
        </p>
      ) : erro ? (
        <StateCard
          icon={CloudOff}
          tone="danger"
          title="Não foi possível carregar as pendências"
          actions={
            <Button variant="outline" onClick={atualizar}>
              Tentar novamente
            </Button>
          }
        >
          {erro}
        </StateCard>
      ) : data ? (
        <>
          <div
            className="grid gap-3 @min-[440px]/page:grid-cols-2 @min-[900px]/page:grid-cols-4"
            aria-label="Resumo das cobranças filtradas"
          >
            {[
              { label: 'Total em aberto', valor: data.resumo.valor_total },
              { label: 'Vencido', valor: data.resumo.valor_vencido },
              { label: 'Vence hoje', valor: data.resumo.valor_hoje },
              { label: 'Vencimentos futuros', valor: data.resumo.valor_futuro }
            ].map((resumo) => (
              <div key={resumo.label} className="rounded-2xl border border-line bg-surface p-4">
                <p className="text-caption text-muted">{resumo.label}</p>
                <p className="mt-1 text-lead font-bold text-ink">{formatBRL(resumo.valor)}</p>
              </div>
            ))}
          </div>
          {data.resumo.valor_previsto > 0 && (
            <p className="text-caption text-muted">
              Do total, {formatBRL(data.resumo.valor_previsto)} são previsões de sessões ainda não
              finalizadas. Os valores podem mudar após o atendimento.
            </p>
          )}
          {data.total === 0 ? (
            <StateCard
              icon={ReceiptText}
              title={
                filtros.busca || filtros.tipo
                  ? 'Nenhuma cobrança encontrada'
                  : filtros.situacao === 'VENCIDAS'
                    ? 'Nenhuma cobrança vencida'
                    : 'Nenhuma cobrança em aberto'
              }
            >
              {filtros.busca || filtros.tipo
                ? 'Altere os filtros para consultar outras cobranças.'
                : filtros.situacao === 'VENCIDAS'
                  ? 'Escolha “Todas em aberto” para acompanhar também os pagamentos de hoje e futuros.'
                  : 'Não há valores pendentes para os pacientes deste profissional.'}
            </StateCard>
          ) : (
            <>
              <p className="text-caption text-muted">
                {data.total} {data.total === 1 ? 'cobrança' : 'cobranças'} · {data.resumo.pacientes}{' '}
                {data.resumo.pacientes === 1 ? 'paciente' : 'pacientes'} · Agrupado por{' '}
                {data.agrupamento === 'MES'
                  ? 'mês'
                  : data.agrupamento === 'SEMANA'
                    ? 'semana'
                    : 'dia'}
              </p>
              <div className="space-y-6">
                {agruparPendencias(data.itens, data.agrupamento).map((grupo) => (
                  <section key={grupo.chave} aria-label={grupo.titulo}>
                    <h2 className="mb-2.5 text-body font-bold text-ink">{grupo.titulo}</h2>
                    <ul className="@container/charges divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                      {grupo.itens.map((item) => (
                        <li
                          key={item.id}
                          className="grid grid-cols-[minmax(0,1fr)_128px_176px] items-center gap-4 p-4 sm:px-5 @min-[900px]/charges:grid-cols-[minmax(0,1fr)_128px_128px_176px]"
                        >
                          <div className="col-span-3 min-w-0 @min-[900px]/charges:col-span-1">
                            <p className="text-body font-semibold text-ink">{item.paciente.nome}</p>
                            <p className="mt-0.5 text-caption text-muted">
                              {item.descricao}
                              {item.id_consulta ? ` · sessão #${item.id_consulta}` : ''}
                            </p>
                            <p className="mt-1 text-caption text-muted">
                              {item.tipo === 'SESSAO' ? 'Data da sessão' : 'Vencimento'}:{' '}
                              {fmtYmdBr(item.vencimento)}
                            </p>
                          </div>
                          <span
                            className={`justify-self-center rounded-full px-3 py-1 text-center text-caption font-semibold whitespace-nowrap ${!item.prevista && item.vencimento < data.hoje ? 'bg-amber-100 text-amber-800' : 'bg-brand-100 text-brand-700'}`}
                          >
                            {item.prevista
                              ? 'Sessão a realizar'
                              : item.vencimento < data.hoje
                                ? 'Vencida'
                                : item.vencimento === data.hoje
                                  ? 'Vence hoje'
                                  : 'A vencer'}
                          </span>
                          <div className="text-right whitespace-nowrap tabular-nums">
                            <p className="text-body font-bold text-ink">{formatBRL(item.valor)}</p>
                            <p className="text-caption text-muted">Em aberto</p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="w-full whitespace-nowrap"
                            onClick={() => setEditing(item)}
                            aria-label={`Registrar pagamento de ${item.paciente.nome}: ${item.descricao}`}
                          >
                            Registrar pagamento
                          </Button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="text-caption text-muted">
                  Exibindo {(data.pagina - 1) * data.limite + 1}–
                  {Math.min(data.pagina * data.limite, data.total)} de {data.total} cobranças ·
                  Página {data.pagina} de {data.total_paginas}
                </p>
                <div className="max-w-full overflow-x-auto">
                  <Pager page={data.pagina} totalPages={data.total_paginas} onChange={setPagina} />
                </div>
              </div>
            </>
          )}
        </>
      ) : null}
      {editing?.tipo === 'PARCELA_PACOTE' ? (
        <RegistrarParcelaDialog
          parcela={{
            id: editing.id_parcela!,
            numero: editing.numero_parcela!,
            vencimento: editing.vencimento,
            valor: editing.valor,
            status: 'PENDENTE',
            pago_em: null,
            forma_pagamento: null
          }}
          onClose={() => setEditing(null)}
          onSaved={atualizar}
        />
      ) : editing ? (
        <PagamentoPendenteDialog
          key={editing.id}
          item={editing}
          onClose={() => setEditing(null)}
          onSaved={atualizar}
        />
      ) : null}
    </section>
  )
}

function PagamentoPendenteDialog({
  item,
  onClose,
  onSaved
}: {
  item: PendenciaFinanceira
  onClose: () => void
  onSaved: () => void
}): ReactElement {
  const [sessao, setSessao] = useState<PagamentoSessao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    financeiroService
      .pagamentoSessao(item.id_consulta!, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSessao(data)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setErro(getErrorMessage(error))
      })
    return () => controller.abort()
  }, [item.id_consulta, tentativa])
  if (sessao)
    return (
      <RegistrarPagamentoDialog
        sessao={sessao}
        pacienteNome={item.paciente.nome}
        onClose={onClose}
        onSaved={(atualizada) => {
          setSessao(atualizada)
          onSaved()
        }}
      />
    )
  return (
    <Modal open onClose={onClose} labelledBy="pendencia-pagamento-title" className="max-w-[460px]">
      <h2 id="pendencia-pagamento-title" className="text-lead font-bold text-ink">
        Pagamento de {item.paciente.nome}
      </h2>
      {erro ? (
        <p role="alert" className="mt-4 text-body text-danger">
          {erro}
        </p>
      ) : (
        <p role="status" className="mt-4 text-body text-muted">
          Carregando pagamento…
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
        {erro && (
          <Button
            onClick={() => {
              setErro(null)
              setTentativa((valor) => valor + 1)
            }}
          >
            Tentar novamente
          </Button>
        )}
      </div>
    </Modal>
  )
}
