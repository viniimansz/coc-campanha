// Descrições curtas das perícias, mostradas no botão "?" ao lado do nome (assistente de ficha e ficha digital).
// São textos próprios (não copiados do livro): para que a perícia serve e quando vale rolar.
// A chave é o id da perícia (o mesmo de skills.js). Perícias com especialização (Lutar, Ciência...) têm um texto geral
// em SKILL_DESCRIPTIONS e, quando faz diferença, um texto por especialização em SPEC_DESCRIPTIONS ("id::Especialização").
import { parseKey } from './skills.js';

export const SKILL_DESCRIPTIONS = {
  // ----- Perícias simples -----
  antropologia: 'Entender povos, costumes e rituais a partir do jeito como vivem. Ajuda a reconhecer a origem de um hábito, de um símbolo ou de uma cerimônia estranha.',
  arqueologia: 'Datar, identificar e escavar ruínas e objetos antigos. Serve para notar falsificações e entender o que um sítio histórico guarda.',
  arremessar: 'Lançar pedras, facas, granadas e outros objetos com mira e força. Também vale para jogar algo com precisão a quem está longe.',
  avaliacao: 'Calcular o valor de um objeto, de uma obra ou de uma joia e perceber se é falso. Útil em lojas, leilões e antiquários.',
  montaria: 'Montar e conduzir cavalos e outros animais de sela. Só se rola quando a situação é difícil: galope, obstáculos ou um animal assustado.',
  charme: 'Agradar e conquistar alguém com simpatia, elogio ou sedução. Funciona melhor quando a pessoa quer acreditar em você.',
  arrombamento: 'Abrir fechaduras e cadeados sem a chave, com ganzuas e paciência. Cofres e trancas mais complexas deixam o teste mais difícil.',
  consertos_eletricos: 'Montar, consertar e improvisar instalações e aparelhos elétricos, de fiação a campainhas. Também serve para sabotar um circuito.',
  consertos_mecanicos: 'Consertar e improvisar peças e máquinas, de relógios a motores. Vale quando algo quebrou e não há oficina por perto.',
  contabilidade: 'Ler livros-caixa e contas, achar erros e descobrir desvios de dinheiro. Também ajuda a estimar as finanças de uma pessoa ou empresa.',
  demolicoes: 'Preparar, posicionar e detonar explosivos, ou desarmá-los. Um erro costuma ter consequências graves.',
  direito: 'Conhecer leis, processos, contratos e como funciona um tribunal. Serve para saber o que se pode (ou não) fazer dentro da lei.',
  conduzir_veiculos: 'Dirigir carros e veículos parecidos. Só se rola em situações difíceis, como perseguições, estrada ruim ou manobras arriscadas.',
  disfarce: 'Mudar a aparência, a voz e os trejeitos para passar por outra pessoa. Também serve para perceber o disfarce dos outros.',
  eletronica: 'Entender, montar e consertar aparelhos eletrônicos, como rádios, circuitos e equipamentos de vigilância.',
  observar: 'Notar detalhes, achar pistas e objetos escondidos num lugar. É a perícia de procurar com os olhos.',
  escalar: 'Subir paredes, árvores, cordas e rochas. Rola-se quando a subida é difícil ou perigosa.',
  escuta: 'Ouvir sons fracos, conversas por trás de portas e passos que se aproximam.',
  esquiva: 'Sair do caminho de um golpe ou de um perigo, em combate ou fora dele. Começa na metade da sua Destreza.',
  furtividade: 'Mover-se sem ser visto nem ouvido, esconder-se e seguir alguém de longe.',
  hipnose: 'Induzir um estado de transe em alguém disposto, para relaxar, lembrar de algo ou receber uma sugestão. Exige tempo e cooperação.',
  historia: 'Lembrar fatos, datas e pessoas do passado e entender o contexto histórico de um lugar ou de um objeto.',
  intimidacao: 'Fazer alguém recuar ou obedecer por medo, com ameaças, presença ou violência insinuada.',
  labia: 'Enganar, mentir e contar histórias convincentes. É a perícia de fazer alguém acreditar no que não é verdade.',
  leitura_labial: 'Entender o que alguém diz só olhando para a boca, de longe ou sem som.',
  idioma_proprio: 'Falar, ler e escrever bem a língua em que você cresceu. O valor começa igual à sua Educação.',
  medicina: 'Diagnosticar doenças, tratar ferimentos graves e cuidar de pacientes. Vai além dos Primeiros Socorros e pede material e tempo.',
  mergulho: 'Respirar e se mover debaixo d’água com equipamento, e conhecer os riscos da profundidade.',
  mundo_natural: 'Conhecer plantas, bichos, clima e terreno. Serve para saber o que é comestível, perigoso ou fora do lugar na natureza.',
  mitos_de_cthulhu: 'Saber o que o mundo comum ignora sobre os Grandes Antigos e seus cultos. Cada ponto reduz o máximo de Sanidade. Não se compra na criação do investigador.',
  nadar: 'Boiar e nadar em água calma ou agitada. Rola-se quando a correnteza, o frio ou a distância são um problema.',
  navegacao: 'Achar o caminho com mapas, bússola e estrelas, em terra ou no mar.',
  credito: 'Mede a riqueza e a posição social do investigador. Define o padrão de vida e o dinheiro, e pode ser testado para conseguir algo que cabe (ou não) no bolso.',
  ocultismo: 'Saber de magia, superstições, símbolos e práticas ocultas. Ajuda a reconhecer um ritual, mas não ensina feitiços do Mythos.',
  operar_maquinario_pesado: 'Operar guindastes, tratores, escavadeiras e outras máquinas de obra.',
  persuasao: 'Convencer com argumentos calmos e razão, sem mentiras nem ameaças. Funciona em debates e negociações.',
  punga: 'Truques de mão: surrupiar um objeto, esconder algo na manga ou fazer um item sumir sem ser notado.',
  primeiros_socorros: 'Estancar sangue, imobilizar fraturas e reanimar quem desmaiou ou se afogou. É o cuidado imediato, antes de um médico.',
  psicanalise: 'Tratar problemas da mente pela conversa e ajudar alguém a se recuperar de um trauma, com tempo e calma.',
  psicologia: 'Perceber o que a pessoa sente ou esconde: mentira, medo, motivos. Serve para ler quem está na sua frente.',
  rastrear: 'Seguir pegadas, marcas e sinais da passagem de pessoas ou animais.',
  pular: 'Saltar distâncias e alturas e cair em pé.',
  treinar_animais: 'Ensinar um animal a obedecer, buscar ou se comportar, e entender o que ele quer.',
  biblioteca: 'Achar a informação certa em livros, arquivos e bibliotecas. Quanto mais bagunçado o acervo, mais tempo leva.',
  usar_computadores: 'Usar computadores e redes: pesquisar, achar arquivos e mexer em sistemas.',

  // ----- Perícias com especialização (texto geral) -----
  arte_oficio: 'Uma habilidade criativa ou de ofício, como pintar, tocar, cozinhar ou forjar. Cada especialização é uma perícia diferente.',
  armas_de_fogo: 'Atirar com uma arma de fogo. Cada tipo de arma é uma especialização separada, com valor base próprio.',
  ciencia: 'Conhecimento acadêmico de uma área. Cada especialização é uma perícia diferente.',
  idioma_outro: 'Ler, falar e escrever uma língua que não é a sua nativa. Cada língua é uma perícia separada.',
  lutar: 'Lutar corpo a corpo, com o corpo ou com armas de combate próximo. Cada tipo de arma ou estilo é uma especialização.',
  pilotar: 'Controlar um veículo que exige treino, como avião, barco ou helicóptero. Cada tipo é uma especialização.',
  sobrevivencia: 'Passar dias num ambiente hostil: achar água, comida e abrigo e evitar os perigos do lugar. Cada ambiente é uma especialização.',
};

