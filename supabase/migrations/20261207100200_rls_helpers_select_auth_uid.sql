-- =============================================================================
-- FASE 2 / M2 — Funções helper de RLS: (select auth.uid()) em vez de auth.uid()
-- =============================================================================
-- SEMÂNTICA IDÊNTICA: apenas envolve auth.uid() em sub-select (initPlan), de modo
-- que o planner avalie uma única vez por execução da função, e não por ocorrência.
-- Assinaturas, nomes de parâmetros, STABLE, SECURITY DEFINER e search_path = public
-- são mantidos. Lógica (deleted_at, admin, criador, responsáveis, visibilidade,
-- gestor de setor, observadores) NÃO foi alterada. Policies NÃO foram tocadas.
-- CREATE OR REPLACE preserva owner e GRANTs existentes.
--
-- Versões base copiadas das vigentes:
--   is_admin, is_gerente, is_admin_or_gerente, my_setor_id, manages_setor
--                                   -> 20260702140000_initial_schema.sql
--   is_active_user                  -> 20260708140000_fix_tarefas_insert_policy.sql
--   can_write_tarefa                -> 20260713100000_tarefa_multiplos_responsaveis.sql
--   can_read_tarefa                 -> 20260714160000_tarefa_cancelada_visibilidade_projeto.sql
--
-- REVERSÃO: reaplicar o corpo original dessas funções (arquivos acima), ou seja,
-- rodar CREATE OR REPLACE com `auth.uid()` no lugar de `(select auth.uid())`.
-- Nenhum DROP necessário (sem mudança de assinatura).
-- =============================================================================

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and papel = 'admin'
      and ativo = true
  );
$$;

create or replace function public.is_gerente()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and papel = 'gerente'
      and ativo = true
  );
$$;

create or replace function public.is_admin_or_gerente()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and papel in ('admin', 'gerente')
      and ativo = true
  );
$$;

create or replace function public.my_setor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select setor_id from public.profiles where id = (select auth.uid());
$$;

create or replace function public.manages_setor(target_setor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target_setor_id is not null
    and exists (
      select 1
      from public.profiles p
      left join public.setores s on s.id = target_setor_id
      where p.id = (select auth.uid())
        and p.ativo = true
        and (
          p.papel = 'admin'
          or (p.papel = 'gerente' and (s.gerente_id = (select auth.uid()) or p.setor_id = target_setor_id))
        )
    );
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and ativo = true
  );
$$;

create or replace function public.can_read_tarefa(tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tarefas t
    where t.id = tarefa_id
      and t.deleted_at is null
      and public.is_active_user()
      and (
        public.is_admin()
        or t.criado_por = (select auth.uid())
        or t.atribuido_a = (select auth.uid())
        or exists (
          select 1
          from public.tarefa_responsaveis r
          where r.tarefa_id = t.id
            and r.usuario_id = (select auth.uid())
        )
        or t.visibilidade = 'todos_empresa'
        or (
          t.visibilidade = 'todos_setor'
          and t.setor_id is not null
          and (
            t.setor_id = public.my_setor_id()
            or public.manages_setor(t.setor_id)
          )
        )
        or (
          t.visibilidade = 'todos_projeto'
          and t.projeto_id is not null
          and (
            public.is_admin_or_gerente()
            or exists (
              select 1
              from public.projeto_membros pm
              where pm.projeto_id = t.projeto_id
                and pm.usuario_id = (select auth.uid())
            )
            or exists (
              select 1
              from public.projetos p
              where p.id = t.projeto_id
                and p.responsavel_id = (select auth.uid())
            )
          )
        )
        or (
          t.visibilidade = 'somente_para_mim'
          and public.manages_setor(t.setor_id)
        )
        or (
          t.visibilidade = 'pessoas_especificas'
          and exists (
            select 1
            from public.tarefa_observadores o
            where o.tarefa_id = t.id and o.usuario_id = (select auth.uid())
          )
        )
      )
  );
$$;

create or replace function public.can_write_tarefa(tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tarefas t
    where t.id = tarefa_id
      and t.deleted_at is null
      and public.is_active_user()
      and (
        public.is_admin()
        or t.criado_por = (select auth.uid())
        or t.atribuido_a = (select auth.uid())
        or exists (
          select 1
          from public.tarefa_responsaveis r
          where r.tarefa_id = t.id
            and r.usuario_id = (select auth.uid())
        )
        or public.manages_setor(t.setor_id)
      )
  );
$$;
