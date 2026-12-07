import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { buscaKeys, subtarefaKeys, tarefaKeys } from "@/lib/query-keys";
import { toggleComentarioReacao } from "@/services/comentario-reacoes";
import {
  createSubtarefa,
  createSubtarefaComentario,
  createTarefa,
  createTarefaComentario,
  deleteSubtarefa,
  deleteSubtarefaComentario,
  deleteTarefaComentario,
  duplicateSubtarefa,
  duplicateTarefa,
  getDashboardKpis,
  getSubtarefaDetail,
  getTarefaDetail,
  listRecentTarefas,
  listSeriesModelos,
  listSubtarefasAgenda,
  listSubtarefasConcluidasAgenda,
  listTarefas,
  listTarefasCalendario,
  moveSubtarefa,
  moveTarefa,
  reorderSubtarefas,
  softDeleteTarefa,
  toggleSubtarefa,
  updateSubtarefa,
  updateSubtarefaComentario,
  updateSubtarefaMeta,
  updateSubtarefaTitulo,
  updateTarefa,
  updateTarefaComentario,
  updateTarefaConclusao,
  updateTarefaDataInicio,
  updateTarefaParticipante,
} from "@/services/tarefas";
import {
  softDeleteTarefaComEscopo,
  updateTarefaComEscopoSerie,
  type EscopoEdicaoSerie,
  type EscopoExclusaoSerie,
} from "@/services/tarefa-recorrencia";
import type {
  SubtarefaAgendaFilters,
  SubtarefaConcluidasFilters,
  SubtarefaAgendaItem,
  SubtarefaDetail,
  SubtarefaFormData,
  TarefaDetail,
  TarefaFilters,
  TarefaFormData,
  TarefaWithRelations,
} from "@/types";
import { sortSubtarefasList } from "@/utils/tarefas";

/** Detalhe de tarefa/subtarefa: reabrir o mesmo item em até 30s não refaz a busca. */
const DETAIL_STALE_MS = 30_000;

/** Comentário criado/removido: muda detalhe e contadores dos cards, mas não KPIs/calendário. */
function invalidateComentarios(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: [...tarefaKeys.all, "detail"] });
  queryClient.invalidateQueries({ queryKey: [...tarefaKeys.all, "list"] });
  queryClient.invalidateQueries({ queryKey: [...subtarefaKeys.all, "agenda"] });
  queryClient.invalidateQueries({ queryKey: buscaKeys.all });
}

function invalidateTarefas(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: tarefaKeys.all });
  queryClient.invalidateQueries({ queryKey: subtarefaKeys.all });
  queryClient.invalidateQueries({ queryKey: buscaKeys.all });
}

/** Invalidação estreita: listas da Agenda + KPIs (sem refetch de detalhes). */
function invalidateAgendaLists(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: [...tarefaKeys.all, "list"] });
  queryClient.invalidateQueries({ queryKey: [...subtarefaKeys.all, "agenda"] });
  queryClient.invalidateQueries({ queryKey: tarefaKeys.kpis() });
  queryClient.invalidateQueries({ queryKey: tarefaKeys.recent() });
  queryClient.invalidateQueries({ queryKey: buscaKeys.all });
}

function patchTarefaListsOnConclusao(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
  concluida: boolean,
) {
  queryClient.setQueriesData<TarefaWithRelations[]>(
    { queryKey: [...tarefaKeys.all, "list"] },
    (old) => {
      if (!old) return old;
      // Agendas operacionais excluem finalizadas; Finalizados refetch via invalidate.
      if (concluida) return old.filter((t) => t.id !== id);
      return old.map((t) => (t.id === id ? { ...t, concluida: false } : t));
    },
  );
}

function patchSubtarefaAgendaOnConclusao(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
  concluida: boolean,
) {
  queryClient.setQueriesData<SubtarefaAgendaItem[]>(
    { queryKey: [...subtarefaKeys.all, "agenda"] },
    (old) => {
      if (!old) return old;
      // Agendas operacionais excluem finalizadas; Finalizados refetch via invalidate.
      if (concluida) return old.filter((s) => s.id !== id);
      return old.map((s) => (s.id === id ? { ...s, concluida: false } : s));
    },
  );
}

