-- =====================================================================
-- 0004 — limites de tamanho, cotas de envio e limite de escritas
--
-- Até a 0003 o banco aceitava qualquer valor em qualquer coluna e deixava
-- uma conta logada gravar sem parar. Como o cadastro é aberto, isso deixava
-- uma pessoa mal-intencionada encher o banco ou o Storage (e a cota gratuita
-- do Supabase) com poucas linhas de código. Esta migração põe teto em tudo
-- isso. Para quem joga normalmente, nada muda.
--
--  1. CHECKs: números da ficha, tamanho de textos e de JSON (só valem para
--     linhas novas ou alteradas; as antigas não são tocadas: NOT VALID).
--  2. Storage: o bucket passa a aceitar só JPG, PNG, WebP, GIF e PDF, de até
--     10 MB, e cada conta tem cota de 200 MB e de 30 envios a cada 10 minutos.
--  3. Limite de escritas por conta (rate limit no servidor): ex. no máximo
--     240 alterações de ficha por minuto. Quem passa disso recebe um erro
--     "rate_limit" que o site traduz em "espere um pouco".
--  4. characters.user_email deixa de aceitar o valor que o navegador manda:
--     o banco grava o e-mail de quem está logado.
--  5. Correção de passagem: quem já tinha 10 investigadores não conseguia
--     salvar alterações em nenhum deles (o limite da 0001 disparava no upsert).
--
-- Rode no SQL Editor do Supabase (cole tudo e clique em Run). Pode rodar de
-- novo sem problema: cada passo apaga a versão anterior antes de criar.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. CHECKs
-- ---------------------------------------------------------------------

-- Fichas: números e textos
alter table public.coc_sheets drop constraint if exists coc_sheets_limites_numericos;
alter table public.coc_sheets add constraint coc_sheets_limites_numericos check (
      forca          between 0 and 999 and constituicao  between 0 and 999
  and tamanho        between 0 and 999 and destreza      between 0 and 999
  and aparencia      between 0 and 999 and inteligencia  between 0 and 999
  and poder          between 0 and 999 and educacao      between 0 and 999
  and pv_max         between 0 and 999 and pv_atual      between 0 and 999
  and pm_max         between 0 and 999 and pm_atual      between 0 and 999
  and sanidade_max   between 0 and 999 and sanidade_atual between 0 and 999
  and sorte          between 0 and 999 and movimento     between 0 and 99
  and corpo          between -20 and 20
  and nivel_credito  between 0 and 999
) not valid;

alter table public.coc_sheets drop constraint if exists coc_sheets_limites_textos;
alter table public.coc_sheets add constraint coc_sheets_limites_textos check (
      char_length(coalesce(bonus_dano, '')) <= 20
  and char_length(coalesce(equipment, '')) <= 50000
  and char_length(coalesce(backstory, '')) <= 50000
) not valid;

-- Colunas JSON: o tamanho do texto serializado, não o número de chaves.
alter table public.coc_sheets drop constraint if exists coc_sheets_limites_json;
alter table public.coc_sheets add constraint coc_sheets_limites_json check (
      octet_length(skills::text)               <= 50000
  and octet_length(specializations::text)      <= 50000
  and octet_length(raw_skill_allocation::text) <= 50000
  and octet_length(checked_skills::text)       <= 50000
  and octet_length(dinheiro::text)             <= 50000
  and octet_length(custom_skills::text)        <= 100000
  and octet_length(weapons::text)              <= 100000
  and octet_length(antecedentes::text)         <= 200000
) not valid;

-- Investigadores (o site já limita esses campos a metade disso)
alter table public.characters drop constraint if exists characters_limites_textos;
alter table public.characters add constraint characters_limites_textos check (
      char_length(coalesce(name, ''))       <= 200
  and char_length(coalesce(occupation, '')) <= 200
  and char_length(coalesce(age, ''))        <= 40
  and char_length(coalesce(gender, ''))     <= 80
  and char_length(coalesce(birthplace, '')) <= 200
  and char_length(coalesce(residence, ''))  <= 200
  and char_length(coalesce(ficha_name, '')) <= 300
) not valid;

