import { supabase } from "@/integrations/supabase/client";

export type BuscaProjetoResult = {
  id: string;
  nome: string;
};

export type BuscaPessoaResult = {
  id: string;
  nome_completo: string;
  avatar_url: string | null;
};

export type BuscaTarefaResult = {
  id: string;
  titulo: string;
  trecho: string | null;
  concluida?: boolean;
  /** Modelo de série recorrente (receita) — deve aparecer na Busca também para Visualizador. */
  serie_modelo?: boolean;
  recorrencia_pasta_id?: string | null;
  serie_raiz_id?: string | null;
  recorrencia_data_origem?: string | null;
  data_inicio?: string | null;
  prioridade?: string | null;
  tags?: string[] | null;
  setor?: { id: string; nome: string } | null;
  projeto?: { id: string; nome: string } | null;
  responsaveis?: BuscaPessoaResult[] | null;
};

export type BuscaSubtarefaResult = {
  id: string;
  titulo: string;
  tarefa_id: string;
  trecho: string | null;
  concluida?: boolean;
  /** Título da tarefa-mãe. */
  tarefa_titulo?: string | null;
};

export type BuscaAvisoResult = {
  id: string;
  titulo: string;
  trecho: string | null;
};

export type BuscaComentarioResult = {
  id: string;
  origem: "tarefa" | "subtarefa";
  tarefa_id: string;
  subtarefa_id: string | null;
  trecho: string;
  contexto: string;
  created_at: string;
};

export type BuscaResultados = {
  projetos: BuscaProjetoResult[];
  tarefas: BuscaTarefaResult[];
  subtarefas: BuscaSubtarefaResult[];
  avisos: BuscaAvisoResult[];
  comentarios: BuscaComentarioResult[];
};

const EMPTY_RESULTADOS: BuscaResultados = {
  projetos: [],
  tarefas: [],
  subtarefas: [],
  avisos: [],
  comentarios: [],
};

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function countBuscaResultados(resultados: BuscaResultados): number {
  return (
    resultados.projetos.length +
    resultados.tarefas.length +
    resultados.subtarefas.length +
    resultados.avisos.length +
    resultados.comentarios.length
  );
}

export async function buscarConteudo(
  termo: string,
  signal?: AbortSignal,
): Promise<BuscaResultados> {
  const trimmed = termo.trim();
  if (trimmed.length < 2) return EMPTY_RESULTADOS;

  const request = supabase.rpc("buscar_conteudo", {
    p_termo: trimmed,
    p_limite: 20,
  });
  const { data, error } = await (signal ? request.abortSignal(signal) : request);

  if (error) throw error;

  // A RPC (SECURITY INVOKER) já devolve só itens ativos: tarefas/subtarefas abertas com
  // tarefa-mãe aberta e não excluída, e comentários de itens abertos. Sem consultas extras.
  const payload = (data ?? {}) as Record<string, unknown>;

  // Defesa: Buscar global só itens ativos (Aberta).
  // Modelos de série permanecem na Busca (Visualizador precisa achar a série pelo nome);
  // os filtros locais de Agenda (buscarTarefaIds) continuam excluindo modelos.
  const tarefas = asArray<BuscaTarefaResult>(payload.tarefas)
    .filter((t) => !t.concluida)
    .map((t) => ({
      ...t,
      serie_modelo: !!(t.serie_raiz_id && t.serie_raiz_id === t.id),
      serie_raiz_id: t.serie_raiz_id ?? null,
      recorrencia_data_origem: t.recorrencia_data_origem ?? null,
      recorrencia_pasta_id: t.recorrencia_pasta_id ?? null,
      data_inicio: t.data_inicio ?? null,
      prioridade: t.prioridade ?? null,
      tags: t.tags ?? [],
      setor: t.setor ?? null,
      projeto: t.projeto ?? null,
      responsaveis: t.responsaveis ?? [],
    }));

  const subtarefas = asArray<BuscaSubtarefaResult>(payload.subtarefas)
    .filter((s) => !s.concluida)
    .map((s) => ({ ...s, tarefa_titulo: s.tarefa_titulo ?? null }));

  return {
    projetos: asArray<BuscaProjetoResult>(payload.projetos),
    tarefas,
    subtarefas,
    avisos: asArray<BuscaAvisoResult>(payload.avisos),
    comentarios: asArray<BuscaComentarioResult>(payload.comentarios),
  };
}

/** IDs de tarefas para filtros locais (Agenda / Finalizados / detalhe de projeto). */
export async function buscarTarefaIds(termo: string): Promise<string[]> {
  const trimmed = termo.trim();
  if (trimmed.length < 2) return [];

  const { data, error } = await supabase.rpc("buscar_tarefa_ids", {
    p_termo: trimmed,
  });

  if (error) throw error;
  const ids = Array.isArray(data) ? (data as string[]) : [];
  if (ids.length === 0) return [];

  // Exclui modelos de série dos filtros locais de Agenda (Hoje / Em breve / Geral).
  // A Busca global (buscarConteudo) mantém os modelos para Visualizador achar a série.
  const { data: rows, error: metaError } = await supabase
    .from("tarefas")
    .select("id, serie_raiz_id")
    .in("id", ids)
    .is("deleted_at", null);
  if (metaError) throw metaError;

  return (rows ?? [])
    .filter((row) => !row.serie_raiz_id || row.serie_raiz_id !== row.id)
    .map((row) => row.id);
}

/** IDs de projetos para filtro local do menu Projetos. */
export async function buscarProjetoIds(termo: string): Promise<string[]> {
  const trimmed = termo.trim();
  if (trimmed.length < 2) return [];

  const { data, error } = await supabase.rpc("buscar_projeto_ids", {
    p_termo: trimmed,
  });

  if (error) throw error;
  return Array.isArray(data) ? (data as string[]) : [];
}

/** IDs de subtarefas para filtros locais (ex.: aba Hoje). */
export async function buscarSubtarefaIds(termo: string): Promise<string[]> {
  const trimmed = termo.trim();
  if (trimmed.length < 2) return [];

  const { data, error } = await supabase.rpc("buscar_subtarefa_ids", {
    p_termo: trimmed,
  });

  if (error) throw error;
  return Array.isArray(data) ? (data as string[]) : [];
}