/** Atualiza concluídas/total nos cards da lista ao concluir/reabrir subtarefa. */
function patchTarefaListIndicadoresOnSubtarefaToggle(
  queryClient: ReturnType<typeof useQueryClient>,
  tarefaId: string,
  concluida: boolean,
) {
  const delta = concluida ? 1 : -1;
  queryClient.setQueriesData<TarefaWithRelations[]>(
    { queryKey: [...tarefaKeys.all, "list"] },
    (old) => {
      if (!old) return old;
      return old.map((t) => {
        if (t.id !== tarefaId) return t;
        const ind = t.indicadores;
        if (!ind || ind.subtarefas_total <= 0) return t;
        const nextConcluidas = Math.max(
          0,
          Math.min(ind.subtarefas_total, ind.subtarefas_concluidas + delta),
        );
        return {
          ...t,
          indicadores: { ...ind, subtarefas_concluidas: nextConcluidas },
        };
      });
    },
  );
}

function patchTarefaListIndicadoresOnSubtarefaCreate(
  queryClient: ReturnType<typeof useQueryClient>,
  tarefaId: string,
) {
  queryClient.setQueriesData<TarefaWithRelations[]>(
    { queryKey: [...tarefaKeys.all, "list"] },
    (old) => {
      if (!old) return old;
      return old.map((t) => {
        if (t.id !== tarefaId) return t;
        const ind = t.indicadores ?? {
          subtarefas_total: 0,
          subtarefas_concluidas: 0,
          comentarios_count: 0,
          anexos_count: 0,
        };
        return {
          ...t,
          indicadores: {
            ...ind,
            subtarefas_total: ind.subtarefas_total + 1,
          },
        };
      });
    },
  );
}

function patchTarefaListIndicadoresOnSubtarefaDelete(
  queryClient: ReturnType<typeof useQueryClient>,
  tarefaId: string,
  wasConcluida: boolean,
) {
  queryClient.setQueriesData<TarefaWithRelations[]>(
    { queryKey: [...tarefaKeys.all, "list"] },
    (old) => {
      if (!old) return old;
      return old.map((t) => {
        if (t.id !== tarefaId) return t;
        const ind = t.indicadores;
        if (!ind) return t;
        return {
          ...t,
          indicadores: {
            ...ind,
            subtarefas_total: Math.max(0, ind.subtarefas_total - 1),
            subtarefas_concluidas: Math.max(
              0,
              ind.subtarefas_concluidas - (wasConcluida ? 1 : 0),
            ),
          },
        };
      });
    },
  );
}

function findTarefaIdForSubtarefa(
  queryClient: ReturnType<typeof useQueryClient>,
  subtarefaId: string,
): string | null {
  const detail = queryClient.getQueryData<SubtarefaDetail>(
    subtarefaKeys.detail(subtarefaId),
  );
  if (detail?.tarefa_id) return detail.tarefa_id;

  for (const [, data] of queryClient.getQueriesData<TarefaDetail>({
    queryKey: [...tarefaKeys.all, "detail"],
  })) {
    if (data?.subtarefas?.some((s) => s.id === subtarefaId)) {
      return data.id;
    }
  }

  for (const [, data] of queryClient.getQueriesData<SubtarefaAgendaItem[]>({
    queryKey: [...subtarefaKeys.all, "agenda"],
  })) {
    const hit = data?.find((s) => s.id === subtarefaId);
    if (hit?.tarefa_id) return hit.tarefa_id;
  }

  return null;
}

const AGENDA_STALE_MS = 30_000;

