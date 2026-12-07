-- =============================================================================
-- FASE 2 / M3b — buscar_conteudo: campos ADICIONAIS no retorno (aditivo)
-- =============================================================================
-- Base: versão vigente em 20260916150000_busca_global_somente_abertos.sql.
-- NADA foi removido/renomeado. Regras de visibilidade idênticas: SECURITY INVOKER
-- (RLS de cada tabela), mesmos filtros (abertas, deleted_at is null), mesmo limite.
-- Novos campos:
--   tarefas:    data_inicio, prioridade, tags, setor {id,nome}, projeto {id,nome},
--               responsaveis [{id,nome_completo,avatar_url}] (tarefa_responsaveis;
--               fallback em atribuido_a quando não há linhas, como o cliente faz)
--   subtarefas: tarefa_titulo (o id da mãe já existia como `tarefa_id`)
-- Os detalhes são resolvidos DEPOIS do LIMIT (subselect externo), só para <= p_limite linhas.
-- Setor/projeto/perfis passam pela RLS do usuário: o que ele não enxerga vem null/ausente.
--
-- REVERSÃO: reaplicar `create or replace function public.buscar_conteudo(...)` do arquivo
-- 20260916150000_busca_global_somente_abertos.sql (mesma assinatura; sem DROP).
-- =============================================================================

create or replace function public.buscar_conteudo(p_termo text, p_limite integer default 20)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_termo text := trim(coalesce(p_termo, ''));
  v_pattern text;
  v_limite integer := greatest(1, least(coalesce(p_limite, 20), 50));
  v_projetos jsonb;
  v_tarefas jsonb;
  v_subtarefas jsonb;
  v_avisos jsonb;
  v_comentarios jsonb;
begin
  if char_length(v_termo) < 2 then
    return jsonb_build_object(
      'projetos', '[]'::jsonb,
      'tarefas', '[]'::jsonb,
      'subtarefas', '[]'::jsonb,
      'avisos', '[]'::jsonb,
      'comentarios', '[]'::jsonb
    );
  end if;

  v_pattern := '%' || public.escape_like_pattern(public.fold_search_text(v_termo)) || '%';

  select coalesce(jsonb_agg(to_jsonb(r) order by r.nome), '[]'::jsonb)
  into v_projetos
  from (
    select p.id, p.nome
    from public.projetos p
    where public.fold_search_text(p.nome) like v_pattern escape '\'
    order by p.nome
    limit v_limite
  ) r;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.titulo), '[]'::jsonb)
  into v_tarefas
  from (
    select
      b.id,
      b.titulo,
      b.trecho,
      b.concluida,
      -- Campos adicionais (aditivos; o cliente atual os ignora)
      b.data_inicio,
      b.prioridade,
      b.tags,
      (
        select jsonb_build_object('id', st.id, 'nome', st.nome)
        from public.setores st
        where st.id = b.setor_id
      ) as setor,
      (
        select jsonb_build_object('id', pj.id, 'nome', pj.nome)
        from public.projetos pj
        where pj.id = b.projeto_id
      ) as projeto,
      coalesce(
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', pr.id,
              'nome_completo', pr.nome_completo,
              'avatar_url', pr.avatar_url
            )
            order by pr.nome_completo
          )
          from public.tarefa_responsaveis tr
          join public.profiles pr on pr.id = tr.usuario_id
          where tr.tarefa_id = b.id
        ),
        (
          select jsonb_agg(
            jsonb_build_object(
              'id', pr.id,
              'nome_completo', pr.nome_completo,
              'avatar_url', pr.avatar_url
            )
          )
          from public.profiles pr
          where pr.id = b.atribuido_a
        ),
        '[]'::jsonb
      ) as responsaveis
    from (
      select
        t.id,
        t.titulo,
        left(coalesce(t.descricao, ''), 160) as trecho,
        t.concluida,
        t.data_inicio,
        t.prioridade,
        t.tags,
        t.setor_id,
        t.projeto_id,
        t.atribuido_a
      from public.tarefas t
      where t.deleted_at is null
        and t.concluida = false
        and (
          public.fold_search_text(t.titulo) like v_pattern escape '\'
          or public.fold_search_text(t.descricao) like v_pattern escape '\'
        )
      order by t.titulo
      limit v_limite
    ) b
  ) r;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.titulo), '[]'::jsonb)
  into v_subtarefas
  from (
    select
      b.id,
      b.titulo,
      b.tarefa_id,
      b.trecho,
      b.concluida,
      -- Campo adicional (aditivo): título da tarefa-mãe (o id da mãe já é `tarefa_id`)
      b.tarefa_titulo
    from (
      select
        s.id,
        s.titulo,
        s.tarefa_id,
        left(coalesce(s.descricao, ''), 160) as trecho,
        s.concluida,
        t.titulo as tarefa_titulo
      from public.subtarefas s
      join public.tarefas t on t.id = s.tarefa_id and t.deleted_at is null
      where s.concluida = false
        and t.concluida = false
        and (
          public.fold_search_text(s.titulo) like v_pattern escape '\'
          or public.fold_search_text(s.descricao) like v_pattern escape '\'
        )
      order by s.titulo
      limit v_limite
    ) b
  ) r;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.titulo), '[]'::jsonb)
  into v_avisos
  from (
    select a.id, a.titulo, left(coalesce(a.conteudo, ''), 160) as trecho
    from public.avisos a
    where
      public.fold_search_text(a.titulo) like v_pattern escape '\'
      or public.fold_search_text(a.conteudo) like v_pattern escape '\'
    order by a.titulo
    limit v_limite
  ) r;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  into v_comentarios
  from (
    select *
    from (
      select
        c.id,
        'tarefa'::text as origem,
        c.tarefa_id,
        null::uuid as subtarefa_id,
        left(c.conteudo, 160) as trecho,
        t.titulo as contexto,
        c.created_at
      from public.tarefa_comentarios c
      join public.tarefas t on t.id = c.tarefa_id and t.deleted_at is null
      where t.concluida = false
        and public.fold_search_text(c.conteudo) like v_pattern escape '\'

      union all

      select
        c.id,
        'subtarefa'::text as origem,
        s.tarefa_id,
        c.subtarefa_id,
        left(c.conteudo, 160) as trecho,
        s.titulo as contexto,
        c.created_at
      from public.subtarefa_comentarios c
      join public.subtarefas s on s.id = c.subtarefa_id
      join public.tarefas t on t.id = s.tarefa_id and t.deleted_at is null
      where s.concluida = false
        and t.concluida = false
        and public.fold_search_text(c.conteudo) like v_pattern escape '\'
    ) x
    order by x.created_at desc
    limit v_limite
  ) r;

  return jsonb_build_object(
    'projetos', coalesce(v_projetos, '[]'::jsonb),
    'tarefas', coalesce(v_tarefas, '[]'::jsonb),
    'subtarefas', coalesce(v_subtarefas, '[]'::jsonb),
    'avisos', coalesce(v_avisos, '[]'::jsonb),
    'comentarios', coalesce(v_comentarios, '[]'::jsonb)
  );
end;
$$;

comment on function public.buscar_conteudo(text, integer) is
  'Busca global case/accent-insensitive em itens abertos; respeita RLS (security invoker). Finalizadas ficam no menu Finalizados.';
