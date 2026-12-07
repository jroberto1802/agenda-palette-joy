import { useNavigate } from "@tanstack/react-router";
import {
  ClipboardList,
  FolderKanban,
  ListTodo,
  Megaphone,
  MessageSquare,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useRef, type ComponentType, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BuscaResultCard } from "@/components/busca/busca-result-card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBusca } from "@/contexts/busca-context";
import { useBuscaConteudo } from "@/hooks/use-busca";
import { ITEM_CONCLUIDO_CLASS } from "@/lib/layout";
import { getSupabaseErrorMessage } from "@/lib/supabase-errors";
import { cn } from "@/lib/utils";
import { previewText } from "@/utils/texto";
import {
  countBuscaResultados,
  type BuscaAvisoResult,
  type BuscaComentarioResult,
  type BuscaProjetoResult,
  type BuscaResultados,
  type BuscaSubtarefaResult,
  type BuscaTarefaResult,
} from "@/services/busca";

export function BuscaDialog() {
  const navigate = useNavigate();
  const {
    open,
    setOpen: onOpenChange,
    termo,
    setTermo,
    setRetorno,
    saveScrollTop,
    consumeRestore,
  } = useBusca();
  const scrollRef = useRef<HTMLDivElement>(null);
  const { data, isFetching, isPending, isError, error, enabled, termoDebounced } =
    useBuscaConteudo(termo, open);

  // Reabertura via "Voltar à pesquisa": restaura scroll e foca o último item aberto.
  // (O termo já vem do contexto e o resultado do cache, sem nova requisição.)
  useEffect(() => {
    if (!open) return;
    const restore = consumeRestore();
    if (!restore) return;
    const frame = requestAnimationFrame(() => {
      const container = scrollRef.current;
      if (!container) return;
      container.scrollTop = restore.scrollTop;
      if (!restore.itemKey) return;
      const el = Array.from(
        container.querySelectorAll<HTMLElement>("[data-busca-key]"),
      ).find((node) => node.dataset.buscaKey === restore.itemKey);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, consumeRestore]);

  const resultados = data ?? emptyResultados();
  const total = countBuscaResultados(resultados);
  // Skeleton só sem dados para mostrar; com resultados anteriores eles permanecem visíveis.
  const showSkeleton = isPending || (isFetching && total === 0);
  const showEmpty = enabled && !isFetching && !isError && total === 0;

  const goTo = (
    navigateFn: () => void,
    retorno?: { tarefaId: string; subtarefaId?: string | null },
    itemKey?: string,
  ) => {
    // Retorno ANTES de fechar/navegar: com retorno pendente o termo não é zerado.
    if (retorno) setRetorno(retorno, itemKey ?? null);
    onOpenChange(false);
    navigateFn();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:rounded-xl">
        <DialogHeader className="shrink-0 space-y-3 border-b px-5 pb-4 pt-5 text-left">
          <DialogTitle>Buscar</DialogTitle>
          <DialogDescription>
            Localize projetos, tarefas abertas, subtarefas, avisos e comentários.
          </DialogDescription>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={termo}
              onChange={(e) => setTermo(e.target.value)}
              placeholder="Digite uma palavra-chave ou frase..."
              className="h-11 pl-9 text-base"
            />
          </div>
        </DialogHeader>

        <div
          ref={scrollRef}
          onScroll={(e) => saveScrollTop(e.currentTarget.scrollTop)}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
        >
          {!enabled && (
            <p className="text-sm text-muted-foreground">
              Digite pelo menos 2 caracteres para iniciar a busca.
            </p>
          )}

          {enabled && showSkeleton && (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 rounded-xl" />
              ))}
            </div>
          )}

          {isError && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              Erro ao buscar: {getSupabaseErrorMessage(error as Error)}
            </div>
          )}

          {showEmpty && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <Search className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Nenhum resultado para &quot;{termoDebounced}&quot;.
              </p>
            </div>
          )}

          {enabled && !showSkeleton && !isError && total > 0 && (
            <div className="space-y-5 pb-2">
              <ResultGroup
                title="Projetos"
                icon={FolderKanban}
                count={resultados.projetos.length}
              >
                {resultados.projetos.map((item) => (
                  <ResultButton
                    key={item.id}
                    title={item.nome}
                    onClick={() =>
                      goTo(() =>
                        navigate({
                          to: "/projetos/$projetoId",
                          params: { projetoId: item.id },
                        }),
                      )
                    }
                  />
                ))}
              </ResultGroup>

              <ResultGroup
                title="Tarefas"
                icon={ClipboardList}
                count={resultados.tarefas.length}
              >
                {resultados.tarefas.map((item) => (
                  <BuscaResultCard
                    key={item.id}
                    kind="tarefa"
                    item={item}
                    onClick={() =>
                      goTo(
                        () =>
                          navigate({
                            to: "/tarefas",
                            search: { tarefaId: item.id },
                          }),
                        { tarefaId: item.id },
                        `tarefa-${item.id}`,
                      )
                    }
                  />
                ))}
              </ResultGroup>

              <ResultGroup
                title="Subtarefas"
                icon={ListTodo}
                count={resultados.subtarefas.length}
              >
                {resultados.subtarefas.map((item) => (
                  <BuscaResultCard
                    key={item.id}
                    kind="subtarefa"
                    item={item}
                    onClick={() =>
                      goTo(
                        () =>
                          navigate({
                            to: "/tarefas",
                            search: {
                              tarefaId: item.tarefa_id,
                              subtarefaId: item.id,
                            },
                          }),
                        { tarefaId: item.tarefa_id, subtarefaId: item.id },
                        `subtarefa-${item.id}`,
                      )
                    }
                  />
                ))}
              </ResultGroup>

              <ResultGroup title="Avisos" icon={Megaphone} count={resultados.avisos.length}>
                {resultados.avisos.map((item) => (
                  <ResultButton
                    key={item.id}
                    title={item.titulo}
                    subtitle={item.trecho}
                    onClick={() =>
                      goTo(() =>
                        navigate({
                          to: "/avisos",
                          search: { avisoId: item.id },
                        }),
                      )
                    }
                  />
                ))}
              </ResultGroup>

              <ResultGroup
                title="Comentários"
                icon={MessageSquare}
                count={resultados.comentarios.length}
              >
                {resultados.comentarios.map((item) => (
                  <ResultButton
                    key={`${item.origem}-${item.id}`}
                    dataKey={`comentario-${item.origem}-${item.id}`}
                    title={item.contexto}
                    subtitle={item.trecho}
                    onClick={() =>
                      goTo(
                        () =>
                          navigate({
                            to: "/tarefas",
                            search: {
                              tarefaId: item.tarefa_id,
                              aba: "comentarios",
                              comentarioId: item.id,
                              ...(item.origem === "subtarefa" && item.subtarefa_id
                                ? { subtarefaId: item.subtarefa_id }
                                : {}),
                            },
                          }),
                        {
                          tarefaId: item.tarefa_id,
                          subtarefaId:
                            item.origem === "subtarefa" ? item.subtarefa_id : null,
                        },
                        `comentario-${item.origem}-${item.id}`,
                      )
                    }
                  />
                ))}
              </ResultGroup>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function emptyResultados(): BuscaResultados {
  return {
    projetos: [] as BuscaProjetoResult[],
    tarefas: [] as BuscaTarefaResult[],
    subtarefas: [] as BuscaSubtarefaResult[],
    avisos: [] as BuscaAvisoResult[],
    comentarios: [] as BuscaComentarioResult[],
  };
}

function ResultGroup({
  title,
  icon: Icon,
  count,
  children,
}: {
  title: string;
  icon: ComponentType<{ className?: string }>;
  count: number;
  children: ReactNode;
}) {
  if (count === 0) return null;

  return (
    <section className="space-y-2">
      <div className="sticky top-0 z-10 -mx-1 flex items-center gap-2 bg-background px-1 py-1.5">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">
          {title}{" "}
          <span className="font-normal text-muted-foreground">({count})</span>
        </h2>
      </div>
      <div className="divide-y rounded-xl border bg-card">{children}</div>
    </section>
  );
}

function ResultButton({
  title,
  subtitle,
  onClick,
  concluida = false,
  dataKey,
}: {
  title: string;
  subtitle?: string | null;
  onClick: () => void;
  concluida?: boolean;
  dataKey?: string;
}) {
  const preview = useMemo(() => previewText(subtitle), [subtitle]);

  return (
    <button
      type="button"
      data-busca-key={dataKey}
      onClick={onClick}
      className={cn(
        "flex w-full flex-col gap-0.5 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        concluida && ITEM_CONCLUIDO_CLASS,
      )}
    >
      <span className="truncate text-sm font-medium">{title}</span>
      {preview && (
        <span className="line-clamp-2 text-xs text-muted-foreground">{preview}</span>
      )}
    </button>
  );
}