export function useTarefas(
  filters: TarefaFilters = {},
  options?: { enabled?: boolean; staleTime?: number },
) {
  const filterKey = {
    search: filters.search ?? "",
    prioridade: filters.prioridade ?? "all",
    setor_id: filters.setor_id ?? "all",
    projeto_id: filters.projeto_id ?? "all",
    atribuido_a: filters.atribuido_a ?? "all",
    atribuido_ids: [...(filters.atribuido_ids ?? [])].sort().join(","),
    tag: filters.tag ?? "",
    somente_finalizadas: filters.somente_finalizadas ? "1" : "0",
    excluir_finalizadas: filters.excluir_finalizadas ? "1" : "0",
    periodo_inicio: filters.periodo_inicio ?? "",
    periodo_fim: filters.periodo_fim ?? "",
    conclusao_de: filters.conclusao_de ?? "",
    conclusao_ate: filters.conclusao_ate ?? "",
    data_inicio_de: filters.data_inicio_de ?? "",
    data_inicio_ate: filters.data_inicio_ate ?? "",
    somente_atrasadas: filters.somente_atrasadas ? "1" : "0",
    somente_visualizando: filters.somente_visualizando ? "1" : "0",
    somente_modelos: filters.somente_modelos ? "1" : "0",
    incluir_modelos: filters.incluir_modelos ? "1" : "0",
    recorrencia_pasta_id: filters.recorrencia_pasta_id ?? "all",
    lite: filters.lite ? "1" : "0",
    limit: filters.limit != null ? String(filters.limit) : "",
  };

  return useQuery({
    queryKey: tarefaKeys.list(filterKey),
    queryFn: () => listTarefas(filters),
    enabled: options?.enabled ?? true,
    placeholderData: keepPreviousData,
    staleTime: options?.staleTime ?? (filters.lite ? AGENDA_STALE_MS : 0),
  });
}

export function useSeriesModelos(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: tarefaKeys.seriesModelos(),
    queryFn: () => listSeriesModelos(),
    enabled: options?.enabled ?? true,
  });
}

export function useSubtarefasAgenda(
  filters: SubtarefaAgendaFilters,
  options?: { enabled?: boolean; staleTime?: number },
) {
  const filterKey = {
    usuario_id: filters.usuario_id,
    data_inicio_de: filters.data_inicio_de ?? "",
    data_inicio_ate: filters.data_inicio_ate ?? "",
    somente_atrasadas: filters.somente_atrasadas ? "1" : "0",
    somente_visualizando: filters.somente_visualizando ? "1" : "0",
    search: filters.search ?? "",
    prioridade: filters.prioridade ?? "all",
    setor_id: filters.setor_id ?? "all",
    projeto_id: filters.projeto_id ?? "all",
    atribuido_ids: [...(filters.atribuido_ids ?? [])].sort().join(","),
    lite: filters.lite ? "1" : "0",
    limit: filters.limit != null ? String(filters.limit) : "",
  };

  return useQuery({
    queryKey: subtarefaKeys.agenda(filterKey),
    queryFn: () => listSubtarefasAgenda(filters),
    enabled: (options?.enabled ?? true) && !!filters.usuario_id,
    placeholderData: keepPreviousData,
    staleTime: options?.staleTime ?? (filters.lite ? AGENDA_STALE_MS : 0),
  });
}

/** Subtarefas concluídas em um intervalo de dias (seção "Concluídas" da aba Em breve). */
export function useSubtarefasConcluidasAgenda(
  filters: SubtarefaConcluidasFilters,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: subtarefaKeys.agenda({
      tipo: "concluidas",
      usuario_id: filters.usuario_id,
      conclusao_de: filters.conclusao_de,
      conclusao_ate: filters.conclusao_ate,
    }),
    queryFn: () => listSubtarefasConcluidasAgenda(filters),
    enabled: (options?.enabled ?? true) && !!filters.usuario_id,
    placeholderData: keepPreviousData,
    staleTime: AGENDA_STALE_MS,
  });
}

export function useTarefaDetail(id: string | null) {
  return useQuery({
    queryKey: tarefaKeys.detail(id ?? ""),
    queryFn: () => getTarefaDetail(id!),
    enabled: !!id,
    staleTime: DETAIL_STALE_MS,
  });
}

const PREFETCH_DELAY_MS = 150;

/** Dispara o prefetch após um atraso; cancelável (passar o mouse rápido não gera requisições). */
function useDelayedPrefetch(run: (id: string) => unknown) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const schedule = (id: string) => {
    cancel();
    timer.current = setTimeout(() => {
      timer.current = null;
      void run(id);
    }, PREFETCH_DELAY_MS);
  };
  useEffect(() => cancel, []);
  return { schedule, cancel };
}

