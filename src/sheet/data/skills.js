// Perícias de Chamado de Cthulhu 7ª ed. — nomes e valores base conforme a "Lista de Perícias" do Livro do Guardião
// e a ficha de investigador. Os ids antigos (observar, escuta, nadar, pular...) foram mantidos para não quebrar fichas já salvas.
//
// base: número, 'DES/2' (Esquivar) ou 'EDU' (Língua Nativa).
// Perícias com especialização (family) são guardadas como "id::Especialização", ex.: "lutar::Briga".

export const INTERPERSONAL = ['charme', 'intimidacao', 'labia', 'persuasao'];

// Perícias simples
export const SIMPLE_SKILLS = [
  { id: 'antropologia', name: 'Antropologia', base: 1 },
  { id: 'arqueologia', name: 'Arqueologia', base: 1 },
  { id: 'arremessar', name: 'Arremessar', base: 20 },
  { id: 'avaliacao', name: 'Avaliação', base: 5 },
  { id: 'montaria', name: 'Cavalgar', base: 5 },
  { id: 'charme', name: 'Charme', base: 15 },
  { id: 'arrombamento', name: 'Chaveiro', base: 1 },
  { id: 'consertos_eletricos', name: 'Consertos Elétricos', base: 10 },
  { id: 'consertos_mecanicos', name: 'Consertos Mecânicos', base: 10 },
  { id: 'contabilidade', name: 'Contabilidade', base: 5 },
  { id: 'demolicoes', name: 'Demolições', base: 1, uncommon: true },
  { id: 'direito', name: 'Direito', base: 5 },
  { id: 'conduzir_veiculos', name: 'Dirigir Automóveis', base: 20 },
  { id: 'disfarce', name: 'Disfarce', base: 5 },
  { id: 'eletronica', name: 'Eletrônica', base: 1, era: 'moderna' },
  { id: 'observar', name: 'Encontrar', base: 25 },
  { id: 'escalar', name: 'Escalar', base: 20 },
  { id: 'escuta', name: 'Escutar', base: 20 },
  { id: 'esquiva', name: 'Esquivar', base: 'DES/2' },
  { id: 'furtividade', name: 'Furtividade', base: 20 },
  { id: 'hipnose', name: 'Hipnose', base: 1, uncommon: true },
  { id: 'historia', name: 'História', base: 5 },
  { id: 'intimidacao', name: 'Intimidação', base: 15 },
  { id: 'labia', name: 'Lábia', base: 5 },
  { id: 'leitura_labial', name: 'Leitura Labial', base: 1, uncommon: true },
  { id: 'idioma_proprio', name: 'Língua (Nativa)', base: 'EDU' },
  { id: 'medicina', name: 'Medicina', base: 1 },
  { id: 'mergulho', name: 'Mergulho', base: 1 },
  { id: 'mundo_natural', name: 'Mundo Natural', base: 10 },
  { id: 'mitos_de_cthulhu', name: 'Mythos de Cthulhu', base: 0, noCreation: true },
  { id: 'nadar', name: 'Natação', base: 20 },
  { id: 'navegacao', name: 'Navegação', base: 10 },
  { id: 'credito', name: 'Nível de Crédito', base: 0, special: 'credito' },
  { id: 'ocultismo', name: 'Ocultismo', base: 5 },
  { id: 'operar_maquinario_pesado', name: 'Operar Maquinário Pesado', base: 1 },
  { id: 'persuasao', name: 'Persuasão', base: 10 },
  { id: 'punga', name: 'Prestidigitação', base: 10 },
  { id: 'primeiros_socorros', name: 'Primeiros Socorros', base: 30 },
  { id: 'psicanalise', name: 'Psicanálise', base: 1 },
  { id: 'psicologia', name: 'Psicologia', base: 10 },
  { id: 'rastrear', name: 'Rastrear', base: 10 },
  { id: 'pular', name: 'Saltar', base: 20 },
  { id: 'treinar_animais', name: 'Treinar Animais', base: 5, uncommon: true },
  { id: 'biblioteca', name: 'Usar Bibliotecas', base: 20 },
  { id: 'usar_computadores', name: 'Usar Computadores', base: 5, era: 'moderna' },
];

