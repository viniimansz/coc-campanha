# O Arquivo de Londres

Site para a campanha de *Chamado de Cthulhu* (RPG de mesa) que eu mestro com meus amigos. Cada jogador tem conta própria, cria investigadores, preenche a ficha passo a passo e acompanha as notas das sessões. O Guardião (mestre) tem um painel para organizar campanhas e personagens.

> *A tabletop RPG companion site for a Call of Cthulhu campaign: player accounts, guided character sheets, session notes and a game-master panel. Vanilla JS + Vite on the front end, Supabase (Postgres, Auth, Storage, RLS) on the back end.*

**No ar:** https://coc-campanha.vercel.app

## O que o site faz

- **Contas de jogador** com perfil (nome, apelido, bio, avatar e capa) e recuperação de senha por email
- **Investigadores**: até 10 por jogador, com avatar e ficha em PDF
- **Ficha guiada em 5 passos** (atributos, ocupação, perícias, combate e antecedentes) que segue as regras de criação da 7ª edição e calcula quase tudo sozinha:
  - rolagem dos atributos (3d6×5 e 2d6+6×5), tiro rápido ou compra de 460 pontos, e **ajustes de idade** automáticos (pontos tirados de FOR/CON/DES, Aparência, Movimento e melhorias de Educação rolando os dados)
  - **Sorte** com rolagem própria (duas vezes de 15 a 19 anos), PV, PM, Sanidade, Movimento, Bônus de Dano, Corpo e Esquivar
  - as **116 ocupações** (114 do Guia do Investigador mais **Cultista** e **Ilusionista**, extras da casa marcados com `"house":true` em `src/sheet/data/occupations.js`; a busca também acha "Professor Universitário" e "Artista de Palco"; busca por nome, filtro pela ambientação), com as perícias de cada uma, a fórmula de pontos de ocupação e a faixa de Nível de Crédito. Tocar numa ocupação abre uma **descrição curta**; a escolha só vale em **Confirmar ocupação** (e trocar de ocupação com pontos já colocados pede confirmação)
  - **Nível de Crédito**: perícia que começa em 0 e só recebe pontos de ocupação, dentro da faixa da ocupação. A tela mostra o padrão de vida, o dinheiro em mãos, o patrimônio e o gasto por dia (Tabela II do Livro do Guardião, 1920 ou era moderna), e o campo Dinheiro dos antecedentes já vem preenchido
  - perícias com nomes do livro e especializações (Arte/Ofício, Ciência, Língua, Lutar, Armas de Fogo, Pilotar, Sobrevivência), com limite dos pontos de ocupação e pessoais conferido a cada clique
  - **descrição curta de cada perícia**: um botão "?" ao lado do nome (no assistente e na ficha digital) abre um texto de uma ou duas frases sobre para que a perícia serve. Os textos são próprios e ficam em `src/sheet/data/skillDescriptions.js` (um por perícia e, quando faz diferença, um por especialização); o botão está em `src/sheet/skillInfo.js`
  - catálogo com as **104 armas da Tabela XVII**, que preenche dano, alcance, disparos, defeito e os valores Regular/Difícil/Extremo pela perícia do investigador, com uma ilustração de cada arma (silhueta em SVG, na ficha digital e no catálogo do assistente)
  - **armas coerentes com a ficha e o Crédito**: a lista da etapa Combate já mostra o preço da época de cada arma e onde ele cai nos três números do Nível de Crédito (nível de gastos, dinheiro e patrimônio, Tabela II). Começa só com o que cabe no dinheiro ("Ao meu alcance"), põe primeiro as armas de perícias em que o jogador gastou pontos ("Perícia treinada"), sugere até cinco e avisa quando as armas que passam do nível de gastos (pelo livro, só essas saem do Dinheiro) somam mais que o dinheiro. Armas "Raras", "N/D" (não disponíveis para compra, pela legenda da tabela) e as automáticas ou de guerra ficam em "Todas da época" e marcadas como decisão do Guardião. Os preços e a Tabela II foram conferidos contra o Livro do Guardião e o Guia do Investigador. O site só avisa: não desconta nada do dinheiro nem bloqueia escolha. A lógica de preços é pura e fica em `src/sheet/weaponRules.js`