/** Pré-carrega o detalhe (hover/foco do card) para o painel abrir já com dados. */
export function usePrefetchTarefaDetail() {
  const queryClient = useQueryClient();
  return useDelayedPrefetch((id: string) =>
    queryClient.prefetchQuery({
      queryKey: tarefaKeys.detail(id),
      queryFn: () => getTarefaDetail(id),
      staleTime: DETAIL_STALE_MS,
    }),
  );
}

/** Pré-carrega o detalhe da subtarefa (hover/foco) para o painel abrir já com dados. */
export function usePrefetchSubtarefaDetail() {
  const queryClient = useQueryClient();
  return useDelayedPrefetch((id: string) =>
    queryClient.prefetchQuery({
      queryKey: subtarefaKeys.detail(id),
      queryFn: () => getSubtarefaDetail(id),
      staleTime: DETAIL_STALE_MS,
    }),
  );
}

export function useRecentTarefas(limit = 5) {
  return useQuery({
    queryKey: tarefaKeys.recent(),
    queryFn: () => listRecentTarefas(limit),
  });
}

export function useTarefasCalendario(mesInicio: string, mesFim: string) {
  return useQuery({
    queryKey: tarefaKeys.calendario(mesInicio),
    queryFn: () => listTarefasCalendario(mesInicio, mesFim),
  });
}

export function useDashboardKpis() {
  return useQuery({
    queryKey: tarefaKeys.kpis(),
    queryFn: getDashboardKpis,
  });
}

export function useCreateTarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: TarefaFormData) => createTarefa(data),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useUpdateTarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: TarefaFormData }) => updateTarefa(id, data),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

/** Adicionar pessoas e alterar Data/Hora (Visualizador): nunca remove nem edita outros campos. */
export function useUpdateTarefaParticipante() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof updateTarefaParticipante>[1];
    }) => updateTarefaParticipante(id, data),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useUpdateTarefaConclusao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, concluida }: { id: string; concluida: boolean }) =>
      updateTarefaConclusao(id, concluida),
    onMutate: async ({ id, concluida }) => {
      await queryClient.cancelQueries({ queryKey: [...tarefaKeys.all, "list"] });
      const previousLists = queryClient.getQueriesData<TarefaWithRelations[]>({
        queryKey: [...tarefaKeys.all, "list"],
      });
      patchTarefaListsOnConclusao(queryClient, id, concluida);
      return { previousLists };
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.previousLists ?? []) {
        queryClient.setQueryData(key, data);
      }
    },
    onSettled: (_data, _error, vars) => {
      invalidateAgendaLists(queryClient);
      if (vars?.id) {
        queryClient.invalidateQueries({ queryKey: tarefaKeys.detail(vars.id) });
      }
    },
  });
}