export const SPEC_DESCRIPTIONS = {
  // Arte/Ofício
  'arte_oficio::Atuação': 'Interpretar papéis, no palco ou fora dele, e conquistar ou enganar uma plateia.',
  'arte_oficio::Belas Artes': 'Pintar, desenhar e esculpir, e avaliar o trabalho de outros artistas.',
  'arte_oficio::Falsificação': 'Copiar documentos, assinaturas e obras de arte para parecerem verdadeiros.',
  'arte_oficio::Fotografia': 'Tirar, revelar e analisar fotografias, e saber o que um enquadramento mostra (ou esconde).',
  'arte_oficio::Literatura': 'Escrever textos e entender estilos, autores e obras.',
  'arte_oficio::Desenho Técnico': 'Fazer plantas, esquemas e projetos precisos, e ler os que outros fizeram.',
  'arte_oficio::Datilografia': 'Escrever depressa e sem erros numa máquina de escrever.',
  'arte_oficio::Taquigrafia': 'Anotar uma fala em escrita rápida, quase no ritmo de quem está falando.',
  'arte_oficio::Agricultura': 'Plantar, cuidar da terra e conduzir uma colheita.',
  'arte_oficio::Culinária': 'Cozinhar bem e perceber ingredientes e temperos, inclusive o que não devia estar no prato.',
  'arte_oficio::Instrumento musical': 'Tocar um instrumento e ler partitura.',

  // Armas de Fogo
  'armas_de_fogo::Arcos': 'Mirar e atirar com arco ou besta. É silencioso, mas exige força e treino.',
  'armas_de_fogo::Armas Pesadas': 'Usar armas de grande porte, como bazucas e lança-granadas.',
  'armas_de_fogo::Artilharia': 'Operar canhões e peças de artilharia, que pedem equipe e tempo de mira.',
  'armas_de_fogo::Lança-Chamas': 'Lançar fogo controlando o alcance e o risco para quem está perto.',
  'armas_de_fogo::Metralhadoras': 'Atirar em rajada com metralhadoras, de mira presa ou de mão.',
  'armas_de_fogo::Pistolas': 'Usar pistolas e revólveres, armas comuns de curto alcance.',
  'armas_de_fogo::Rifles/Espingardas': 'Usar armas longas, de rifles de precisão a espingardas de caça.',
  'armas_de_fogo::Submetralhadoras': 'Usar armas automáticas compactas, de tiro rápido e curto alcance.',

  // Ciência
  'ciencia::Astronomia': 'Estrelas, planetas e o movimento dos céus. Ajuda a se orientar e a datar eventos pelo céu.',
  'ciencia::Biologia': 'Seres vivos, seu corpo e o modo como funcionam.',
  'ciencia::Botânica': 'Plantas, seus usos, seus venenos e seus perigos.',
  'ciencia::Ciência Forense': 'Analisar cenas e provas: sangue, digitais, marcas e vestígios.',
  'ciencia::Criptografia': 'Criar e quebrar códigos e cifras.',
  'ciencia::Engenharia': 'Projetar e entender estruturas e máquinas.',
  'ciencia::Farmácia': 'Remédios, venenos e a forma como agem no corpo.',
  'ciencia::Física': 'Movimento, energia e matéria: como o mundo funciona.',
  'ciencia::Geologia': 'Rochas, solo e minerais. Serve para achar água, metal e entender o terreno.',
  'ciencia::Matemática': 'Cálculo e lógica: resolver problemas e achar padrões.',
  'ciencia::Meteorologia': 'Clima e previsão do tempo.',
  'ciencia::Química': 'Substâncias e reações: misturar, identificar e separar.',
  'ciencia::Zoologia': 'Animais, seus hábitos e sua anatomia.',

  // Lutar
  'lutar::Briga': 'Lutar sem arma: socos, chutes, cabeçadas e agarrões.',
  'lutar::Chicotes': 'Usar chicotes para ferir, desarmar ou prender de longe.',
  'lutar::Espadas': 'Combater com espadas e sabres.',
  'lutar::Garrotes': 'Estrangular com garrote, corda ou arame.',
  'lutar::Lanças': 'Lutar com lanças e outras armas de haste.',
  'lutar::Machados': 'Combater com machados e machadinhas.',
  'lutar::Manguais': 'Combater com manguais e correntes presas a um cabo.',
  'lutar::Motosserras': 'Usar uma motosserra como arma: pesada e perigosa também para quem a usa.',

  // Pilotar
  'pilotar::Aeronaves': 'Pilotar aviões: decolar, voar e pousar.',
  'pilotar::Barcos': 'Conduzir barcos e navios.',
  'pilotar::Dirigíveis': 'Pilotar dirigíveis e balões, que exigem cuidado com o vento e com o peso.',
  'pilotar::Helicópteros': 'Pilotar helicópteros.',

  // Sobrevivência
  'sobrevivencia::Deserto': 'Sobreviver ao calor, à falta de água e à areia.',
  'sobrevivencia::Mar': 'Passar dias no mar, num bote ou à deriva.',
  'sobrevivencia::Ártico': 'Sobreviver ao frio extremo, ao gelo e à neve.',
  'sobrevivencia::Floresta': 'Sobreviver em mata fechada, entre animais e plantas.',
  'sobrevivencia::Montanha': 'Sobreviver à altitude, ao frio e ao terreno íngreme.',
  'sobrevivencia::Selva': 'Sobreviver ao clima úmido, aos insetos e à vegetação densa.',
};

// Descrição de uma perícia a partir da chave ("lutar::Briga", "historia"...). Devolve '' se não houver texto.
export function skillDescription(key) {
  if (!key) return '';
  const { id, spec } = parseKey(key);
  if (spec) {
    const found = Object.keys(SPEC_DESCRIPTIONS).find((k) => k.toLowerCase() === `${id}::${spec}`.toLowerCase());
    if (found) return SPEC_DESCRIPTIONS[found];
  }
  return SKILL_DESCRIPTIONS[id] || '';
}
