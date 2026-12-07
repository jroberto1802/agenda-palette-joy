import { CornerDownRight, RefreshCw } from "lucide-react";
import { ProfileAvatar } from "@/components/common/profile-avatar";
import { TarefaRecorrenciaBadge } from "@/components/tarefas/recorrencia-ocorrencia-badge";
import { Badge } from "@/components/ui/badge";
import { ITEM_CONCLUIDO_CLASS } from "@/lib/layout";
import { cn } from "@/lib/utils";
import type { BuscaSubtarefaResult, BuscaTarefaResult } from "@/services/busca";
import { startOfTodayLocal, toLocalDateKey } from "@/utils/agenda-datas";
import { formatDate } from "@/utils/formatters";
import { previewText } from "@/utils/texto";
import { TAREFA_PRIORIDADE_COLORS, TAREFA_PRIORIDADE_DOT } from "@/utils/tarefas";
import type { TarefaPrioridade } from "@/types";

const MAX_AVATARES = 3;

function isPrioridade(value: string | null | undefined): value is TarefaPrioridade {
  return !!value && value in TAREFA_PRIORIDADE_COLORS;
}

function isAtrasada(dataInicio: string | null | undefined): boolean {
  const key = toLocalDateKey(dataInicio);
  const hoje = toLocalDateKey(startOfTodayLocal());
  return !!key && !!hoje && key < hoje;
}

type Props =
  | { kind: "tarefa"; item: BuscaTarefaResult; onClick: () => void }
  | { kind: "subtarefa"; item: BuscaSubtarefaResult; onClick: () => void };

/** Card de resultado da busca para Tarefa/Subtarefa (leve: sem dnd/menu). */
export function BuscaResultCard(props: Props) {
  const { item, onClick } = props;
  const tarefa = props.kind === "tarefa" ? props.item : null;
  const subtarefa = props.kind === "subtarefa" ? props.item : null;

  const concluida = !!item.concluida;
  const preview = previewText(item.trecho);
  const prioridade = tarefa && isPrioridade(tarefa.prioridade) ? tarefa.prioridade : null;
  const pessoas = tarefa?.responsaveis ?? [];
  const extras = Math.max(0, pessoas.length - MAX_AVATARES);
  const data = tarefa?.data_inicio ?? null;
  const atrasada = isAtrasada(data);
  const tarefaMae = subtarefa?.tarefa_titulo?.trim() || null;

  const temBadges =
    !!tarefa &&
    (!!prioridade ||
      !!tarefa.setor ||
      !!tarefa.projeto ||
      tarefa.serie_modelo ||
      (!!tarefa.serie_raiz_id && tarefa.serie_raiz_id !== tarefa.id));
  const temRodape = pessoas.length > 0 || !!data;

  return (
    <button
      type="button"
      data-busca-key={`${props.kind}-${item.id}`}
      onClick={onClick}
      className={cn(
        "flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        concluida && ITEM_CONCLUIDO_CLASS,
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden
          className={cn(
            "h-3.5 w-3.5 shrink-0 rounded-full border-2",
            concluida
              ? "border-emerald-500 bg-emerald-500"
              : "border-muted-foreground/50 bg-transparent",
          )}
        />
        <span className="sr-only">{concluida ? "Concluída:" : "Aberta:"}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.titulo}</span>
      </span>

      {subtarefa && tarefaMae && (
        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <CornerDownRight className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">em {tarefaMae}</span>
        </span>
      )}

      {tarefa && temBadges && (
        <span className="flex min-w-0 flex-wrap items-center gap-1 overflow-hidden">
          {prioridade && (
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 gap-1 px-1.5 py-0 text-[10px]",
                TAREFA_PRIORIDADE_COLORS[prioridade],
              )}
            >
              <span
                aria-hidden
                className={cn("h-1.5 w-1.5 rounded-full", TAREFA_PRIORIDADE_DOT[prioridade])}
              />
              {prioridade}
            </Badge>
          )}
          {tarefa.serie_modelo && (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0 text-[10px] text-emerald-700 dark:text-emerald-300"
            >
              <RefreshCw className="h-3 w-3" aria-hidden />
              Série recorrente
            </Badge>
          )}
          <TarefaRecorrenciaBadge
            tarefa={{
              id: tarefa.id,
              serie_raiz_id: tarefa.serie_raiz_id ?? null,
              data_inicio: tarefa.data_inicio ?? null,
              recorrencia_data_origem: tarefa.recorrencia_data_origem ?? null,
            }}
          />
          {tarefa.setor && (
            <Badge
              variant="outline"
              className="max-w-[8rem] shrink truncate px-1.5 py-0 text-[10px]"
            >
              {tarefa.setor.nome}
            </Badge>
          )}
          {tarefa.projeto && (
            <Badge
              variant="secondary"
              className="max-w-[10rem] shrink truncate px-1.5 py-0 text-[10px]"
            >
              {tarefa.projeto.nome}
            </Badge>
          )}
        </span>
      )}

      {preview && (
        <span className="line-clamp-1 text-xs text-muted-foreground">{preview}</span>
      )}

      {temRodape && (
        <span className="flex min-w-0 items-center justify-between gap-2">
          {pessoas.length > 0 ? (
            <span className="flex shrink-0 items-center">
              <span className="flex -space-x-1.5">
                {pessoas.slice(0, MAX_AVATARES).map((p) => (
                  <ProfileAvatar
                    key={p.id}
                    name={p.nome_completo}
                    avatarUrl={p.avatar_url}
                    className="h-5 w-5 border-2 border-card"
                    fallbackClassName="text-[9px]"
                  />
                ))}
              </span>
              {extras > 0 && (
                <span className="ml-1.5 text-[10px] font-medium text-muted-foreground">
                  +{extras}
                </span>
              )}
            </span>
          ) : (
            <span />
          )}
          {data && (
            <span
              className={cn(
                "shrink-0 text-[11px] tabular-nums",
                atrasada
                  ? "font-medium text-red-600 dark:text-red-400"
                  : "text-muted-foreground",
              )}
              title={atrasada ? "Atrasada" : undefined}
            >
              {formatDate(data)}
            </span>
          )}
        </span>
      )}
    </button>
  );
}