- **Visualização da ficha** no estilo do livro, com rolagem de testes de perícia (sucesso crítico, extremo, difícil, regular, fracasso e falha crítica pelas regras do livro: 01 sempre crítico; 100 sempre falha crítica, e de 96 a 100 quando a perícia está abaixo de 50)
- **Data de nascimento** (opcional) na primeira etapa do assistente: aparece no cabeçalho da ficha digital e nos arquivos baixados e não muda nenhum cálculo. Fica dentro dos antecedentes (`antecedentes.data_nascimento`, no formato `AAAA-MM-DD`), então não precisou de migração no banco. A leitura e a validação (datas que não existem, como 31 de fevereiro, são recusadas) ficam em `src/sheet/birth.js`
- **Baixar a ficha em PDF ou Word**: o botão "Baixar ficha", no topo da ficha digital, serve para jogadores (nas suas fichas) e para o Guardião. É só uma cópia para guardar no computador, montada no próprio navegador (nada vai para o servidor e o banco não é tocado). O arquivo sai com o estilo de ficha de Cthulhu, bem mais exagerado que o site, com uma ilustração na capa e uma faixa nas páginas seguintes. As duas ilustrações são **próprias, desenhadas em código** (nenhuma imagem de terceiros) e ficam em `public/art/cthulhu-capa.jpg` e `public/art/cthulhu-faixa.jpg`: basta trocar esses dois JPEGs (por imagens que você tenha direito de usar) para mudar a arte, e se algum faltar o arquivo sai igual, só sem ela. Tudo que aparece na ficha digital vai junto (características, vida, sanidade, magia, sorte, perícias, armas, antecedentes, dinheiro, histórico e companheiros), lido pelo mesmo modelo em `src/sheet/export/exportModel.js`. O PDF é escrito por um gerador próprio (`pdfWriter.js` e `pdfSheet.js`, com fontes padrão do PDF, então emojis e alguns símbolos não saem) e o `.docx` por outro (`zip.js` e `docxSheet.js`); nenhuma biblioteca foi adicionada e o código dos dois só carrega na hora de baixar
- **Entrada só por convite**: a tela cheia do convite ("Call of Cthulhu") é sempre a primeira tela do site e pede o código do convite do Guardião; com o código aceito aparece o cadastro. Quem já tem conta entra por "Já tenho conta" (o navegador não pula mais essa tela, de propósito). O Guardião cria, copia, revoga e apaga convites no Painel do Guardião (veja "Cadastro por convite", em Segurança). A tela usa a fonte Uncial Antiqua (letras de manuscrito antigo, escolhida pelo dono; o arquivo da fonte fica em `src/fonts`) no título e o fundo `public/art/convite-fundo.jpg`, uma imagem própria: para trocar a arte, substitua esse arquivo (16:9, de preferência 1600×900, escura na metade de baixo, que é onde fica o texto). A mesma arte, mais escurecida para o texto continuar legível, fica atrás da tela de "Entrar" / "Criar conta" (com o título "Call of Cthulhu" no cartão). Exige a migração 0007
- **Rolador de dados**: botão redondo no canto inferior direito (ou a tecla `d`) com d4, d6, d8, d10, d12, d20 e d100, quantidade de dados (1 a 20), bônus somado ao total e as últimas rolagens. Os dados rolam em 3D (pretos, com números verdes) e o total aparece quando eles pousam; o d100 usa dois d10, de dezenas e de unidades, e acima de 10 dados o painel desenha 10 e avisa "+N dados". Com "reduzir movimento" ligado no aparelho, os dados aparecem parados. Fica por cima da ficha aberta e não mexe nas fichas (só avisa o histórico do Guardião, veja abaixo)
- **Dados 3D e ícone de dado**: os dados são desenhados em código num `<canvas>` (`src/dice/dice3d.js`, sem bibliotecas nem imagens); o resultado é sorteado antes, e o desenho só cai nele. O teste de perícia da ficha digital usa o mesmo palco (d100) no aviso que mostra o resultado. A animação fica ligada por padrão e **não segue** a opção "reduzir movimento" do sistema (em muitos computadores ela vem ligada sem a pessoa saber e os dados apareciam parados): quem não quer a animação desmarca "Animar os dados ao rolar" na bandeja, e a escolha fica guardada no aparelho (`localStorage["arquivo.dadosAnimados"]`, `src/lib/diceMotion.js`; vale também para o aviso dos testes de perícia da ficha). Os botões de rolar usam um ícone de dado em SVG (`src/lib/icons.js`, um d20 de contorno), no lugar do emoji, que muda de cara em cada aparelho
- **Ajuste da foto do investigador** (`src/lib/photoCrop.js`): ao escolher uma foto no editor do investigador abre uma janela com a foto dentro de uma moldura da mesma proporção da foto na ficha (116 × 148); arrasta-se para posicionar, e o controle, a roda do mouse, os botões − e + ou as teclas (setas, + e −) aumentam e diminuem, da foto inteira até 4 vezes. Se a foto não preencher a moldura, sobra uma faixa escura. Sai um JPEG de até 640 px de largura (nunca ampliado além da original), desenhado num `<canvas>` (a CSP do site não libera `blob:`). O botão "Ajustar foto" reabre o ajuste: na foto recém-escolhida parte do arquivo original; na já salva, parte da própria foto salva (só aproxima e move). Como a foto sai pequena, o limite do arquivo escolhido subiu de 5 para 20 MB.
- **Dados honestos**: todo sorteio (atributos, Sorte, melhorias de EDU, testes de perícia e o rolador) passa por `src/lib/dice.js`, que usa o gerador criptográfico do navegador e descarta as sobras da divisão para não favorecer nenhuma face
- **Histórico de rolagens para o Guardião**: tudo o que os jogadores rolam pelo site (rolador de dados, testes de perícia da ficha digital e rolagens da criação da ficha: atributos, valores para distribuir, melhoria de EDU e Sorte) é registrado em segundo plano e aparece no Painel do Guardião, da mais recente para a mais antiga, com jogador, investigador, campanha, o número que saiu e o resultado do teste. Dá para filtrar por jogador, campanha e tipo, e carregar mais rolagens antigas. As rolagens do próprio Guardião ficam de fora, a menos que ele marque "Incluir as minhas rolagens". Cada jogador só enxerga as suas. Dados rolados na mesa, fora do site, não aparecem. Se a migração 0006 ainda não foi rodada, o painel avisa e o site continua funcionando (as rolagens só não ficam guardadas)
- **Campanhas** com capa, lista de investigadores e notas de sessão
- **Gerenciar campanhas (Guardião)**: na página de cada campanha (menu Campanhas) o Guardião vê o botão "Editar campanha" (capa, nome e descrição, a mesma janela do Painel), "Editar nota" e "Excluir nota" em cada nota de sessão (a edição abre numa janela com sessão, título e texto; a data da nota não muda, e fechar com alterações não salvas pede confirmação) e "Tirar da campanha" em cada investigador (só tira o vínculo: o investigador e a ficha continuam com o jogador, e dá para trazê-lo de volta pelo seletor de campanha do Painel). Na lista de campanhas há "+ Nova campanha", que leva ao formulário do Painel. "Excluir campanha" (na página da campanha e no Painel) apaga a campanha inteira: a confirmação diz quantos investigadores e quantas notas estão nela; os investigadores só saem da campanha (continuam com os jogadores), as notas são apagadas para sempre e a capa some do Storage (se não der, só sobra um arquivo solto). O banco não apaga em cascata (as chaves de `characters` e `notes` não têm `ON DELETE`), então o site faz na ordem: investigadores, notas e por último a campanha; se o último passo falhar, avisa o que já tinha sido feito. O histórico de rolagens fica, só perde o vínculo com a campanha. Cada ação pede confirmação quando apaga ou desvincula e confere se o banco realmente mexeu na linha (se o banco recusar sem avisar, o site mostra erro em vez de "sucesso"). Os jogadores não veem nenhum desses botões, e o banco recusa as ações de quem não é o Guardião (regras de `0001`). Não precisa de migração
- **Painel do Guardião**: criar e editar campanhas, mover personagens entre campanhas, abrir as fichas de todos, tanto o PDF quanto a **ficha digital**, e ver e excluir as **contas cadastradas** (inclusive as que não confirmaram o e-mail ou não terminaram o perfil; a exclusão apaga a pessoa, os investigadores, as fichas e os arquivos dela, pede confirmação e não dá para desfazer; a conta do Guardião e contas que criaram campanhas não saem por ali). O Guardião também tem o botão "Abrir ficha" na lista de investigadores de cada campanha e no perfil de cada jogador. Na ficha de outro jogador ele marca perícias, ajusta PV, Sanidade, PM e Sorte, edita a ficha inteira pelo mesmo assistente de 5 etapas ("Editar ficha"; a vida, a magia e a sanidade atuais ficam como estão, só os máximos são recalculados), corrige o nome, a ocupação, a idade, o gênero, a naturalidade e a residência do investigador ("Editar dados") e mexe nos companheiros. A foto e a ficha em PDF continuam sendo do jogador, e só quem joga com o investigador cria a primeira ficha digital dele (as regras do banco só deixam o dono criar; o Guardião altera as que já existem)
- **Fichas feitas antes das regras novas** são convertidas ao abrir. O que não couber nos totais atuais é devolvido (com aviso) para ser distribuído de novo, e os pontos nunca ficam negativos
- **Tutorial guiado** para quem entra pela primeira vez

