-- ============================================================================
-- 0007 · Cadastro só com convite
--
-- Hoje qualquer pessoa que ache o site pode criar uma conta, e qualquer conta
-- logada lê todas as fichas. Esta migração fecha a porta de entrada: para criar
-- uma conta é preciso um código de convite que o Guardião gera no painel.
--
--   public.convites       códigos (usos máximos, validade, ativo/revogado)
--   public.convite_usos   quem entrou com qual código (só o Guardião lê)
--   convite_conferir()    "esse código vale?" (sim/não), usada pela tela de convite
--   gatilho em auth.users recusa o cadastro sem convite válido e gasta 1 uso
--
-- O gatilho no banco é a proteção de verdade: a tela de convite só avisa a
-- pessoa mais cedo. Quem chamar a API de cadastro direto também é barrado.
-- Contas que já existem não são afetadas, e a conta do Guardião nunca precisa
-- de convite. Roda quantas vezes quiser (idempotente).
--
-- DESLIGAR a exigência (se algum dia precisar, ex.: criar uma conta pelo painel
-- do Supabase):   alter table auth.users disable trigger convite_exigir;
-- LIGAR de novo:  alter table auth.users enable trigger convite_exigir;
-- ============================================================================

-- ---------- tabelas ----------

create table if not exists public.convites (
  id         uuid        primary key default gen_random_uuid(),
  codigo     text        not null unique check (codigo ~ '^[A-Z0-9]{6,32}$'),
  nota       text        check (nota is null or char_length(nota) <= 80),
  usos_max   integer     not null default 1 check (usos_max between 1 and 200),
  usos       integer     not null default 0 check (usos >= 0),
  expira_em  timestamptz,
  ativo      boolean     not null default true,
  criado_em  timestamptz not null default now(),
  check (usos <= usos_max)
);

create table if not exists public.convite_usos (
  id         uuid        primary key default gen_random_uuid(),
  convite_id uuid        not null references public.convites(id) on delete cascade,
  user_id    uuid        not null,
  email      text,
  criado_em  timestamptz not null default now()
);

create index if not exists convite_usos_convite_idx on public.convite_usos (convite_id);

-- ---------- permissões (só o Guardião mexe; a tabela de usos só é escrita pelo gatilho) ----------

alter table public.convites      enable row level security;
alter table public.convite_usos  enable row level security;

revoke all on public.convites     from anon;
revoke all on public.convite_usos from anon, authenticated;
grant select on public.convite_usos to authenticated;
revoke all on public.convites from authenticated;
grant select, insert, update, delete on public.convites to authenticated;  -- as regras acima limitam ao Guardião

drop policy if exists "Guardião lê convites"        on public.convites;
drop policy if exists "Guardião cria convites"      on public.convites;
drop policy if exists "Guardião edita convites"     on public.convites;
drop policy if exists "Guardião exclui convites"    on public.convites;
drop policy if exists "Guardião lê usos de convite" on public.convite_usos;

create policy "Guardião lê convites"     on public.convites for select to authenticated
  using (auth.email() = 'viniimansz@gmail.com');
create policy "Guardião cria convites"   on public.convites for insert to authenticated
  with check (auth.email() = 'viniimansz@gmail.com' and usos = 0);
create policy "Guardião edita convites"  on public.convites for update to authenticated
  using (auth.email() = 'viniimansz@gmail.com') with check (auth.email() = 'viniimansz@gmail.com');
create policy "Guardião exclui convites" on public.convites for delete to authenticated
  using (auth.email() = 'viniimansz@gmail.com');
create policy "Guardião lê usos de convite" on public.convite_usos for select to authenticated
  using (auth.email() = 'viniimansz@gmail.com');

-- ---------- funções ----------

-- "ab12-cd34 " -> "AB12CD34"
create or replace function public.convite_normalizar(t text)
returns text language sql immutable
as $$ select upper(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- Só diz sim/não. Qualquer pessoa (inclusive sem login) pode perguntar.
-- Os códigos têm 8 letras/números sorteados pelo navegador do Guardião (mais de 800 bilhões de
-- combinações), então não dá para adivinhar por tentativa.
create or replace function public.convite_conferir(p_codigo text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.convites c
    where c.codigo = public.convite_normalizar(p_codigo)
      and c.ativo
      and c.usos < c.usos_max
      and (c.expira_em is null or c.expira_em > now())
  );
$$;

revoke all on function public.convite_conferir(text) from public;
grant execute on function public.convite_conferir(text) to anon, authenticated;

-- Gatilho do cadastro: antes de criar a conta em auth.users, confere o código que a tela mandou
-- em raw_user_meta_data.invite_code, gasta um uso (de forma atômica) e tira o código dos dados da conta.
create or replace function public.convite_exigir_no_cadastro()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_codigo text;
  v_id     uuid;
begin
  if lower(coalesce(new.email, '')) = 'viniimansz@gmail.com' then
    return new;
  end if;

  v_codigo := public.convite_normalizar(new.raw_user_meta_data ->> 'invite_code');

  update public.convites
     set usos = usos + 1
   where codigo = v_codigo
     and ativo
     and usos < usos_max
     and (expira_em is null or expira_em > now())
  returning id into v_id;

  if v_id is null then
    raise exception 'O cadastro exige um código de convite válido.' using errcode = 'P0001';
  end if;

  insert into public.convite_usos (convite_id, user_id, email) values (v_id, new.id, new.email);
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code';
  return new;
end;
$$;

revoke all on function public.convite_exigir_no_cadastro() from public, anon, authenticated;

drop trigger if exists convite_exigir on auth.users;
create trigger convite_exigir before insert on auth.users
  for each row execute function public.convite_exigir_no_cadastro();
