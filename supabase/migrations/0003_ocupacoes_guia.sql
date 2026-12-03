-- =====================================================================
-- 0003 — ocupações do Guia do Investigador na ficha
--
-- A ficha agora usa as 114 ocupações do Guia do Investigador, que ficam
-- no próprio código do site (src/sheet/data/occupations.js). Antes, a
-- coluna coc_sheets.occupation_id só aceitava os 22 ids cadastrados na
-- tabela occupations_reference, e o banco recusava qualquer ocupação nova
-- (erro 23503, "violates foreign key constraint").
--
-- Esta migração tira essa trava. Não apaga nada e não muda nenhuma ficha
-- que já existe. Pode rodar mais de uma vez.
--
-- Como aplicar: Supabase > SQL Editor > colar tudo isto > Run.
-- Enquanto não rodar, o site continua funcionando: se o banco recusar a
-- ocupação, a ficha é salva sem o vínculo (o nome da ocupação fica dentro
-- da própria ficha). Rodando a migração, o id da ocupação passa a ser salvo.
-- =====================================================================

alter table public.coc_sheets
  drop constraint if exists coc_sheets_occupation_id_fkey;