## Usabilidade, acessibilidade e atalhos

O site segue as 10 heurísticas de Nielsen. Regras que valem para qualquer tela nova:

- **Só 2 fontes**: Cormorant Garamond (títulos grandes, peso 700) e Inter (todo o resto). Texto com no mínimo 14px; campos com 16px. Sem caixa alta, itálico ou espaçamento exagerado. (Mais a Uncial Antiqua, só no título das telas de convite e de entrar.)
- **Contraste**: texto com pelo menos 4,5:1 e bordas de campos com pelo menos 3:1. As cores estão como variáveis no início de `src/style.css`.
- **Mensagens**: use `showToast(texto, 'success' | 'error' | 'info')` e `friendlyError(erro, 'ação')`, nunca `error.message` direto. Erro de campo: `setFieldError()` (em `lib/ux.js`).
- **Botões que gravam**: envolva em `runBusy(botão, 'Salvando…', async () => …)` para mostrar o andamento e evitar clique duplo.
- **Ações perigosas**: `confirmDialog({ … danger: true })`. Formulários longos: `registerDirtyCheck()` avisa se houver algo não salvo.
- **Listas**: use `emptyState()` quando não houver itens e `input[data-filter]` para ganhar busca.
- **Celular**: o menu vira botão "Menu" até 1100px; alvos de toque com 44px; sem rolagem horizontal a partir de 320px.

