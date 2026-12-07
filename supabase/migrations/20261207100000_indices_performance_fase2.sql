-- =============================================================================
-- FASE 2 / M1 — Índices de performance (somente criação de índices; sem mudança de dados/RLS)
-- =============================================================================
-- REVERSÃO (cada comando é independente e seguro):
--   drop index if exists public.tarefa_observadores_usuario_id_idx;
--   drop index if exists public.tarefas_data_conclusao_idx;
--   drop index if exists public.tarefas_created_at_idx;
--
-- Já existem (NÃO recriados): tarefa_responsaveis(tarefa_id) [prefixo da PK],
--   tarefa_responsaveis(usuario_id), subtarefa_responsaveis(usuario_id),
--   subtarefa_observadores(usuario_id), subtarefas(data_conclusao).
-- Sem CONCURRENTLY: a migration roda em transação e as tabelas são pequenas.
-- =============================================================================

-- RLS (can_read_tarefa / is_tarefa_observador) consulta observadores por usuario_id;
-- a PK (tarefa_id, usuario_id) não atende esse filtro.
create index if not exists tarefa_observadores_usuario_id_idx
  on public.tarefa_observadores (usuario_id);

-- Finalizados / Em breve (concluídas): filtro e ordenação por data_conclusao em tarefas ativas.
create index if not exists tarefas_data_conclusao_idx
  on public.tarefas (data_conclusao)
  where deleted_at is null
    and data_conclusao is not null;

-- Listagem padrão: order by created_at desc em tarefas não excluídas.
create index if not exists tarefas_created_at_idx
  on public.tarefas (created_at desc)
  where deleted_at is null;
