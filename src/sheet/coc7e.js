// Regras de criação de investigadores de Chamado de Cthulhu 7ª edição (Livro do Guardião, capítulo 3).
// Só funções puras (sem tela, sem rede): o assistente de ficha usa tudo daqui.
import { rollDie } from '../lib/dice.js';
import { OCCUPATIONS } from './data/occupations.js';
import { INTERPERSONAL, SIMPLE_SKILLS, allChoosableSkills, familySpecKeys, getFamily, skillDef, skillKey } from './data/skills.js';

export const ATTRS = ['forca', 'constituicao', 'tamanho', 'destreza', 'aparencia', 'inteligencia', 'poder', 'educacao'];
export const ATTR_ABBR = { forca: 'FOR', constituicao: 'CON', tamanho: 'TAM', destreza: 'DES', aparencia: 'APA', inteligencia: 'INT', poder: 'POD', educacao: 'EDU' };
export const ATTR_NAME = { forca: 'Força', constituicao: 'Constituição', tamanho: 'Tamanho', destreza: 'Destreza', aparencia: 'Aparência', inteligencia: 'Inteligência', poder: 'Poder', educacao: 'Educação' };
export const ATTR_DICE = { forca: '3d6', constituicao: '3d6', tamanho: '2d6+6', destreza: '3d6', aparencia: '3d6', inteligencia: '2d6+6', poder: '3d6', educacao: '2d6+6' };
const KEY_BY_ABBR = Object.fromEntries(Object.entries(ATTR_ABBR).map(([k, v]) => [v, k]));

export const half = (n) => Math.floor((n || 0) / 2);
export const fifth = (n) => Math.floor((n || 0) / 5);

// ---------- Dados ----------
// O sorteio em si fica em lib/dice.js (gerador criptográfico, sem viés)
const d = rollDie;
export const roll3d6x5 = () => (d(6) + d(6) + d(6)) * 5;
export const roll2d6p6x5 = () => (d(6) + d(6) + 6) * 5;
export const rollD100 = () => d(100);
export const rollD10 = () => d(10);
export function rollAttribute(key) { return ATTR_DICE[key] === '2d6+6' ? roll2d6p6x5() : roll3d6x5(); }

// Resultado de um teste de perícia (Livro do Guardião):
// 01 é sempre sucesso crítico; 100 é sempre falha crítica; com a perícia abaixo de 50, de 96 a 100 também é falha crítica.
// Depois: até ⅕ do valor = extremo, até ½ = difícil, até o valor = regular; acima disso, fracasso.
export function skillTestOutcome(roll, target) {
  const t = Math.max(0, Math.floor(Number(target) || 0));
  if (roll === 1) return { label: 'Sucesso Crítico', cls: 'crit' };
  if (roll === 100 || (t < 50 && roll >= 96)) return { label: 'Falha Crítica', cls: 'fail' };
  if (roll <= fifth(t)) return { label: 'Sucesso Extremo', cls: 'crit' };
  if (roll <= half(t)) return { label: 'Sucesso Difícil', cls: 'good' };
  if (roll <= t) return { label: 'Sucesso Regular', cls: 'good' };
  return { label: 'Fracasso', cls: 'fail' };
}

// ---------- Idade ----------
// deduct: pontos a tirar de FOR/CON/DES (ou FOR/TAM aos 15–19), divididos como o jogador quiser
export const AGE_BANDS = [
  { min: 15, max: 19, deduct: { pool: 5, from: ['forca', 'tamanho'] }, apa: 0, edu: -5, eduChecks: 0, mov: 0, luckTwice: true },
  { min: 20, max: 39, deduct: null, apa: 0, edu: 0, eduChecks: 1, mov: 0 },
  { min: 40, max: 49, deduct: { pool: 5, from: ['forca', 'constituicao', 'destreza'] }, apa: -5, edu: 0, eduChecks: 2, mov: -1 },
  { min: 50, max: 59, deduct: { pool: 10, from: ['forca', 'constituicao', 'destreza'] }, apa: -10, edu: 0, eduChecks: 3, mov: -2 },
  { min: 60, max: 69, deduct: { pool: 20, from: ['forca', 'constituicao', 'destreza'] }, apa: -15, edu: 0, eduChecks: 4, mov: -3 },
  { min: 70, max: 79, deduct: { pool: 40, from: ['forca', 'constituicao', 'destreza'] }, apa: -20, edu: 0, eduChecks: 4, mov: -4 },
  { min: 80, max: 90, deduct: { pool: 80, from: ['forca', 'constituicao', 'destreza'] }, apa: -25, edu: 0, eduChecks: 4, mov: -5 },
];
export const AGE_MIN = 15;
export const AGE_MAX = 90;