Atalhos de teclado (a tecla `?` abre a Ajuda):

| Tecla | O que faz |
|---|---|
| `/` | vai para o campo de busca |
| `d` | abre ou fecha o rolador de dados |
| `g` e depois `i`, `c`, `j` ou `p` | Investigadores, Campanhas, Jogadores, Perfil |
| `Esc` | fecha a janela aberta ou limpa a busca |
| `Ctrl` + `S` | salva o investigador ou o perfil aberto |
| `←` e `→` | muda de etapa na ficha |

## Tecnologias

| Parte | Escolha |
|---|---|
| Front-end | HTML, CSS e JavaScript puro (módulos ES), empacotado com **Vite** |
| Back-end | **Supabase**: Postgres, Auth (email e senha) e Storage |
| Segurança | Row Level Security em todas as tabelas, upload restrito à pasta do próprio usuário, textos escapados antes de entrar no HTML, cabeçalhos de segurança (`vercel.json`) e limites de uso no banco (ver **Segurança** abaixo) |
| Hospedagem | **Vercel** (publica sozinho a cada push na `main`) |

## Estrutura

```
index.html                 todas as telas (login, app, modais)
src/
  main.js                  entrada: importa os módulos e expõe as funções no window (a ficha digital e o Guardião chegam sob demanda, ver "Velocidade")
  app.js                   inicialização, sessão e setup obrigatório de perfil
  lib/                     cliente Supabase, estado compartilhado, utilitários (esc, safeUrl, mensagens de erro), ux.js (atalhos, foco, confirmações, busca), dice.js (sorteio dos dados), icons.js (ícone de dado em SVG), photoCrop.js (janela de ajuste da foto do investigador) e lazy.js (carregamento sob demanda da ficha digital e do Painel do Guardião)
  dice/                    rolador de dados flutuante (a marcação fica em `#dice-root`, no index.html), dice3d.js (os dados em 3D no canvas) e rollLog.js, que registra as rolagens para o Guardião
  auth/                    tela de convite, login, cadastro e recuperação de senha
  characters/              CRUD de investigadores, avatar e PDF
  sheet/                   ficha guiada (wizard) e visualização
    sheetChunk.js          reúne o que o HTML chama pelo nome; é o ponto de entrada do pedaço baixado sob demanda
    sheetIds.js            quais investigadores têm ficha (usado já na entrada, por isso fica fora do pedaço)
    coc7e.js               regras de Chamado de Cthulhu 7ª ed. como funções puras (idade, derivados, pontos, Crédito, dinheiro)
    weaponRules.js         preço das armas por época e faixa de dinheiro (nível de gastos, dinheiro, patrimônio) como funções puras
    birth.js               valida e formata a data de nascimento (funções puras)
    export/                baixar a ficha: sheetExport.js (botão e janela), exportModel.js (junta os dados da ficha), pdfSheet.js + pdfWriter.js (PDF), docxSheet.js + zip.js (Word)
    data/                  perícias, ocupações (e as descrições curtas delas) e armas conforme o Guia do Investigador e o Livro do Guardião
                           weaponArt.js desenha as 104 armas em SVG (silhuetas próprias, sem fotos) para a ficha digital e o assistente
  campaigns/  notes/       campanhas, elenco e notas de sessão
  players/  profile/       perfis públicos e o próprio perfil
  guardian/                painel do mestre
  tutorial/                tour guiado
  fonts/                   as 3 fontes do site em .woff2 (Inter, Cormorant Garamond, Uncial Antiqua) e a licença/origem de cada uma (LEIA-ME.txt)