-- Perfis
alter table public.profiles drop constraint if exists profiles_limites_textos;
alter table public.profiles add constraint profiles_limites_textos check (
      char_length(coalesce(display_name, '')) <= 120
  and char_length(coalesce(nickname, ''))     <= 60
  and char_length(coalesce(bio, ''))          <= 1000
) not valid;

-- Campanhas
alter table public.campaigns drop constraint if exists campaigns_limites_textos;
alter table public.campaigns add constraint campaigns_limites_textos check (
      char_length(coalesce(name, ''))        <= 240
  and char_length(coalesce(description, '')) <= 5000
) not valid;

-- Notas de sessão
alter table public.notes drop constraint if exists notes_limites_textos;
alter table public.notes add constraint notes_limites_textos check (
      char_length(coalesce(session, '')) <= 240
  and char_length(coalesce(title, ''))   <= 320
  and char_length(coalesce(content, '')) <= 50000
) not valid;


-- ---------------------------------------------------------------------
-- 2. Storage: tipos aceitos, tamanho por arquivo, cota por conta
-- ---------------------------------------------------------------------

update storage.buckets
   set file_size_limit    = 10485760,   -- 10 MB por arquivo (o PDF já é limitado a 10 MB no site)
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
 where id = 'characters';

-- Diz se a conta logada ainda pode enviar um arquivo novo: menos de 200 MB
-- guardados e menos de 30 envios nos últimos 10 minutos. É SECURITY DEFINER
-- porque a regra de Storage não pode consultar a própria tabela sem entrar
-- em recursão. Sobrescrever um arquivo que já existe não passa por aqui.
create or replace function public.storage_upload_ok() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select coalesce(sum((o.metadata ->> 'size')::bigint), 0) < 209715200
     and count(*) filter (where o.created_at > now() - interval '10 minutes') < 30
    from storage.objects o
   where o.bucket_id = 'characters'
     and (storage.foldername(o.name))[1] = (auth.uid())::text
$$;

drop policy if exists "Usuario envia proprios arquivos characters" on storage.objects;
create policy "Usuario envia proprios arquivos characters" on storage.objects for insert
  with check (
    bucket_id = 'characters'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and public.storage_upload_ok()
  );


-- ---------------------------------------------------------------------
-- 3. Limite de escritas por conta
-- ---------------------------------------------------------------------

-- Uma linha por escrita recente. UNLOGGED: é só contador, perder em caso de
-- queda do servidor não faz mal. Ninguém acessa pela API (RLS ligado, sem regras).
create unlogged table if not exists public.rate_limit_hits (
  user_id uuid        not null,
  bucket  text        not null,
  hit_at  timestamptz not null default now()
);
create index if not exists rate_limit_hits_idx on public.rate_limit_hits (user_id, bucket, hit_at);
alter table public.rate_limit_hits enable row level security;
revoke all on table public.rate_limit_hits from anon, authenticated;

-- Conta uma escrita de "p_bucket" para quem está logado e barra quando passa de
-- "p_max" dentro de "p_window". Sem login não faz nada (as regras de RLS já barram).
create or replace function public.rate_limit(p_bucket text, p_max integer, p_window interval) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  hits integer;
begin
  if uid is null then return; end if;
  delete from public.rate_limit_hits where user_id = uid and bucket = p_bucket and hit_at < now() - p_window;
  select count(*) into hits from public.rate_limit_hits where user_id = uid and bucket = p_bucket;
  if hits >= p_max then
    raise exception 'rate_limit: muitas alterações seguidas (%). Espere um pouco e tente de novo.', p_bucket
      using errcode = 'P0001';
  end if;
  insert into public.rate_limit_hits (user_id, bucket) values (uid, p_bucket);
end;
$$;

revoke all on function public.rate_limit(text, integer, interval) from public;
grant execute on function public.rate_limit(text, integer, interval) to authenticated;

-- Gatilho genérico: os argumentos são o nome do balde, o máximo e a janela.
create or replace function public.trg_rate_limit() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  perform public.rate_limit(tg_argv[0], tg_argv[1]::integer, tg_argv[2]::interval);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists rl_coc_sheets on public.coc_sheets;
create trigger rl_coc_sheets before insert or update on public.coc_sheets
  for each row execute function public.trg_rate_limit('ficha', '240', '1 minute');