export function ageBand(age) {
  const a = Number(age);
  if (!Number.isFinite(a)) return null;
  return AGE_BANDS.find((b) => a >= b.min && a <= b.max) || null;
}

// Cada melhoria de EDU: joga 1d100; se passar da EDU atual, ganha 1d10 (máximo 99).
// checks = [{roll, d10}] — guardamos os dados e recalculamos o ganho em ordem.
export function eduAfterChecks(eduStart, checks) {
  let edu = eduStart;
  const steps = [];
  for (const c of checks || []) {
    const success = c.roll > edu;
    const gain = success ? Math.min(c.d10, 99 - edu) : 0;
    steps.push({ roll: c.roll, d10: c.d10, success, gain, eduBefore: edu });
    edu += gain;
  }
  return { edu, steps };
}

// Atributos finais = rolados − ajustes de idade + melhorias de EDU
// base: atributos como rolados; adj: { deduct: {forca: n, ...}, eduChecks: [{roll,d10}] }
export function applyAge(base, age, adj, enabled = true) {
  const out = { ...base };
  const band = enabled ? ageBand(age) : null;
  const info = { band, deductUsed: 0, deductPool: band?.deduct?.pool || 0, eduSteps: [] };
  if (!band) return { attrs: out, info };
  if (band.deduct) {
    band.deduct.from.forEach((k) => {
      const n = Math.max(0, Math.floor(Number(adj?.deduct?.[k]) || 0));
      info.deductUsed += n;
      if (out[k] !== null && out[k] !== undefined) out[k] = Math.max(0, out[k] - n);
    });
  }
  if (band.apa && out.aparencia !== null && out.aparencia !== undefined) out.aparencia = Math.max(0, out.aparencia + band.apa);
  if (out.educacao !== null && out.educacao !== undefined) {
    out.educacao = Math.max(0, out.educacao + band.edu);
    const r = eduAfterChecks(out.educacao, (adj?.eduChecks || []).slice(0, band.eduChecks));
    out.educacao = r.edu;
    info.eduSteps = r.steps;
  }
  return { attrs: out, info };
}

// ---------- Atributos derivados ----------
export function damageBonus(forca, tamanho) {
  const s = (forca || 0) + (tamanho || 0);
  if (s <= 64) return { bd: '-2', build: -2 };
  if (s <= 84) return { bd: '-1', build: -1 };
  if (s <= 124) return { bd: '0', build: 0 };
  if (s <= 164) return { bd: '+1d4', build: 1 };
  if (s <= 204) return { bd: '+1d6', build: 2 };
  const n = 1 + Math.ceil((s - 204) / 80); // +1d6 e +1 de Corpo a cada 80 pontos acima de 204
  return { bd: `+${n}d6`, build: 1 + n };
}

export function movement(attrs, age, ageAdjusts = true) {
  const f = attrs.forca || 0, ds = attrs.destreza || 0, t = attrs.tamanho || 0;
  let mov = 8;
  if (f < t && ds < t) mov = 7;
  else if (f > t && ds > t) mov = 9;
  const band = ageAdjusts ? ageBand(age) : null;
  return mov + (band ? band.mov : 0);
}