public/art/                ilustrações: capa e faixa de Cthulhu dos arquivos baixados e o fundo das telas de convite e de entrar (JPEG)
supabase/migrations/       esquema do banco, regras de acesso e correções
vercel.json                cabeçalhos de segurança (CSP, anti-clickjacking etc.) e de cache
```

## Velocidade

O que mantém o site rápido (não desfaça sem medir):

- **Fontes no próprio site** (`src/fonts/*.woff2`, `@font-face` no começo de `src/style.css`, `<link rel="preload">` no `index.html`). Antes vinham do Google Fonts: uma folha de estilo em outro domínio que segurava a primeira tela inteira (cerca de 1 s a mais num celular lento). Só a faixa "latin" é baixada de cara; a "latin-ext" só quando aparece uma letra que precisa dela. Fonte nova = arquivo `.woff2` aqui + `@font-face` + (se for da primeira tela) um `preload`. Sem domínio de fora, a CSP ficou mais curta (`style-src` e `font-src` só `'self'`).
- **Cache** (`vercel.json`): `/assets/*` (nome com hash) fica um ano no navegador (`immutable`); `/art/*` (nome fixo) fica uma hora e se renova em segundo plano por até uma semana. O resto (HTML) sempre pergunta ao servidor se mudou. Trocar uma imagem de `public/art` leva até uma hora para aparecer para quem já visitou.
- **Entrada no site** (`src/app.js`): a entrada roda **uma vez por conta** (o Supabase avisa do mesmo login várias vezes, por exemplo quando a aba volta ao foco) e pede ao banco só **3 coisas, ao mesmo tempo**: perfil, campanhas e investigadores (a lista só é desenhada depois das campanhas, porque os cartões mostram o nome da campanha). Quem já tinha o perfil completo na última visita vê o app na hora, com "Carregando…" no lugar das listas: o navegador guarda só o id da conta em `arquivo.perfilPronto` para isso. Falha de rede ao ler o perfil não manda ninguém para o cadastro do perfil: o app abre, avisa e tenta de novo.
- **Ficha digital e Painel do Guardião sob demanda** (`src/lib/lazy.js`): o assistente, o visualizador, as perícias, ocupações e armas (`src/sheet/`) e o Painel (`src/guardian/`) são quase metade do JavaScript do site (cerca de 245 KB dos 550 KB), e quem só entra e olha as listas não precisa deles. Por isso o `main.js` **não** os importa: o Vite os separa em pedaços (`sheetChunk-*.js`, `guardian-*.js`) que o navegador baixa em segundo plano logo depois que as listas aparecem (`prefetchLazy`, em `app.js`; só com o navegador ocioso, e não em conexão 2G ou com economia de dados) ou, se alguém clicar antes disso, na hora (aparece "Carregando…" se demorar). Como o HTML chama as funções pelo nome (`onclick="openSheetViewer(...)"`), o `lazy.js` põe em `window` um "atalho" para cada função de entrada; quando o pedaço chega, as funções de verdade (todas as `export` do módulo) tomam o lugar dos atalhos. **Se mexer nisso:** (1) quem está fora dessas pastas não pode `import`ar nada delas (isso puxaria tudo de volta para o arquivo principal: por isso `fetchCharIdsWithSheet` vive em `sheet/sheetIds.js` e `closeModal` em `players.js`); (2) uma função nova só precisa entrar em `entries` do `lazy.js` se o `index.html` ou um módulo de fora a chamar fora das telas da ficha/do Painel; (3) rode `node ferramentas-de-teste\htools\check-lazy.mjs coc-campanha-main`, que confere tudo isso (e se algum nome exportado se repete, pois o `Object.assign(window, …)` deixaria só um). O arquivo principal (com o Supabase, que é mais de dois terços dele) ficou em torno de 310 KB, contra 550 KB antes.
- **Perfil de um jogador** (`openPublicProfile`, em `src/players/players.js`): a janela abre **na hora**, com o cabeçalho que a página Jogadores já leu (`profileCache`) e "Carregando os investigadores…"; o perfil e os investigadores vêm **numa rodada só**, em paralelo. Para o Guardião, a ficha digital vem junto, como relação incorporada na mesma consulta (`characters` com `coc_sheets(character_id)`; a chave estrangeira é única, então o banco devolve um objeto ou `null`, e uma lista nas versões antigas do PostgREST, o que o código aceita); se o banco recusar a relação, cai para o jeito antigo (consulta de `coc_sheets` em seguida). Antes eram até 3 consultas em fila e a janela só aparecia depois da última: com 0,2 a 0,9 s por consulta, de 0,5 a 2,7 s olhando para nada. `profileOpenSeq` descarta a resposta atrasada se a janela foi fechada, ou outro perfil aberto, no meio da carga.
- **Ícone da aba** (`favicon.png`): 64 × 64, 7 KB. A versão original de 192 × 192 (57 KB) está guardada em `ferramentas-de-teste\arte`.

## Rodando localmente

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # gera dist/
```

A URL do projeto e a chave **publicável** do Supabase ficam em `src/lib/supabaseClient.js`. Essa chave pode ficar no código: quem protege os dados são as regras de RLS do banco.

## Banco de dados

O esquema completo está em `supabase/migrations/`:

- `0001_esquema_inicial.sql`: tabelas, chaves, gatilhos, regras de acesso e o bucket `characters`
- `0002_seguranca.sql`: fecha brechas de permissão (upload de arquivos por qualquer pessoa, criação de notas sem ser o Guardião e leitura dos dados sem login)
- `0003_ocupacoes_guia.sql`: tira a trava que só deixava a ficha usar as 22 ocupações antigas. Rode no **SQL Editor** do Supabase. Sem ela o site funciona, mas a ficha é salva sem o vínculo com a ocupação (o nome fica guardado dentro da própria ficha)

- `0004_limites_e_taxa.sql`: tetos de tamanho nos campos e no JSON da ficha, bucket só com JPG/PNG/WebP/GIF/PDF de até 10 MB, cota de 200 MB por conta, limite de escritas por minuto, e-mail do dono gravado pelo banco. Também conserta o bug que impedia quem tinha 10 investigadores de salvar alterações. Rode no **SQL Editor**; pode rodar de novo sem problema
- `0005_guardiao_gerencia_contas.sql`: duas funções que só o Guardião consegue usar (`guardiao_listar_contas` e `guardiao_excluir_conta`) e a permissão para ele apagar arquivos do bucket. É o que liga a lista "Contas cadastradas" do Painel do Guardião. Apagar uma conta de verdade só é possível no servidor, porque exige a chave secreta do projeto, que nunca vai para o site; por isso a exclusão passa por uma função do banco que confere o e-mail do Guardião. Sem rodar esta migração o site funciona normalmente e a lista mostra um aviso. Rode no **SQL Editor**; pode rodar de novo sem problema
- `0006_historico_rolagens.sql`: a tabela `rolagens`, que guarda o que os jogadores rolam pelo site, e as regras dela: cada jogador grava só em nome da própria conta e só lê as suas; o Guardião lê todas e pode apagar; ninguém altera uma rolagem depois de gravada. Dono, e-mail e hora são preenchidos pelo banco, o investigador só vale se for do próprio jogador (o nome e a campanha vêm do cadastro dele) e há limite de 60 rolagens por minuto e 1000 por hora por conta. Depende da 0004 (função `trg_rate_limit`). É o que liga o "Histórico de rolagens" do Painel do Guardião. Rode no **SQL Editor**; pode rodar de novo sem problema. Para limpar o histórico antigo, rode `delete from public.rolagens where created_at < now() - interval '90 days';`
- `0007_convites.sql`: o cadastro por convite. Cria as tabelas `convites` e `convite_usos`, a função `convite_conferir` (a tela de entrada pergunta se um código vale, sem revelar mais nada) e um gatilho em `auth.users` que **recusa qualquer cadastro sem um código válido** e gasta um uso do código na mesma operação. Só o Guardião cria, lê, revoga e apaga convites. Rode no **SQL Editor** **antes** de publicar a versão do site que tem a tela de convite; pode rodar de novo sem problema. Para desligar a exigência sem apagar nada: `alter table auth.users disable trigger convite_exigir;` (e `enable` para religar)

As regras da ficha (ocupações, perícias, armas, fórmulas) ficam no código, em `src/sheet/`, e não nas tabelas `occupations_reference` e `skills_reference`, que o site não lê mais. Para corrigir um valor, edite `src/sheet/data/*.js`.

## Segurança

**O que dá para ver no navegador.** Tudo que vai para o navegador é público. O site só usa a URL do projeto e a chave `sb_publishable_…` do Supabase (em `src/lib/supabaseClient.js`), que foi feita para ficar à vista: quem protege os dados são as regras de RLS do banco. Não há variáveis de ambiente no código (o Vite só põe no pacote as que começam com `VITE_`, e o projeto não usa nenhuma). **Nunca** coloque a chave `service_role` / `sb_secret_…` no código nem em variável `VITE_*` na Vercel: ela ignora o RLS. Se uma dessas chaves já apareceu em algum commit, troque-a no painel do Supabase (Project Settings > API Keys).

**O que o código faz**

- Todo texto de usuário entra no HTML por `esc()`/`jsArg()`; endereços de imagem e PDF passam por `safeUrl()`, que só aceita o Storage deste projeto (ou `data:image`)
- `vercel.json` manda cabeçalhos de segurança: Content-Security-Policy (só carrega scripts do próprio site e só fala com este projeto do Supabase), anti-clickjacking, `nosniff`, Referrer-Policy e Permissions-Policy. A CSP ainda precisa de `'unsafe-inline'` em `script-src` por causa dos `onclick` do HTML; ao trocar tudo por `addEventListener`, dá para tirar
- Login, cadastro e "Esqueci minha senha" têm limite de tentativas no navegador (`src/auth/auth.js`): 5 senhas erradas em 5 minutos, 3 cadastros e 3 pedidos de link em 10 minutos, e 30 segundos entre dois links. Isso é só conforto e economia da cota de e-mails: quem chama a API direto ignora. O limite que vale é o do servidor (abaixo)
- Fichas com `pv_max` absurdo não travam mais a tela (a barra de vida desenha no máximo 200 quadradinhos)

**O que o banco faz (migração 0004):** tetos nos campos, bucket com tipos e tamanho fixos, cota por conta, no máximo 240 alterações de ficha, 60 de investigador, 30 de perfil, campanha ou nota por minuto, 5 investigadores novos a cada 10 minutos e 30 envios de arquivo a cada 10 minutos.

**Excluir contas (migração 0005):** só quem entra com o e-mail do Guardião lista ou apaga contas; o banco confere o e-mail a cada chamada, então esconder o botão no site não é a proteção. A função se recusa a apagar a conta do Guardião e contas que criaram campanhas. Os investigadores, as fichas, os vínculos e o perfil saem junto (já eram ligados à conta com `ON DELETE CASCADE`); as notas ficam. Depois de apagar a conta, o site remove também as fotos e PDFs da pasta dela no Storage. Quem estava com a sessão aberta perde o login ao renovar o acesso (no máximo 1 hora).

**Histórico de rolagens (migração 0006):** o sorteio acontece no navegador de quem joga, e o site só registra o resultado. Quem entende de programação poderia, mexendo no próprio navegador, gravar um número que não saiu de verdade, ou simplesmente digitar os atributos à mão na criação da ficha (o histórico só mostra o que foi rolado pelo site). O banco garante o que dá para garantir: de quem é a rolagem, quando foi feita, de qual investigador e campanha (o jogador não consegue gravar em nome de outra pessoa) e que ninguém altera o que já foi registrado. Para uma mesa de amigos isso dá o controle que se quer (quantas vezes rolou, o que saiu, quando); não serve como prova contra alguém decidido a trapacear. Para que o sorteio em si fosse à prova de adulteração, ele teria de acontecer no servidor.

**Cadastro por convite (migração 0007):** quem não tem conta só chega à tela de entrada, que pede o código do convite. A trava está no banco, não na tela: um gatilho em `auth.users` lê o código enviado junto com o cadastro, gasta um uso dele e recusa o cadastro se o código não existir, estiver revogado, vencido ou esgotado (o e-mail do Guardião é a única exceção). Se o cadastro falhar depois (por exemplo, e-mail já usado), o uso volta. Por isso fechar a tela não adianta para quem chama a API direto: sem código válido o banco recusa do mesmo jeito.

- **Como criar:** Painel do Guardião > "Convites de cadastro". Escolha uma nota (para quem é), quantos usos (1 a 10) e a validade (7, 14, 30 dias ou sem validade). O site gera o código na hora, no seu navegador, com 8 caracteres sorteados de um alfabeto de 31 símbolos sem letras que se confundem (`I`, `L`, `O`, `0`, `1`), o que dá cerca de 8,5 × 10¹¹ combinações. Dá para copiar o link (`https://…/?convite=ABCD-2345`, que já abre o cadastro com o código validado) ou só o código, revogar e apagar
- **Quem usou:** cada convite lista os e-mails que se cadastraram com ele
- **Segurança:** o que protege o código é o tamanho dele; a função `convite_conferir` não tem limite de chamadas no servidor, só o limite do navegador (8 códigos errados em 5 minutos), que é conforto e não proteção. Convites curtos de uso único e com validade são o jeito mais seguro de convidar
- **Sem a migração:** a tela de entrada avisa "O cadastro por convite ainda não foi ligado no servidor" e o Painel do Guardião avisa "Falta rodar a migração 0007". Enquanto ela não rodar, o cadastro continua aberto como antes
- **O botão "Allow new users to sign up" do Supabase** continua precisando ficar **ligado**: o convite é a trava dentro dele. Desligar fecha tudo, inclusive para quem tem convite

**O que só dá para fazer no painel do Supabase**

1. Authentication > Rate Limits: confira os limites de cadastro, login e e-mails por hora (os padrões servem; diminua se quiser)
2. Authentication > Sign In / Providers: deixe **Confirm email** ligado. Com a migração 0007 rodada, o cadastro só aceita quem tem convite, então **Allow new users to sign up** pode ficar ligado. Sem a 0007 (ou se você preferir fechar de vez), desligue-o quando todos os jogadores já tiverem conta: sem cadastro aberto, ninguém de fora cria conta nem gasta cota
3. Authentication > URL Configuration: Site URL e Redirect URLs só com `https://coc-campanha.vercel.app`
4. Authentication > Attack Protection: ligue o CAPTCHA (Turnstile ou hCaptcha) se o cadastro ficar aberto. Exige também mandar o token no `signUp`/`signInWithPassword`; ainda não está implementado
5. Authentication > Emails > SMTP: configure um SMTP próprio (passo a passo grátis logo abaixo). **Sem isso, jogador novo não recebe o e-mail de confirmação nem o link de nova senha:** o remetente embutido do Supabase só escreve para membros da organização do projeto e manda no máximo 2 mensagens por hora
6. Advisors > Security Advisor: rode e confira que não há tabela sem RLS
7. No e-mail do Guardião (a conta de Gmail que dá acesso ao painel), ative a verificação em duas etapas: quem entrar nessa conta edita qualquer ficha

### E-mails de cadastro e de senha, de graça, com Gmail

O cadastro e o "Esqueci minha senha" dependem de e-mail. Um Gmail comum manda até uns 500 por dia, de sobra para a mesa.

1. Escolha o Gmail que vai mandar (de preferência uma conta só da campanha) e ative a verificação em duas etapas nele
2. Em `myaccount.google.com/apppasswords`, crie uma senha de aplicativo chamada "Supabase" e copie os 16 caracteres
3. No Supabase, Authentication > Emails > SMTP Settings, ative **Enable custom SMTP** e preencha:
   - Sender email: o Gmail escolhido
   - Sender name: O Arquivo de Londres
   - Host: `smtp.gmail.com`
   - Port: `465`
   - Username: o mesmo Gmail
   - Password: a senha de aplicativo (não a senha normal do Gmail)
4. Salve. Em Authentication > Rate Limits, o limite de e-mails sobe para 30 por hora, o que basta
5. Teste: peça "Esqueci minha senha" com um e-mail que **não** seja da organização do Supabase e confira se a mensagem chegou (olhe o spam)
6. Só então ligue **Allow new users to sign up** em Authentication > Sign In / Providers. Mantenha **Confirm email** ligado: o Guardião é reconhecido pelo e-mail, e ele precisa estar confirmado

Quem tentar criar conta com o cadastro desligado vê "Os cadastros estão fechados no momento".

## Próximos passos

- Trocar os `onclick` do HTML por `addEventListener` (e então tirar `'unsafe-inline'` da CSP)
- Separar o `index.html` em templates por página
- Configurar um SMTP próprio no Supabase para os emails de recuperação de senha chegarem a todos os jogadores