export function useUpdateTarefaDataInicio() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, dataInicio }: { id: string; dataInicio: string | null }) =>
      updateTarefaDataInicio(id, dataInicio),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useSoftDeleteTarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => softDeleteTarefa(id),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useSoftDeleteTarefaComEscopo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, escopo }: { id: string; escopo: EscopoExclusaoSerie }) =>
      softDeleteTarefaComEscopo(id, escopo),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useUpdateTarefaComEscopoSerie() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
      escopo,
    }: {
      id: string;
      data: TarefaFormData;
      escopo: EscopoEdicaoSerie;
    }) => updateTarefaComEscopoSerie(id, data, escopo, updateTarefa),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useDuplicateTarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => duplicateTarefa(id),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useMoveTarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      projeto_id,
      setor_id,
    }: {
      id: string;
      projeto_id: string | null;
      setor_id: string | null;
    }) => moveTarefa(id, { projeto_id, setor_id }),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useDuplicateSubtarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => duplicateSubtarefa(id),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useMoveSubtarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, tarefaId }: { id: string; tarefaId: string }) =>
      moveSubtarefa(id, tarefaId),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useCreateSubtarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tarefaId, titulo }: { tarefaId: string; titulo: string }) =>
      createSubtarefa(tarefaId, titulo),
    onMutate: async ({ tarefaId }) => {
      await queryClient.cancelQueries({ queryKey: [...tarefaKeys.all, "list"] });
      patchTarefaListIndicadoresOnSubtarefaCreate(queryClient, tarefaId);
    },
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useReorderSubtarefas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tarefaId,
      orderedIds,
    }: {
      tarefaId: string;
      orderedIds: string[];
    }) => reorderSubtarefas(tarefaId, orderedIds),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useToggleSubtarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, concluida }: { id: string; concluida: boolean }) =>
      toggleSubtarefa(id, concluida),
    onMutate: async ({ id, concluida }) => {
      await queryClient.cancelQueries({ queryKey: tarefaKeys.all });
      await queryClient.cancelQueries({ queryKey: [...subtarefaKeys.all, "agenda"] });
      await queryClient.cancelQueries({ queryKey: subtarefaKeys.detail(id) });

      const previousTarefas = queryClient.getQueriesData<TarefaDetail>({
        queryKey: [...tarefaKeys.all, "detail"],
      });
      const previousAgenda = queryClient.getQueriesData<SubtarefaAgendaItem[]>({
        queryKey: [...subtarefaKeys.all, "agenda"],
      });
      const previousLists = queryClient.getQueriesData<TarefaWithRelations[]>({
        queryKey: [...tarefaKeys.all, "list"],
      });
      const previousSubtarefa = queryClient.getQueryData<SubtarefaDetail>(
        subtarefaKeys.detail(id),
      );

      const tarefaId = findTarefaIdForSubtarefa(queryClient, id);

      queryClient.setQueriesData<TarefaDetail>(
        { queryKey: [...tarefaKeys.all, "detail"] },
        (old) => {
          if (!old?.subtarefas?.some((s) => s.id === id)) return old;
          const subtarefas = sortSubtarefasList(
            old.subtarefas.map((s) => (s.id !== id ? s : { ...s, concluida })),
          );
          const total = subtarefas.length;
          const concluidas = subtarefas.filter((s) => s.concluida).length;
          return {
            ...old,
            subtarefas,
            indicadores: {
              subtarefas_total: total,
              subtarefas_concluidas: concluidas,
              comentarios_count: old.indicadores?.comentarios_count ?? 0,
              anexos_count: old.indicadores?.anexos_count ?? 0,
            },
          };
        },
      );

      patchSubtarefaAgendaOnConclusao(queryClient, id, concluida);
      if (tarefaId) {
        patchTarefaListIndicadoresOnSubtarefaToggle(queryClient, tarefaId, concluida);
      }

      queryClient.setQueryData<SubtarefaDetail>(subtarefaKeys.detail(id), (old) => {
        if (!old) return old;
        return { ...old, concluida };
      });

      return {
        previousTarefas,
        previousAgenda,
        previousLists,
        previousSubtarefa,
        id,
        tarefaId,
      };
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.previousTarefas ?? []) {
        queryClient.setQueryData(key, data);
      }
      for (const [key, data] of context?.previousAgenda ?? []) {
        queryClient.setQueryData(key, data);
      }
      for (const [key, data] of context?.previousLists ?? []) {
        queryClient.setQueryData(key, data);
      }
      if (context?.id) {
        queryClient.setQueryData(
          subtarefaKeys.detail(context.id),
          context.previousSubtarefa,
        );
      }
    },
    onSettled: (_data, _error, vars, context) => {
      invalidateAgendaLists(queryClient);
      if (vars?.id) {
        queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(vars.id) });
      }
      // O patch otimista já cobre o detalhe da tarefa-pai: revalida só ele
      // (todos os detalhes só se a tarefa-pai não pôde ser identificada).
      queryClient.invalidateQueries({
        queryKey: context?.tarefaId
          ? tarefaKeys.detail(context.tarefaId)
          : [...tarefaKeys.all, "detail"],
      });
    },
  });
}