export function derivedStats(attrs, age, ageAdjusts = true) {
  const a = attrs;
  const dmg = damageBonus(a.forca, a.tamanho);
  return {
    pv: Math.floor(((a.constituicao || 0) + (a.tamanho || 0)) / 10),
    pm: Math.floor((a.poder || 0) / 5),
    sanidade: a.poder || 0,
    movimento: movement(a, age, ageAdjusts),
    bonusDano: dmg.bd,
    corpo: dmg.build,
    esquiva: half(a.destreza),
    linguaNativa: a.educacao || 0,
  };
}

// ---------- Pontos de perícia ----------
export function evalPoints(formula, attrs) {
  const clean = String(formula).replace(/[()\s]/g, '');
  let total = 0;
  for (const term of clean.split('+')) {
    const m = term.match(/^([A-Z]{3})\*(\d+)$/) || term.match(/^(\d+)\*([A-Z]{3})$/);
    if (!m) continue;
    const abbr = isNaN(m[1]) ? m[1] : m[2];
    const mult = isNaN(m[1]) ? Number(m[2]) : Number(m[1]);
    total += (attrs[KEY_BY_ABBR[abbr]] || 0) * mult;
  }
  return total;
}

export function formatPointsFormula(formula) {
  return String(formula).replace(/[()]/g, '').replace(/\*/g, '×').replace(/\+/g, ' + ');
}

// Opções de fórmula da ocupação, com o valor de cada uma (a de maior valor vem marcada como sugerida)
export function occupationPointOptions(occ, attrs) {
  const opts = (occ?.points || []).map((f, i) => ({ index: i, formula: f, label: formatPointsFormula(f), value: evalPoints(f, attrs) }));
  const best = opts.reduce((b, o) => (b === null || o.value > opts[b].value ? o.index : b), null);
  return opts.map((o) => ({ ...o, suggested: o.index === best }));
}

export const personalPoints = (attrs) => (attrs.inteligencia || 0) * 2;

// ---------- Ocupações ----------
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function allOccupations() { return OCCUPATIONS; }
export function findOccupation(id) { return OCCUPATIONS.find((o) => o.id === id) || null; }

export function occupationAvailable(occ, era) { return !era || occ.era.includes(era); }

export function searchOccupations(query, era) {
  const q = norm(query).trim();
  return OCCUPATIONS.filter((o) => {
    if (!occupationAvailable(o, era)) return false;
    if (!q) return true;
    return [o.name, o.group, ...o.aliases].some((t) => norm(t).includes(q));
  });
}

// Espaços de perícia de uma ocupação ---------------------------------------
// kind: 'fixed' (uma perícia certa) | 'pick' (escolher entre candidatas) | 'spec' (escolher/digitar a especialização)
//       | 'any' (qualquer perícia)
function slotFamilyOnly(slot) { return slot && typeof slot === 'object' && slot.skill && slot.spec === '*'; }

export function slotInfo(slot, era) {
  if (typeof slot === 'string') return { kind: 'fixed', keys: [slot] };
  if (slot.skill && slot.spec && slot.spec !== '*') return { kind: 'fixed', keys: [skillKey(slot.skill, slot.spec)] };
  if (slotFamilyOnly(slot)) return { kind: 'spec', family: slot.skill, keys: familySpecKeys(slot.skill), free: !!getFamily(slot.skill)?.free };
  if (slot.skill) return { kind: 'fixed', keys: [slot.skill] };
  if (slot.group) return { kind: 'pick', keys: [...INTERPERSONAL] };
  if (slot.oneOf) {
    const keys = [];
    slot.oneOf.forEach((o) => {
      if (typeof o === 'string') keys.push(o);
      else if (o.skill && o.spec && o.spec !== '*') keys.push(skillKey(o.skill, o.spec));
      else if (o.skill && o.spec === '*') keys.push(...familySpecKeys(o.skill));
      else if (o.skill) keys.push(o.skill);
    });
    const freeFamilies = slot.oneOf.filter(slotFamilyOnly).map((o) => o.skill).filter((f) => getFamily(f)?.free);
    return { kind: 'pick', keys: [...new Set(keys)], freeFamilies };
  }
  return { kind: 'any', keys: allChoosableSkills(era).map((s) => s.key) };
}