// Perícias que se dividem em várias (cada especialização é uma perícia separada).
// free: o jogador pode digitar uma especialização que não está na lista.
// label: como aparece o nome (ex.: "Língua (Latim)")
export const FAMILIES = [
  {
    id: 'arte_oficio', name: 'Arte/Ofício', base: 5, free: true,
    specs: [['Atuação', 5], ['Belas Artes', 5], ['Falsificação', 5], ['Fotografia', 5], ['Literatura', 5], ['Desenho Técnico', 5],
      ['Datilografia', 5], ['Taquigrafia', 5], ['Agricultura', 5], ['Culinária', 5], ['Instrumento musical', 5]],
  },
  {
    id: 'armas_de_fogo', name: 'Armas de Fogo', base: 20, free: false,
    specs: [['Arcos', 15], ['Armas Pesadas', 10], ['Artilharia', 1], ['Lança-Chamas', 10], ['Metralhadoras', 10],
      ['Pistolas', 20], ['Rifles/Espingardas', 25], ['Submetralhadoras', 15]],
  },
  {
    id: 'ciencia', name: 'Ciência', base: 1, free: true,
    specs: [['Astronomia', 1], ['Biologia', 1], ['Botânica', 1], ['Ciência Forense', 1], ['Criptografia', 1], ['Engenharia', 1],
      ['Farmácia', 1], ['Física', 1], ['Geologia', 1], ['Matemática', 1], ['Meteorologia', 1], ['Química', 1], ['Zoologia', 1]],
  },
  {
    id: 'idioma_outro', name: 'Língua (Outra)', base: 1, free: true, label: (s) => `Língua (${s})`,
    specs: [['Latim', 1], ['Inglês', 1], ['Francês', 1], ['Alemão', 1], ['Espanhol', 1], ['Italiano', 1], ['Grego', 1], ['Árabe', 1], ['Hebraico', 1], ['Russo', 1]],
  },
  {
    id: 'lutar', name: 'Lutar', base: 25, free: false,
    specs: [['Briga', 25], ['Chicotes', 5], ['Espadas', 20], ['Garrotes', 15], ['Lanças', 20], ['Machados', 15], ['Manguais', 10], ['Motosserras', 10]],
  },
  {
    id: 'pilotar', name: 'Pilotar', base: 1, free: true,
    specs: [['Aeronaves', 1], ['Barcos', 1], ['Dirigíveis', 1], ['Helicópteros', 1]],
  },
  {
    id: 'sobrevivencia', name: 'Sobrevivência', base: 10, free: true,
    specs: [['Deserto', 10], ['Mar', 10], ['Ártico', 10], ['Floresta', 10], ['Montanha', 10], ['Selva', 10]],
  },
];

const SIMPLE_BY_ID = new Map(SIMPLE_SKILLS.map((s) => [s.id, s]));
const FAMILY_BY_ID = new Map(FAMILIES.map((f) => [f.id, f]));

// Ids usados nas fichas feitas antes desta versão → perícia equivalente de hoje
export const LEGACY_SKILL_KEYS = {
  luta_briga: 'lutar::Briga',
  armas_de_fogo_pistola: 'armas_de_fogo::Pistolas',
  armas_de_fogo_rifle: 'armas_de_fogo::Rifles/Espingardas',
  armas_pesadas: 'armas_de_fogo::Armas Pesadas',
  atuacao: 'arte_oficio::Atuação',
  mecanica: 'consertos_mecanicos',
  pilotagem: 'pilotar',
};

// Nomes das perícias que existiam na versão antiga e já não estão no catálogo
const LEGACY_NAMES = { pilotar: 'Pilotar' };

export function skillKey(id, spec) { return spec ? `${id}::${spec}` : id; }

export function parseKey(key) {
  const k = LEGACY_SKILL_KEYS[key] || key;
  const i = k.indexOf('::');
  return i < 0 ? { id: k, spec: '' } : { id: k.slice(0, i), spec: k.slice(i + 2) };
}

export function getFamily(id) { return FAMILY_BY_ID.get(id) || null; }
export function isFamily(id) { return FAMILY_BY_ID.has(id); }

// Definição completa de uma perícia a partir da chave. Devolve null para perícias desconhecidas.
export function skillDef(key) {
  const { id, spec } = parseKey(key);
  const simple = SIMPLE_BY_ID.get(id);
  if (simple) return { ...simple, key: id, spec: '', family: null };
  const fam = FAMILY_BY_ID.get(id);
  if (!fam) return null;
  if (!spec) return { key: id, id, spec: '', family: fam, name: fam.name, base: fam.base, needsSpec: true };
  const known = fam.specs.find(([n]) => n.toLowerCase() === spec.toLowerCase());
  const label = fam.label ? fam.label(spec) : `${fam.name} (${spec})`;
  return { key: skillKey(id, known ? known[0] : spec), id, spec: known ? known[0] : spec, family: fam, name: label, base: known ? known[1] : fam.base };
}

export function skillName(key) {
  const d = skillDef(key);
  if (d) return d.name;
  const { id } = parseKey(key);
  return LEGACY_NAMES[id] || key;
}

export function skillBaseValue(def, attrs) {
  if (!def) return 0;
  if (def.base === 'DES/2') return Math.floor((attrs.destreza || 0) / 2);
  if (def.base === 'EDU') return attrs.educacao || 0;
  return def.base;
}

// Todas as perícias que o jogador pode escolher (perícias simples + especializações conhecidas), para listas e buscas.
export function allChoosableSkills(era) {
  const out = [];
  SIMPLE_SKILLS.forEach((s) => {
    if (s.special === 'credito' || s.noCreation) return;
    if (s.era && era && s.era !== era) return;
    out.push(skillDef(s.id));
  });
  FAMILIES.forEach((f) => f.specs.forEach(([n]) => out.push(skillDef(skillKey(f.id, n)))));
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

// Candidatas para um espaço de perícia "à escolha" de uma ocupação
export function familySpecKeys(familyId) {
  const f = FAMILY_BY_ID.get(familyId);
  return f ? f.specs.map(([n]) => skillKey(familyId, n)) : [];
}
