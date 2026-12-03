-- =====================================================================
-- 0005 — o Guardião vê e exclui contas direto pelo site
--
-- Com o cadastro aberto, aparecem contas que nunca terminam o perfil (ou que
-- nem confirmam o e-mail) e que, por isso, não aparecem em nenhuma lista do
-- site. Só dá para apagar uma conta de verdade pelo servidor, e o navegador
-- não pode fazer isso sozinho (isso exigiria a chave secreta do projeto, que
-- nunca vai para o site). A saída é uma função do banco que só funciona para
-- o Guardião:
--
--  1. guardiao_listar_contas(): lista todas as contas (e-mail, data do
--     cadastro, se o e-mail foi confirmado, nome/apelido e quantos
--     investigadores a pessoa tem).
--  2. guardiao_excluir_conta(alvo): apaga a conta. Os investigadores, as
--     fichas digitais, os vínculos e o perfil saem junto (já estavam ligados
--     à conta com ON DELETE CASCADE). Nunca apaga a conta do Guardião nem uma
--     conta que criou campanhas.
--  3. Storage: o Guardião passa a poder apagar arquivos do bucket
--     "characters", para o site limpar as fotos e os PDFs de quem saiu.
--
-- Quem não é o Guardião recebe "permissão negada" nas duas funções. O
-- e-mail do Guardião é o mesmo já usado nas políticas das migrações 0001 a 0004.
--
-- Rode no SQL Editor do Supabase (cole tudo e clique em Run). Pode rodar de
-- novo sem problema.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Listar as contas
-- ---------------------------------------------------------------------

create or replace function public.guardiao_listar_contas()
returns table (
  conta_id       uuid,
  email          text,
  criada_em      timestamptz,
  confirmada     boolean,
  ultimo_acesso  timestamptz,
  nome           text,
  apelido        text,
  investigadores integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.email() is distinct from 'viniimansz@gmail.com' then
    raise exception 'Só o Guardião pode ver as contas.' using errcode = '42501';
  end if;

  return query
    select u.id,
           u.email::text,
           u.created_at,
           (u.email_confirmed_at is not null),
           u.last_sign_in_at,
           p.display_name,
           p.nickname,
           (select count(*)::integer from public.characters c where c.user_id = u.id)
      from auth.users u
      left join public.profiles p on p.user_id = u.id
     order by u.created_at desc
     limit 500;
end;
$$;

revoke all on function public.guardiao_listar_contas() from public, anon, authenticated;
grant execute on function public.guardiao_listar_contas() to authenticated;


-- ---------------------------------------------------------------------
-- 2. Excluir uma conta
-- ---------------------------------------------------------------------

create or replace function public.guardiao_excluir_conta(alvo uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  email_alvo text;
begin
  if auth.email() is distinct from 'viniimansz@gmail.com' then
    raise exception 'Só o Guardião pode excluir contas.' using errcode = '42501';
  end if;

  if alvo is null then
    raise exception 'Escolha uma conta para excluir.';
  end if;

  select u.email::text into email_alvo from auth.users u where u.id = alvo;
  if not found then
    return; -- já foi excluída (por exemplo, dois cliques seguidos): nada a fazer
  end if;

  if alvo = auth.uid() or lower(coalesce(email_alvo, '')) = 'viniimansz@gmail.com' then
    raise exception 'A conta do Guardião não pode ser excluída.' using errcode = '42501';
  end if;

  if exists (select 1 from public.campaigns where created_by = alvo) then
    raise exception 'Essa conta criou campanhas e não pode ser excluída por aqui.';
  end if;

  -- Tabela antiga, sem ligação com a conta: limpa à mão.
  delete from public.characters_old where user_id = alvo;

  -- Apaga a conta. Perfil, investigadores, fichas e vínculos saem em cascata;
  -- as sessões abertas da pessoa também deixam de valer.
  delete from auth.users where id = alvo;
end;
$$;

revoke all on function public.guardiao_excluir_conta(uuid) from public, anon, authenticated;
grant execute on function public.guardiao_excluir_conta(uuid) to authenticated;


-- ---------------------------------------------------------------------
-- 3. Storage: o Guardião pode apagar arquivos de qualquer pasta
-- ---------------------------------------------------------------------

drop policy if exists "Guardiao exclui arquivos characters" on storage.objects;
create policy "Guardiao exclui arquivos characters" on storage.objects for delete
  to authenticated
  using (bucket_id = 'characters' and auth.email() = 'viniimansz@gmail.com');