drop trigger if exists rl_characters on public.characters;
create trigger rl_characters before insert or update on public.characters
  for each row execute function public.trg_rate_limit('investigador', '60', '1 minute');

-- Criar investigador: no máximo 5 a cada 10 minutos. O site salva com "upsert", e o
-- Postgres dispara o gatilho de INSERT mesmo quando a linha já existe e vira UPDATE;
-- por isso só conta quando o investigador ainda não existe.
create or replace function public.characters_rate_novo() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if not exists (select 1 from public.characters c where c.id = new.id) then
    perform public.rate_limit('investigador_novo', 5, interval '10 minutes');
  end if;
  return new;
end;
$$;

drop trigger if exists rl_characters_novo on public.characters;
create trigger rl_characters_novo before insert on public.characters
  for each row execute function public.characters_rate_novo();

-- Correção de passagem: o limite de 10 investigadores da 0001 também disparava no
-- "upsert" de um investigador que já existe. Quem tinha 10 não conseguia mais salvar
-- alterações em nenhum deles. Agora só conta quando o investigador é novo.
create or replace function public.check_character_limit() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if exists (select 1 from public.characters c where c.id = new.id) then return new; end if;
  if (select count(*) from public.characters c where c.user_id = new.user_id) >= 10 then
    raise exception 'Limite de 10 personagens por jogador atingido';
  end if;
  return new;
end;
$$;

drop trigger if exists rl_profiles on public.profiles;
create trigger rl_profiles before insert or update on public.profiles
  for each row execute function public.trg_rate_limit('perfil', '30', '1 minute');

drop trigger if exists rl_campaigns on public.campaigns;
create trigger rl_campaigns before insert or update on public.campaigns
  for each row execute function public.trg_rate_limit('campanha', '30', '1 minute');

drop trigger if exists rl_notes on public.notes;
create trigger rl_notes before insert or update on public.notes
  for each row execute function public.trg_rate_limit('nota', '30', '1 minute');

drop trigger if exists rl_links on public.investigator_links;
create trigger rl_links before insert or update on public.investigator_links
  for each row execute function public.trg_rate_limit('vinculo', '60', '1 minute');


-- ---------------------------------------------------------------------
-- 4. E-mail do dono não pode ser inventado pelo navegador
-- ---------------------------------------------------------------------

-- O site manda user_email junto com o investigador, e o Guardião lê esse campo
-- nas listas. Sem isto, qualquer jogador poderia gravar o e-mail de outra pessoa.
-- Novo investigador: vale o e-mail de quem está logado. Alteração pelo próprio
-- dono: idem. Alteração pelo Guardião (ex.: mover de campanha): o e-mail não muda.
create or replace function public.characters_fixa_email() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;   -- manutenção pelo painel do Supabase
  if tg_op = 'INSERT' then
    new.user_email := coalesce(auth.email(), new.user_email);
  elsif auth.uid() = old.user_id then
    new.user_email := coalesce(auth.email(), old.user_email);
  else
    new.user_email := old.user_email;
  end if;
  return new;
end;
$$;

drop trigger if exists characters_fixa_email on public.characters;
create trigger characters_fixa_email before insert or update on public.characters
  for each row execute function public.characters_fixa_email();


-- ---------------------------------------------------------------------
-- Conferência (opcional): cole separado depois de rodar tudo acima.
--
--   -- linhas antigas que não cabem nos limites novos (devem ser 0; se não for,
--   -- só quem editar essa ficha vai ver o erro, e dá para corrigir na mão):
--   select count(*) from public.coc_sheets where not (
--     forca between 0 and 999 and pv_max between 0 and 999 and sanidade_max between 0 and 999);
--
--   -- o bucket com os limites novos:
--   select id, public, file_size_limit, allowed_mime_types from storage.buckets where id = 'characters';
--
--   -- os gatilhos instalados:
--   select event_object_table, trigger_name from information_schema.triggers
--    where trigger_schema = 'public' and (trigger_name like 'rl\_%' or trigger_name = 'characters_fixa_email');
-- ---------------------------------------------------------------------
