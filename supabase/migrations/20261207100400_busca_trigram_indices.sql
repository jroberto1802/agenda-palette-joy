-- =============================================================================
-- FASE 2 / M3a — Índices trigram (GIN) para a busca (buscar_tarefa_ids,
-- buscar_subtarefa_ids, buscar_conteudo). NÃO altera nenhuma função/resultado.
-- =============================================================================
-- REVERSÃO:
--   drop index if exists public.projetos_nome_trgm_idx,
--     public.tarefas_titulo_trgm_idx, public.tarefas_descricao_trgm_idx,
--     public.subtarefas_titulo_trgm_idx, public.subtarefas_descricao_trgm_idx,
--     public.avisos_titulo_trgm_idx, public.avisos_conteudo_trgm_idx,
--     public.tarefa_comentarios_conteudo_trgm_idx,
--     public.subtarefa_comentarios_conteudo_trgm_idx;
--   -- (opcional, só se nada mais usar) drop extension if exists pg_trgm;
--
-- public.fold_search_text já é IMMUTABLE (20260717140000), requisito para indexar a expressão.
-- As consultas usam exatamente `public.fold_search_text(col) like pattern escape '\'`,
-- que casa com estes índices. Padrões com < 3 caracteres úteis continuam em varredura
-- sequencial (comportamento atual).
-- Schema `extensions` = padrão Supabase (o repo não cria extensões em outro schema).
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

create index if not exists projetos_nome_trgm_idx
  on public.projetos using gin (public.fold_search_text(nome) extensions.gin_trgm_ops);

create index if not exists tarefas_titulo_trgm_idx
  on public.tarefas using gin (public.fold_search_text(titulo) extensions.gin_trgm_ops);
create index if not exists tarefas_descricao_trgm_idx
  on public.tarefas using gin (public.fold_search_text(descricao) extensions.gin_trgm_ops);

create index if not exists subtarefas_titulo_trgm_idx
  on public.subtarefas using gin (public.fold_search_text(titulo) extensions.gin_trgm_ops);
create index if not exists subtarefas_descricao_trgm_idx
  on public.subtarefas using gin (public.fold_search_text(descricao) extensions.gin_trgm_ops);

create index if not exists avisos_titulo_trgm_idx
  on public.avisos using gin (public.fold_search_text(titulo) extensions.gin_trgm_ops);
create index if not exists avisos_conteudo_trgm_idx
  on public.avisos using gin (public.fold_search_text(conteudo) extensions.gin_trgm_ops);

create index if not exists tarefa_comentarios_conteudo_trgm_idx
  on public.tarefa_comentarios using gin (public.fold_search_text(conteudo) extensions.gin_trgm_ops);
create index if not exists subtarefa_comentarios_conteudo_trgm_idx
  on public.subtarefa_comentarios using gin (public.fold_search_text(conteudo) extensions.gin_trgm_ops);