// Quando um espaço só tem uma opção fechada, a perícia já vem escolhida
export function autoChoice(info) {
  if (info.kind === 'fixed') return { key: info.keys[0] };
  return null;
}

// ---------- Crédito, padrão de vida e dinheiro (Tabela II) ----------
export const LIVING_STANDARDS = [
  { id: 'pobretao', label: 'Pobretão', range: '0', min: -Infinity, max: 0 },
  { id: 'pobre', label: 'Pobre', range: '1 a 9', min: 1, max: 9 },
  { id: 'medio', label: 'Médio', range: '10 a 49', min: 10, max: 49 },
  { id: 'abastado', label: 'Abastado', range: '50 a 89', min: 50, max: 89 },
  { id: 'rico', label: 'Rico', range: '90 a 98', min: 90, max: 98 },
  { id: 'ricaco', label: 'Ricaço', range: '99 ou mais', min: 99, max: Infinity },
];

export function livingStandard(nc) {
  const n = Math.max(0, Math.floor(Number(nc) || 0));
  return LIVING_STANDARDS.find((s) => n >= s.min && n <= s.max) || LIVING_STANDARDS[0];
}

// [multiplicador de Dinheiro, multiplicador de Patrimônio, Nível de Gastos] por padrão de vida
const WEALTH = {
  '1920s': {
    pobretao: { cash: 0.5, assets: null, spend: 0.5, fixed: true },
    pobre: { cash: 1, assets: 10, spend: 2 },
    medio: { cash: 2, assets: 50, spend: 10 },
    abastado: { cash: 5, assets: 500, spend: 50 },
    rico: { cash: 20, assets: 2000, spend: 250 },
    ricaco: { cash: 50000, assets: 5000000, spend: 5000, fixed: true, assetsPlus: true },
  },
  moderna: {
    pobretao: { cash: 10, assets: null, spend: 10, fixed: true },
    pobre: { cash: 20, assets: 200, spend: 40 },
    medio: { cash: 40, assets: 1000, spend: 200 },
    abastado: { cash: 100, assets: 10000, spend: 1000 },
    rico: { cash: 400, assets: 40000, spend: 5000 },
    ricaco: { cash: 1000000, assets: 100000000, spend: 100000, fixed: true, assetsPlus: true },
  },
};

export function formatMoney(n) {
  if (!Number.isFinite(n)) return '—';
  const frac = Math.abs(n - Math.round(n)) > 1e-9;
  return '$' + n.toLocaleString('pt-BR', frac ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });
}

function formatBig(n) {
  if (n >= 1e6 && n % 1e6 === 0) return '$' + (n / 1e6).toLocaleString('pt-BR') + (n === 1e6 ? ' milhão' : ' milhões');
  return formatMoney(n);
}

export function wealthFor(nc, era = '1920s') {
  const n = Math.max(0, Math.floor(Number(nc) || 0));
  const std = livingStandard(n);
  const row = (WEALTH[era] || WEALTH['1920s'])[std.id];
  const cash = row.fixed ? row.cash : n * row.cash;
  const assets = row.assets === null ? null : (row.fixed ? row.assets : n * row.assets);
  const spend = row.spend;
  return {
    standard: std,
    cash, assets, spend,
    cashText: formatMoney(cash),
    assetsText: assets === null ? 'Nenhum' : (row.assetsPlus ? formatBig(assets) + ' ou mais' : formatMoney(assets)),
    spendText: formatMoney(spend),
  };
}

// ---------- Perícias: valores ----------
export const SKILL_CAP_SUGGESTED = 75; // regra opcional do livro para valores iniciais

// Um peso a mais que a lista de "demais perícias" precisa
export function isCreationSkill(key) {
  const def = skillDef(key);
  return !!def && !def.noCreation && def.special !== 'credito';
}

export const COMMON_SKILL_IDS = SIMPLE_SKILLS.filter((s) => !s.uncommon && !s.noCreation && s.special !== 'credito').map((s) => s.id);
