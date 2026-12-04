// Junta tudo o que aparece na ficha digital num objeto simples, que o PDF e o Word leem do mesmo jeito.
// Assim os dois arquivos mostram exatamente os mesmos números e textos que a ficha na tela.
import { findOccupation } from '../coc7e.js';
import { checkedKeys, sheetSkillRows } from '../sheetViewer.js';
import { formatBirthDate } from '../birth.js';

const ERA_LABEL = { '1920s': 'Década de 1920', moderna: 'Era moderna' };
const txt = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();

export const ATTRS = [
  ['FOR', 'forca', 'Força'], ['CON', 'constituicao', 'Constituição'], ['TAM', 'tamanho', 'Tamanho'], ['DES', 'destreza', 'Destreza'],
  ['APA', 'aparencia', 'Aparência'], ['INT', 'inteligencia', 'Inteligência'], ['POD', 'poder', 'Poder'], ['EDU', 'educacao', 'Educação'],
];

export function buildSheetDoc({ char, sheet, companions = [] }) {
  const a = sheet.antecedentes || {};
  const occ = findOccupation(sheet.occupation_id);
  const rows = sheetSkillRows(sheet);
  const used = new Set(checkedKeys(sheet));

  const skills = rows.map((r) => ({ name: r.name, total: r.total, used: used.has(r.key) }));
  (sheet.custom_skills || []).forEach((c) => {
    if (!c || !c.name) return;
    skills.push({ name: String(c.name), total: Number(c.value) || 0, used: used.has(c.id) });
  });
  skills.forEach((s) => { s.half = Math.floor(s.total / 2); s.fifth = Math.floor(s.total / 5); });

  const dodge = rows.find((r) => r.key === 'esquiva');
  const brawl = Number((rows.find((r) => r.key === 'lutar::Briga') || {}).total) || 25;
  const weapons = [{ name: 'Desarmado', regular: brawl, dificil: Math.floor(brawl / 2), extremo: Math.floor(brawl / 5), dano: '1d3+BD', alcance: '—', ataques: '1' }];
  (sheet.weapons || []).forEach((w) => {
    weapons.push({
      name: txt(w.name) || '—', regular: txt(w.regular || 0), dificil: txt(w.dificil || 0), extremo: txt(w.extremo || 0),
      dano: txt(w.dano) || '—', alcance: txt(w.alcance) || '—', ataques: txt(w.ataques || 1),
    });
  });

  const vital = (label, cur, max) => {
    const m = Math.max(0, Math.trunc(Number(max) || 0));
    const c = Number.isFinite(Number(cur ?? max)) ? Math.trunc(Number(cur ?? max ?? 0)) : 0;
    return { label, cur: c, max: m };
  };
  const era = (sheet.raw_skill_allocation && sheet.raw_skill_allocation.era) || '1920s';
  const money = sheet.dinheiro || {};

  return {
    name: txt(char && char.name) || 'Investigador sem nome',
    occupation: txt(occ ? occ.name : (sheet.raw_skill_allocation?.occupation?.name || (char && char.occupation))),
    era: ERA_LABEL[era] || '',
    facts: [
      ['Idade', txt(char && char.age)],
      ['Nascimento', formatBirthDate(a.data_nascimento)],
      ['Gênero', txt(char && char.gender)],
      ['Naturalidade', txt(char && char.birthplace)],
      ['Residência', txt(char && char.residence)],
    ],
    attrs: ATTRS.map(([abbr, key, name]) => {
      const v = Number(sheet[key]) || 0;
      return { abbr, name, value: v, half: Math.floor(v / 2), fifth: Math.floor(v / 5) };
    }),
    vitals: [
      vital('Pontos de Vida', sheet.pv_atual, sheet.pv_max),
      vital('Sanidade', sheet.sanidade_atual, sheet.sanidade_max),
      vital('Pontos de Magia', sheet.pm_atual, sheet.pm_max),
    ],
    luck: Number(sheet.sorte) || 0,
    derived: [
      ['Movimento', String(sheet.movimento || 8)],
      ['Bônus de Dano', txt(sheet.bonus_dano || '0') || '0'],
      ['Corpo', String(sheet.corpo ?? 0)],
      ['Esquiva', String(dodge ? dodge.total : Math.floor((Number(sheet.destreza) || 0) / 2))],
      ['Crédito', String(sheet.nivel_credito ?? 0)],
    ],
    skills,
    weapons,
    story: [
      ['Descrição Pessoal', a.descricao_pessoal], ['Características', a.caracteristicas],
      ['Ideologias / Crenças', a.ideologias], ['Ferimentos e Cicatrizes', a.ferimentos_cicatrizes],
      ['Pessoas Significativas', a.pessoas_significativas], ['Fobias e Manias', a.fobias_manias],
      ['Locais Importantes', a.locais_importantes], ['Tomos, Feitiços e Artefatos', a.tomos_artefatos],
      ['Pertences Queridos', a.pertences_queridos], ['Encontros com Entidades Estranhas', a.encontros_estranhos],
    ].map(([label, v]) => [label, txt(v)]),
    equipment: txt(sheet.equipment),
    money: [['Nível de Gastos', txt(money.nivel_gastos)], ['Dinheiro', txt(money.dinheiro)], ['Patrimônio', txt(money.patrimonio)]],
    backstory: txt(sheet.backstory),
    companions: companions.map(txt).filter(Boolean),
    generatedAt: new Date(),
  };
}

// Nome de arquivo seguro para o Windows, Mac e celular
export function safeFileName(name, ext) {
  const base = String(name || 'investigador')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 60)
    .trim() || 'investigador';
  return `Ficha - ${base}.${ext}`;
}
