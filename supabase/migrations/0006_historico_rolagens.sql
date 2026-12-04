-- =====================================================================
-- 0006 — histórico de rolagens para o Guardião
--
-- Tudo o que os jogadores rolam pelo site passa a ser registrado, e o Guardião
-- lê o histórico no Painel do Guardião:
--
--  - dados livres (o rolador de dados do canto da tela);
--  - testes de perícia feitos na ficha digital (🎲 ao lado da perícia);
--  - rolagens da criação da ficha (atributos, Sorte, melhoria de EDU).
--
-- Quem pode o quê:
--  - cada jogador só grava rolagens em nome da própria conta (o banco
--    ignora qualquer outro "user_id" que o navegador mande) e só enxerga as
--    suas; o Guardião enxerga todas e pode apagar;
--  - ninguém altera uma rolagem depois de gravada (não existe regra de UPDATE);
--  - o banco confere de novo o investigador e a campanha: um jogador não
--    consegue gravar uma rolagem em nome do investigador de outra pessoa.
--
-- Limite honesto: o sorteio acontece no navegador de quem joga e o site
-- só registra o resultado. Quem entende de programação poderia, mexendo no
-- próprio navegador, gravar um número que não saiu de verdade. Para uma mesa
-- de amigos isso dá o controle que se quer (quantas vezes rolou, o que saiu,
-- quando); não serve como prova contra alguém decidido a trapacear.
--
-- Rode no SQL Editor do Supabase (cole tudo e clique em Run). Pode rodar de
-- novo sem problema. Depende da migração 0004 (função public.trg_rate_limit).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. A tabela
-- ---------------------------------------------------------------------

create table if not exists public.rolagens (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  user_email      text,
  character_id    uuid        references public.characters(id) on delete set null,
  character_name  text,
  campaign_id     uuid        references public.campaigns(id) on delete set null,
  origem          text        not null,   -- 'dados' | 'pericia' | 'criacao'
  titulo          text        not null,   -- "3d6 + 2", "Furtividade", "Atributos"
  meta            integer,                -- valor da perícia no teste (em %)
  resultado       integer,                -- o número que saiu (ou o total)
  texto           text,                   -- "Sucesso Difícil", "Fracasso"…
  nivel           text,                   -- classe de cor: crit | good | fail
  detalhe         text,                   -- os dados um a um, os atributos…
  created_at      timestamptz not null default now(),
  constraint rolagens_origem_ok    check (origem in ('dados', 'pericia', 'criacao')),
  constraint rolagens_titulo_ok    check (char_length(titulo) between 1 and 80),
  constraint rolagens_texto_ok     check (texto is null or char_length(texto) <= 40),
  constraint rolagens_nivel_ok     check (nivel is null or nivel in ('crit', 'good', 'fail')),
  constraint rolagens_detalhe_ok   check (detalhe is null or char_length(detalhe) <= 400),
  constraint rolagens_nome_ok      check (character_name is null or char_length(character_name) <= 120),
  constraint rolagens_meta_ok      check (meta is null or meta between 0 and 9999),
  constraint rolagens_resultado_ok check (resultado is null or resultado between -9999 and 99999)
);

create index if not exists rolagens_recentes_idx  on public.rolagens (created_at desc);
create index if not exists rolagens_jogador_idx   on public.rolagens (user_id, created_at desc);
create index if not exists rolagens_campanha_idx  on public.rolagens (campaign_id, created_at desc);


-- ---------------------------------------------------------------------
-- 2. Quem pode ver, gravar e apagar
-- ---------------------------------------------------------------------

alter table public.rolagens enable row level security;

revoke all on table public.rolagens from anon, authenticated;
grant select, insert, delete on table public.rolagens to authenticated;   -- sem UPDATE de propósito

drop policy if exists "Guardiao ve tudo, jogador ve as suas" on public.rolagens;
create policy "Guardiao ve tudo, jogador ve as suas" on public.rolagens for select
  to authenticated
  using (auth.email() = 'viniimansz@gmail.com' or user_id = auth.uid());

drop policy if exists "Jogador grava as proprias rolagens" on public.rolagens;
create policy "Jogador grava as proprias rolagens" on public.rolagens for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Guardiao apaga rolagens" on public.rolagens;
create policy "Guardiao apaga rolagens" on public.rolagens for delete
  to authenticated
  using (auth.email() = 'viniimansz@gmail.com');


-- ---------------------------------------------------------------------
-- 3. O banco preenche e confere o que não pode vir do navegador
-- ---------------------------------------------------------------------

-- Dono, e-mail e hora vêm do servidor. O investigador só vale se for da própria
-- pessoa (o Guardião pode rolar por qualquer um); nome e campanha vêm do cadastro
-- do investigador (sem investigador válido, o nome fica em branco). Sem
-- investigador, a campanha só é preenchida quando todos os investigadores da
-- pessoa estão na mesma campanha.
create or replace function public.rolagens_prepara() returns trigger
  language plpgsql set search_path = ''
as $$
declare
  ch record;
begin
  if auth.uid() is not null then
    new.user_id    := auth.uid();
    new.user_email := auth.email();
  end if;
  new.created_at := now();
  new.campaign_id := null;
  new.character_name := null;

  if new.character_id is not null then
    select c.name, c.campaign_id into ch
      from public.characters c
     where c.id = new.character_id
       and (c.user_id = new.user_id or auth.email() = 'viniimansz@gmail.com');
    if found then
      new.character_name := ch.name;
      new.campaign_id    := ch.campaign_id;
    else
      new.character_id := null;
    end if;
  end if;

  if new.character_id is null then
    select case when count(*) > 0
                 and count(*) filter (where c.campaign_id is null) = 0
                 and count(distinct c.campaign_id) = 1
                then (array_agg(c.campaign_id))[1] end
      into new.campaign_id
      from public.characters c
     where c.user_id = new.user_id;
  end if;

  return new;
end;
$$;

drop trigger if exists rolagens_prepara on public.rolagens;
create trigger rolagens_prepara before insert on public.rolagens
  for each row execute function public.rolagens_prepara();

-- Limite por conta: 60 por minuto e 1000 por hora. Passou disso, a rolagem
-- continua valendo na tela, só deixa de ser registrada (o site ignora o erro).
drop trigger if exists rl_rolagens on public.rolagens;
create trigger rl_rolagens before insert on public.rolagens
  for each row execute function public.trg_rate_limit('rolagem', '60', '1 minute');

drop trigger if exists rl_rolagens_hora on public.rolagens;
create trigger rl_rolagens_hora before insert on public.rolagens
  for each row execute function public.trg_rate_limit('rolagem_hora', '1000', '1 hour');


-- ---------------------------------------------------------------------
-- Conferência (opcional): cole separado depois de rodar tudo acima.
--
--   -- a tabela existe, com segurança ligada e as 3 regras:
--   select c.relname, c.relrowsecurity,
--          (select count(*) from pg_policies p where p.tablename = 'rolagens') as regras
--     from pg_class c where c.relname = 'rolagens';
--
--   -- limpar rolagens com mais de 90 dias (rode quando quiser; só o Guardião
--   -- pode, e pelo SQL Editor o painel do Supabase já roda como administrador):
--   delete from public.rolagens where created_at < now() - interval '90 days';
-- =====================================================================