export function useUpdateSubtarefaTitulo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, titulo }: { id: string; titulo: string }) =>
      updateSubtarefaTitulo(id, titulo),
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useUpdateSubtarefaMeta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: import("@/types").SubtarefaMetaUpdate;
    }) => updateSubtarefaMeta(id, data),
    onSuccess: (_data, { id }) => {
      invalidateTarefas(queryClient);
      queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(id) });
    },
  });
}

export function useDeleteSubtarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteSubtarefa(id),
    onMutate: async (id) => {
      const tarefaId = findTarefaIdForSubtarefa(queryClient, id);
      let wasConcluida = false;
      if (tarefaId) {
        for (const [, data] of queryClient.getQueriesData<TarefaDetail>({
          queryKey: [...tarefaKeys.all, "detail"],
        })) {
          const sub = data?.subtarefas?.find((s) => s.id === id);
          if (sub) {
            wasConcluida = !!sub.concluida;
            break;
          }
        }
        if (!wasConcluida) {
          const detail = queryClient.getQueryData<SubtarefaDetail>(
            subtarefaKeys.detail(id),
          );
          wasConcluida = !!detail?.concluida;
        }
        patchTarefaListIndicadoresOnSubtarefaDelete(queryClient, tarefaId, wasConcluida);
      }
    },
    onSuccess: () => invalidateTarefas(queryClient),
  });
}

export function useSubtarefaDetail(id: string | null) {
  return useQuery({
    queryKey: subtarefaKeys.detail(id ?? ""),
    queryFn: () => getSubtarefaDetail(id!),
    enabled: !!id,
    staleTime: DETAIL_STALE_MS,
  });
}

export function useUpdateSubtarefa() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: SubtarefaFormData }) =>
      updateSubtarefa(id, data),
    onSuccess: (_data, { id }) => {
      invalidateTarefas(queryClient);
      queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(id) });
    },
  });
}

export function useCreateSubtarefaComentario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      subtarefaId,
      conteudo,
      parentId = null,
    }: {
      subtarefaId: string;
      conteudo: string;
      parentId?: string | null;
    }) => createSubtarefaComentario(subtarefaId, conteudo, parentId),
    onSuccess: (_data, { subtarefaId }) => {
      invalidateComentarios(queryClient);
      queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(subtarefaId) });
    },
  });
}

export function useDeleteSubtarefaComentario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, subtarefaId }: { id: string; subtarefaId: string }) =>
      deleteSubtarefaComentario(id).then(() => subtarefaId),
    onSuccess: (_data, { subtarefaId }) => {
      invalidateComentarios(queryClient);
      queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(subtarefaId) });
    },
  });
}

export function useUpdateSubtarefaComentario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      subtarefaId,
      conteudo,
    }: {
      id: string;
      subtarefaId: string;
      conteudo: string;
    }) => updateSubtarefaComentario(id, conteudo).then(() => subtarefaId),
    onSuccess: (_data, { subtarefaId }) => {
      queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(subtarefaId) });
    },
  });
}

export function useCreateTarefaComentario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tarefaId,
      conteudo,
      parentId = null,
    }: {
      tarefaId: string;
      conteudo: string;
      parentId?: string | null;
    }) => createTarefaComentario(tarefaId, conteudo, parentId),
    onSuccess: () => invalidateComentarios(queryClient),
  });
}

export function useDeleteTarefaComentario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTarefaComentario(id),
    onSuccess: () => invalidateComentarios(queryClient),
  });
}

export function useUpdateTarefaComentario() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, conteudo }: { id: string; conteudo: string }) =>
      updateTarefaComentario(id, conteudo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...tarefaKeys.all, "detail"] }),
  });
}

export function useToggleTarefaComentarioReacao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (comentarioId: string) => toggleComentarioReacao("tarefa", comentarioId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...tarefaKeys.all, "detail"] }),
  });
}

export function useToggleSubtarefaComentarioReacao() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      comentarioId,
      subtarefaId,
    }: {
      comentarioId: string;
      subtarefaId: string;
    }) => toggleComentarioReacao("subtarefa", comentarioId),
    onSuccess: (_data, { subtarefaId }) => {
      queryClient.invalidateQueries({ queryKey: subtarefaKeys.detail(subtarefaId) });
    },
  });
}
