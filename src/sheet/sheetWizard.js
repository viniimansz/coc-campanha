import { sb } from '../lib/supabaseClient.js';
import { showToast, esc, jsArg, friendlyError } from '../lib/utils.js';
import { runBusy, confirmDialog, registerDirtyCheck } from '../lib/ux.js';
import { store } from '../lib/store.js';
import { sheetStore } from './sheetStore.js';
import { openSheetViewer } from './sheetViewer.js';
import * as R from './coc7e.js';
import { WEAPONS } from './data/weapons.js';
import { TIERS, isInReach, isRestricted, rowPrice, sumPrices, weaponPrice, weaponTier } from './weaponRules.js';
import { weaponArtId, weaponArtSvg } from './data/weaponArt.js';
import { BIRTH_MAX_YEAR, BIRTH_MIN_YEAR, normalizeBirthDate } from './birth.js';
import { occupationBlurb } from './data/occupationBlurbs.js';
import { skillInfoButton, skillInfoPanel } from './skillInfo.js';
import { registrarRolagem } from '../dice/rollLog.js';
import { diceIcon } from '../lib/icons.js';
import { FAMILIES, allChoosableSkills, getFamily, parseKey, skillBaseValue, skillDef, skillKey, skillName } from './data/skills.js';

// ============================================================
// Assistente de ficha. As regras (idade, PV, pontos, Crédito, dinheiro) vivem em coc7e.js;
// os dados do livro (ocupações, perícias, armas) vivem em data/. Aqui fica só a tela.
// ============================================================

const SW_STEP_META = {
  1: { title: 'Atributos', sub: 'Role os dados, informe a idade e veja os números finais do investigador. As rolagens ficam registradas para o Guardião.' },
  2: { title: 'Ocupação', sub: 'Escolha a profissão do investigador. Ela define as perícias treinadas e o Nível de Crédito.' },
  3: { title: 'Perícias', sub: 'Distribua os pontos de ocupação, o Nível de Crédito e os pontos pessoais.' },
  4: { title: 'Combate', sub: 'Escolha as armas do investigador. Os valores de ataque são calculados pelas perícias.' },
  5: { title: 'Antecedentes', sub: 'Dinheiro, equipamento e história. Tudo aqui pode ser ajustado depois.' },
};
const SW_TOTAL_STEPS = 5;
const ERAS = { '1920s': 'Década de 1920 (clássica)', moderna: 'Era moderna' };
const METHODS = {
  dados: 'Rolar os dados (padrão do livro)',
  rapido: 'Tiro rápido (valores prontos)',
  pontos: 'Comprar pontos (460 pontos)',
};
const QUICK_VALUES = [40, 50, 50, 50, 60, 60, 70, 80];
const POINT_BUY_TOTAL = 460;
const SKILL_SOFT_CAP = R.SKILL_CAP_SUGGESTED;

let swState = null;
let swEditingSheetCharId = null;
let swExistingSheetId = null;
let swOtherPlayerChar = null; // quando o Guardião edita a ficha de outro jogador: o investigador dele (senão, null)
let swSelectedChipId = null;
let swPreviewOccId = null; // ocupação com a descrição aberta na etapa 2 (ainda não confirmada)
const WEAPON_BY_ID = new Map(WEAPONS.map((w) => [w.id, w]));
let weaponView = { mode: 'reach' }; // catálogo de armas: 'reach' (ao meu alcance) ou 'all' (todas da época)

function newState() {
  return {
    era: '1920s', age: null, birthDate: '', method: 'dados', ageAuto: true,
    base: Object.fromEntries(R.ATTRS.map((k) => [k, null])),
    rolledPool: [],
    adj: { deduct: {}, eduChecks: [] },
    sorteRolls: [], sorte: null,
    occupationId: null, occFormula: 0,
    slotChoice: {}, slotPoints: {}, creditPoints: 0,
    persPoints: {}, persExtra: [], customSkills: [],
    weapons: [], equipment: '', backstory: '', antecedentes: {},
    dinheiro: {}, dinheiroAuto: true, nivelCredito: 0,
    legacy: false, legacyDropped: { occ: 0, pers: 0 },
  };
}

// ---------- Aviso de alterações não salvas ----------
let swDirty = false;
export function markSheetDirty() { swDirty = true; }
registerDirtyCheck(() => swDirty && document.getElementById('sheet-wizard-overlay').classList.contains('open'));

(function watchWizardChanges() {
  const overlay = document.getElementById('sheet-wizard-overlay');
  if (!overlay) return;
  const onEdit = (e) => { if (!e.target.closest('.search-field, .sw-wc-filters')) swDirty = true; };
  overlay.addEventListener('input', onEdit);
  overlay.addEventListener('change', onEdit);
  overlay.addEventListener('click', (e) => {
    if (e.target.closest('.sw-panel') && !e.target.closest('.form-actions, .search-field, .sw-step, .sw-wc-filters, .sw-budget-help')) swDirty = true;
  });
})();

export async function requestCloseSheetWizard() {
  if (!swDirty) { closeSheetWizard(); return; }
  const ok = await confirmDialog({
    title: 'Fechar sem finalizar a ficha?',
    text: 'As alterações desta ficha ainda não foram salvas e serão perdidas.',
    confirmLabel: 'Fechar sem salvar',
    cancelLabel: 'Continuar editando',
    danger: true,
  });
  if (ok) closeSheetWizard();
}

// As listas de perícias e ocupações agora vêm do código (data/), não mais do banco.
export async function loadSheetReferenceData() { /* nada a carregar */ }

// ---------- Cálculos a partir do estado ----------
const $ = (id) => document.getElementById(id);
const sum = (arr) => arr.reduce((s, n) => s + (Number(n) || 0), 0);

function ageData() { return R.applyAge(swState.base, swState.age, swState.adj, swState.ageAuto); }
function finalAttrs() { return ageData().attrs; }
function numAttrs() { const a = finalAttrs(); return Object.fromEntries(R.ATTRS.map((k) => [k, a[k] || 0])); }
function currentBand() { return swState.ageAuto ? R.ageBand(swState.age) : null; }
function currentOcc() { return R.findOccupation(swState.occupationId); }
function occSlots() { return currentOcc()?.skills || []; }

function slotKeyOf(i) {
  const slot = occSlots()[i];
  if (slot === undefined) return null;
  const info = R.slotInfo(slot, swState.era);
  if (info.kind === 'fixed') return info.keys[0];
  const c = swState.slotChoice[i];
  if (!c || !c.pick) return null;
  if (c.pick.endsWith('::*')) {
    const spec = String(c.spec || '').trim();
    return spec ? skillKey(c.pick.slice(0, -3), spec) : null;
  }
  return c.pick;
}

function occPointsOnKey(key) {
  let s = 0;
  occSlots().forEach((_, i) => { if (slotKeyOf(i) === key) s += swState.slotPoints[i] || 0; });
  return s;
}
function persPointsOnKey(key) { return swState.persPoints[key] || 0; }
function baseOf(key) { return skillBaseValue(skillDef(key), numAttrs()); }
function totalOf(key) { return Math.min(99, baseOf(key) + occPointsOnKey(key) + persPointsOnKey(key)); }

function pools() {
  const A = numAttrs();
  const opts = R.occupationPointOptions(currentOcc(), A);
  const opt = opts[Math.min(swState.occFormula, Math.max(0, opts.length - 1))] || null;
  const occTotal = opt ? opt.value : 0;
  const slotsUsed = sum(occSlots().map((_, i) => swState.slotPoints[i] || 0));
  const occUsed = slotsUsed + (swState.creditPoints || 0);
  const persTotal = R.personalPoints(A);
  const persUsed = sum(Object.values(swState.persPoints)) + sum(swState.customSkills.map((c) => parseInt(c.value, 10) || 0));
  return { opts, opt, occTotal, occUsed, occLeft: occTotal - occUsed, persTotal, persUsed, persLeft: persTotal - persUsed };
}

function creditRange() { const o = currentOcc(); return o ? o.credit : [0, 99]; }

// ---------- Abrir / fechar ----------
// Sem argumento: o investigador que está aberto no formulário de Investigadores (o do próprio jogador).
// Com o id de um investigador de OUTRO jogador: só o Guardião, e só se a ficha já existir (o banco só deixa
// o dono criar a primeira; o Guardião altera as que existem).
export async function openSheetWizard(charIdArg) {
  const charId = (typeof charIdArg === 'string' && charIdArg) || store.editingCharId;
  if (!charId) { showToast('Salve o investigador antes de criar a ficha digital.', 'info'); return; }

  const mine = (store.myCharacters || []).find((c) => c.id === charId) || null;
  const char = mine || (sheetStore.svCurrentChar && sheetStore.svCurrentChar.id === charId ? sheetStore.svCurrentChar : null);
  if (!mine && !store.isGuardian) { showToast('Só quem joga com este investigador pode editar a ficha dele.', 'info'); return; }

  swEditingSheetCharId = charId;
  swOtherPlayerChar = mine ? null : (char || { id: charId });
  swExistingSheetId = null;
  swState = newState();
  weaponView = { mode: 'reach' };
  const trainedBox = $('sw-wf-trained');
  if (trainedBox) trainedBox.checked = false;

  const charAge = parseInt(char && char.age, 10);
  if (Number.isFinite(charAge) && charAge >= R.AGE_MIN && charAge <= R.AGE_MAX) swState.age = charAge;

  const { data: existing, error: existingError } = await sb.from('coc_sheets').select('*').eq('character_id', charId).maybeSingle();
  if (existingError) {
    showToast(friendlyError(existingError, 'abrir a ficha'), 'error');
    return;
  }
  if (!mine && !existing) {
    showToast(`${(char && char.name) || 'Este investigador'} ainda não tem ficha digital. Só quem joga com ele cria a primeira; depois o Guardião pode editá-la.`, 'info');
    return;
  }
  if (existing) {
    swExistingSheetId = existing.id;
    loadExistingSheet(existing);
  }

  // Aviso fixo no topo: de quem é a ficha que o Guardião está mexendo
  const guardianNote = $('sw-guardian-note');
  if (guardianNote) {
    guardianNote.hidden = !swOtherPlayerChar;
    guardianNote.textContent = swOtherPlayerChar
      ? `Você está editando, como Guardião, a ficha de ${(char && char.name) || 'outro jogador'}. As alterações valem para o jogador: vida, magia e sanidade atuais não mudam, só os máximos.`
      : '';
  }

  swDirty = false;
  swSelectedChipId = null;
  swPreviewOccId = null;
  $('sheet-wizard-overlay').classList.add('open');
  goToStep(1);
}

// Fichas novas (v2) guardam tudo o que o assistente precisa para reabrir igualzinho.
// Fichas feitas na versão anterior são convertidas da melhor forma possível.
function loadExistingSheet(e) {
  const raw = e.raw_skill_allocation || {};
  const s = swState;
  s.weapons = (e.weapons || []).map((w) => ({ ...w }));
  s.equipment = e.equipment || '';
  s.backstory = e.backstory || '';
  s.antecedentes = e.antecedentes || {};
  s.birthDate = normalizeBirthDate(s.antecedentes.data_nascimento);
  s.dinheiro = e.dinheiro || {};
  s.dinheiroAuto = !(s.dinheiro.nivel_gastos || s.dinheiro.dinheiro || s.dinheiro.patrimonio);
  s.nivelCredito = e.nivel_credito || 0;
  s.customSkills = (e.custom_skills || []).map((c) => ({ ...c }));
  s.occupationId = R.findOccupation(e.occupation_id) ? e.occupation_id : null;

  if (raw.__v === 2) {
    s.era = raw.era || '1920s';
    s.age = raw.age ?? s.age;
    s.method = raw.method || 'dados';
    s.ageAuto = raw.ageAuto !== false;
    s.base = { ...s.base, ...raw.base };
    s.adj = { deduct: { ...(raw.adj?.deduct || {}) }, eduChecks: [...(raw.adj?.eduChecks || [])] };
    s.sorteRolls = raw.sorteRolls || [];
    s.sorte = e.sorte ?? null;
    s.occFormula = raw.occFormula || 0;
    s.slotChoice = raw.slotChoice || {};
    s.slotPoints = raw.slotPoints || {};
    s.creditPoints = raw.creditPoints || 0;
    s.persPoints = raw.persPoints || {};
    s.persExtra = raw.persExtra || [];
    return;
  }

  // ----- ficha antiga: os atributos guardados já são os finais -----
  s.legacy = true;
  s.ageAuto = false;
  R.ATTRS.forEach((k) => { s.base[k] = e[k] ?? null; });
  s.sorte = e.sorte ?? null;
  const occ = currentOcc();
  s.occFormula = Math.max(0, R.occupationPointOptions(occ, numAttrs()).findIndex((o) => o.suggested));
  convertLegacyAllocation(raw, occ, e.nivel_credito || 0);
}

// Distribui os pontos de uma ficha antiga nas regras novas SEM nunca passar do que cada reserva permite.
// (Antes, os pontos de ocupação que não achavam espaço iam para os pessoais e estouravam: "restam -140 de 130".)
// O que não cabe é descartado e avisado na etapa de perícias, para a pessoa redistribuir.
function convertLegacyAllocation(raw, occ, oldCredit) {
  const s = swState;
  s.legacyDropped = { occ: 0, pers: 0 };
  const P = pools();

  // Crédito: dentro da faixa da ocupação e do total de pontos de ocupação
  s.creditPoints = occ ? Math.max(occ.credit[0], Math.min(occ.credit[1], oldCredit, Math.max(P.occTotal, occ.credit[0]))) : oldCredit;
  let occLeft = Math.max(0, P.occTotal - s.creditPoints);
  let persLeft = Math.max(0, P.persTotal - sum(s.customSkills.map((c) => parseInt(c.value, 10) || 0)));

  // Acha (ou prepara) o espaço da ocupação que recebe a perícia `def`
  const findSlot = (def) => {
    const slots = occ?.skills || [];
    // 1º um espaço que já é essa perícia (fixo, ou escolhido há pouco), 2º um espaço de escolha livre em que ela cabe
    for (let i = 0; i < slots.length; i++) {
      if (slotKeyOf(i) === def.key) return { i, choice: null };
    }
    for (let i = 0; i < slots.length; i++) {
      if (slotKeyOf(i)) continue; // espaço já usado
      const info = R.slotInfo(slots[i], s.era);
      if (info.kind === 'fixed') continue;
      if (info.keys.includes(def.key)) return { i, choice: { pick: def.key, spec: '' } };
      const famId = def.family?.id;
      const freeOk = famId && def.family.free && (info.kind === 'any' || (info.kind === 'spec' && info.family === famId && info.free) || (info.freeFamilies || []).includes(famId));
      if (freeOk && def.spec) return { i, choice: { pick: famId + '::*', spec: def.spec } };
    }
    return null;
  };

  Object.entries(raw || {}).forEach(([oldKey, v]) => {
    const def = skillDef(oldKey);
    if (!def || def.needsSpec) return;
    const key = def.key;
    const room = () => Math.max(0, 99 - baseOf(key) - occPointsOnKey(key) - persPointsOnKey(key));

    const occWant = Math.max(0, parseInt(v && v.occ, 10) || 0);
    if (occWant) {
      const slot = findSlot(def);
      const give = slot ? Math.min(occWant, occLeft, room()) : 0;
      if (slot && give > 0) {
        if (slot.choice) s.slotChoice[slot.i] = slot.choice;
        s.slotPoints[slot.i] = (s.slotPoints[slot.i] || 0) + give;
        occLeft -= give;
      }
      s.legacyDropped.occ += occWant - give;
    }

    const persWant = Math.max(0, parseInt(v && v.pers, 10) || 0);
    if (persWant) {
      const give = Math.min(persWant, persLeft, room());
      if (give > 0) { s.persPoints[key] = (s.persPoints[key] || 0) + give; persLeft -= give; }
      s.legacyDropped.pers += persWant - give;
    }
  });
}

export function closeSheetWizard() {
  swDirty = false;
  $('sheet-wizard-overlay').classList.remove('open');
}

export function goToStep(step) {
  document.querySelectorAll('.sw-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.sw-step').forEach((s, i) => {
    s.classList.remove('active');
    s.classList.toggle('done', (i + 1) < step);
    if ((i + 1) === step) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
  });
  $('sw-panel-' + step).classList.add('active');
  $('sw-tab-' + step).classList.add('active');

  const meta = SW_STEP_META[step];
  const eyebrow = $('sw-eyebrow'), heading = $('sw-heading'), sub = $('sw-sub'), count = $('sw-count'), bar = $('sw-progress-bar');
  if (eyebrow) eyebrow.textContent = 'Etapa ' + step + ' de ' + SW_TOTAL_STEPS;
  if (heading && meta) heading.textContent = meta.title;
  if (sub && meta) sub.textContent = meta.sub;
  if (count) count.innerHTML = step + '<span>/' + SW_TOTAL_STEPS + '</span>';
  if (bar) bar.style.width = Math.round((step / SW_TOTAL_STEPS) * 100) + '%';
  const progress = $('sw-progress');
  if (progress) {
    progress.setAttribute('aria-valuenow', String(step));
    progress.setAttribute('aria-valuetext', 'Etapa ' + step + ' de ' + SW_TOTAL_STEPS + ': ' + (meta ? meta.title : ''));
  }
  const box = document.querySelector('.sheet-wizard-box');
  if (box) box.scrollTop = 0;

  if (step === 1) renderAttributeStep();
  if (step === 2) renderOccupationsList();
  if (step === 3) renderSkillsStep();
  if (step === 4) renderWeaponsStep();
  if (step === 5) renderAntecedentesStep();

  if (window.tutMarkDone) window.tutMarkDone('wizard-open');
  if (step === SW_TOTAL_STEPS && window.tutMarkDone) window.tutMarkDone('wizard-finish');
}

// ============================================================
// ETAPA 1 — ATRIBUTOS
// ============================================================
export function renderAttributeStep() {
  renderBasics();
  renderRollControls();
  renderPool();
  renderAttrGrid();
  refreshAttrDerived();
}

function renderBasics() {
  const s = swState;
  $('sw-basics').innerHTML = `
    <div class="sw-basics-grid">
      <div class="form-group">
        <label class="form-label" for="sw-era">Ambientação</label>
        <select id="sw-era" class="form-input" onchange="setEra(this.value)">
          ${Object.entries(ERAS).map(([v, l]) => `<option value="${v}" ${s.era === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        <small class="sw-hint">Muda a lista de ocupações, armas e a tabela de dinheiro.</small>
      </div>
      <div class="form-group">
        <label class="form-label" for="sw-age">Idade (de ${R.AGE_MIN} a ${R.AGE_MAX} anos)</label>
        <input id="sw-age" type="number" class="form-input" min="${R.AGE_MIN}" max="${R.AGE_MAX}" inputmode="numeric" value="${s.age ?? ''}" oninput="setAge(this.value)" />
        <small class="sw-hint">A idade ajusta os atributos sozinha, como manda o livro.</small>
      </div>
      <div class="form-group">
        <label class="form-label" for="sw-birth">Data de nascimento</label>
        <input id="sw-birth" type="date" class="form-input" min="${BIRTH_MIN_YEAR}-01-01" max="${BIRTH_MAX_YEAR}-12-31" value="${esc(s.birthDate || '')}" oninput="setBirthDate(this.value)" />
        <small class="sw-hint">Opcional. Aparece na ficha e nos arquivos de PDF e Word. Não muda nenhum cálculo.</small>
      </div>
      <div class="form-group">
        <label class="form-label" for="sw-method">Como definir os atributos</label>
        <select id="sw-method" class="form-input" onchange="setAttrMethod(this.value)">
          ${Object.entries(METHODS).map(([v, l]) => `<option value="${v}" ${s.method === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select>
        <small class="sw-hint" id="sw-method-hint"></small>
      </div>
    </div>`;
  const hints = {
    dados: 'Cada atributo usa os dados dele: 3d6×5, ou 2d6+6×5 para TAM, INT e EDU.',
    rapido: 'Valores prontos para começar a jogar logo: distribua 40, 50, 50, 50, 60, 60, 70 e 80.',
    pontos: `Divida ${POINT_BUY_TOTAL} pontos entre os oito atributos, de 15 a 90 em cada.`,
  };
  $('sw-method-hint').textContent = hints[s.method];
}

export function setEra(value) {
  if (!ERAS[value]) return;
  swState.era = value;
  // Uma ocupação que só existe na outra época deixa de valer
  const occ = currentOcc();
  if (occ && !R.occupationAvailable(occ, value)) {
    showToast('A ocupação escolhida não existe nessa ambientação. Escolha outra na etapa 2.', 'info');
    resetOccupation(null);
  }
  refreshAttrDerived();
}

export function setAge(value) {
  const n = value === '' ? null : parseInt(value, 10);
  swState.age = Number.isFinite(n) ? n : null;
  refreshAttrDerived();
}

// A data não entra em nenhuma conta: só é guardada. Um valor incompleto ou impossível vira "sem data".
export function setBirthDate(value) {
  swState.birthDate = normalizeBirthDate(value);
}

export function setAttrMethod(value) {
  if (!METHODS[value]) return;
  swState.method = value;
  swState.rolledPool = [];
  swSelectedChipId = null;
  renderBasics();
  renderRollControls();
  renderPool();
  refreshAttrDerived();
}

function renderRollControls() {
  const m = swState.method;
  let html = '';
  if (m === 'dados') {
    html = `<button class="btn-small primary-small" onclick="rollAllAttributes()">${diceIcon()}Rolar tudo (na ordem do livro)</button>
            <button class="btn-small" onclick="rollPoolForChoice()">Rolar para escolher onde colocar</button>`;
  } else if (m === 'rapido') {
    html = `<button class="btn-small primary-small" onclick="loadQuickValues()">Carregar os valores prontos</button>`;
  }
  if (m !== 'pontos') html += `<button class="btn-small" onclick="clearRolledPool()">Limpar valores</button>`;
  $('sw-roll-controls').innerHTML = html;
}

// As rolagens da criação também vão para o histórico do Guardião (em nome do investigador que está sendo montado)
function logCriacao(titulo, detalhe, resultado) {
  registrarRolagem({ origem: 'criacao', titulo, detalhe, resultado, characterId: swEditingSheetCharId || null });
}

function newChip(value, formula) {
  return { id: 'c' + Date.now() + '_' + Math.random().toString(36).slice(2), value, formula, used: false };
}

// Padrão do livro: cada atributo rola os próprios dados, na ordem
export function rollAllAttributes() {
  R.ATTRS.forEach((k) => { swState.base[k] = R.rollAttribute(k); });
  swState.rolledPool = [];
  swState.adj.eduChecks = []; // a EDU mudou: as melhorias antigas não valem mais
  swSelectedChipId = null;
  renderAttributeStep();
  showToast('Atributos rolados. Se não gostar, role de novo.', 'success');
  logCriacao('Atributos', R.ATTRS.map((k) => `${R.ATTR_ABBR[k]} ${swState.base[k]}`).join(' · '));
}

// Opção 3 do livro: 5 rolagens de 3d6×5 e 3 de 2d6+6×5, colocadas onde o jogador quiser
export function rollPoolForChoice() {
  swState.rolledPool = [
    ...Array.from({ length: 5 }, () => newChip(R.roll3d6x5(), '3d6×5')),
    ...Array.from({ length: 3 }, () => newChip(R.roll2d6p6x5(), '2d6+6×5')),
  ];
  swSelectedChipId = null;
  renderPool();
  refreshAttrDerived();
  const pool = swState.rolledPool;
  logCriacao('Valores para distribuir', `3d6×5: ${pool.slice(0, 5).map((c) => c.value).join(', ')} · 2d6+6×5: ${pool.slice(5).map((c) => c.value).join(', ')}`);
}

export function loadQuickValues() {
  swState.rolledPool = QUICK_VALUES.map((v) => newChip(v, 'fixo'));
  swSelectedChipId = null;
  renderPool();
}

export function clearRolledPool() {
  swState.rolledPool = [];
  swSelectedChipId = null;
  R.ATTRS.forEach((k) => { swState.base[k] = null; });
  swState.adj.eduChecks = [];
  renderAttributeStep();
}

function renderPool() {
  const pool = $('sw-rolled-pool');
  const m = swState.method;
  if (m === 'pontos') { pool.innerHTML = '<div class="sw-pool-info" id="sw-pool-info"></div>'; return; }
  if (!swState.rolledPool.length) {
    pool.innerHTML = '<p class="sv-empty">' + (m === 'dados'
      ? 'Use “Rolar tudo” para preencher os oito atributos de uma vez, ou digite valores que você já rolou fora do site.'
      : 'Carregue os valores prontos e escolha onde colocar cada um, ou digite os números direto nos campos abaixo.') + '</p>';
    return;
  }
  pool.innerHTML = swState.rolledPool.map((chip) => `
    <div class="sw-rolled-chip ${chip.used ? 'used' : ''} ${chip.id === swSelectedChipId ? 'selected' : ''}" draggable="${!chip.used}" data-chip-id="${chip.id}"
      ondragstart="onChipDragStart(event, '${chip.id}')" onclick="onChipClick('${chip.id}')">
      ${chip.value} <span class="sw-chip-formula">(${chip.formula})</span>
    </div>`).join('') +
    `<div class="sw-rolled-hint">${swSelectedChipId ? 'Agora toque no atributo onde quer colocar esse valor.' : 'Toque num valor para selecioná-lo e depois no atributo desejado (ou arraste, no computador).'}</div>`;
}

function renderAttrGrid() {
  $('sw-attr-grid').innerHTML = R.ATTRS.map((key) => `
    <div class="sw-attr-card" id="sw-attr-card-${key}" ondragover="event.preventDefault(); this.classList.add('drag-over')" ondragleave="this.classList.remove('drag-over')" ondrop="onAttrDrop(event, '${key}')" onclick="onAttrCardClick('${key}')">
      <div class="sw-attr-label" title="${R.ATTR_NAME[key]}">${R.ATTR_ABBR[key]}</div>
      <div class="sw-attr-value"><input type="number" min="0" max="99" inputmode="numeric" aria-label="${R.ATTR_NAME[key]} (${R.ATTR_ABBR[key]}), de 0 a 99" value="${swState.base[key] ?? ''}" oninput="setAttrManual('${key}', this.value)" onclick="event.stopPropagation()" /></div>
      <div class="sw-attr-formula">${R.ATTR_DICE[key]}×5</div>
      <div class="sw-attr-final" id="sw-attr-final-${key}"></div>
    </div>`).join('');
}

export function onChipDragStart(ev, chipId) { ev.dataTransfer.setData('text/plain', chipId); }

export function onChipClick(chipId) {
  const chip = swState.rolledPool.find((c) => c.id === chipId);
  if (!chip || chip.used) return;
  swSelectedChipId = swSelectedChipId === chipId ? null : chipId;
  renderPool();
}

function placeChip(chip, attrKey) {
  chip.used = true;
  swState.base[attrKey] = chip.value;
  swSelectedChipId = null;
  renderPool();
  renderAttrGrid();
  refreshAttrDerived();
}

export function onAttrCardClick(attrKey) {
  if (!swSelectedChipId) return;
  const chip = swState.rolledPool.find((c) => c.id === swSelectedChipId);
  if (!chip || chip.used) { swSelectedChipId = null; return; }
  placeChip(chip, attrKey);
}

export function onAttrDrop(ev, attrKey) {
  ev.preventDefault();
  $('sw-attr-card-' + attrKey).classList.remove('drag-over');
  const chip = swState.rolledPool.find((c) => c.id === ev.dataTransfer.getData('text/plain'));
  if (!chip || chip.used) return;
  placeChip(chip, attrKey);
}

export function setAttrManual(key, val) {
  let n = val === '' ? null : parseInt(val, 10);
  if (Number.isNaN(n)) n = null;
  if (n !== null && (n < 0 || n > 99)) {
    n = Math.min(99, Math.max(0, n));
    const input = document.querySelector('#sw-attr-card-' + key + ' input');
    if (input) input.value = n;
    showToast('Os atributos vão de 0 a 99. O valor foi ajustado para ' + n + '.', 'info');
  }
  swState.base[key] = n;
  if (key === 'educacao') swState.adj.eduChecks = [];
  refreshAttrDerived();
}

// Atualiza tudo o que depende dos atributos/idade SEM redesenhar os campos onde a pessoa está digitando
function refreshAttrDerived() {
  const { attrs, info } = ageData();
  R.ATTRS.forEach((k) => {
    const el = $('sw-attr-final-' + k);
    if (!el) return;
    const b = swState.base[k];
    if (b === null || b === undefined) { el.textContent = ''; return; }
    const f = attrs[k];
    const changed = f !== b;
    el.innerHTML = (changed ? `<strong>Final: ${f}</strong> <span class="sw-attr-diff">(${f - b > 0 ? '+' : '−'}${Math.abs(f - b)})</span><br>` : '') + `<span>½ ${R.half(f)} · ⅕ ${R.fifth(f)}</span>`;
  });
  renderAgePanel(info);
  renderLuckPanel();
  renderDerivedPreview();
  const poolInfo = $('sw-pool-info');
  if (poolInfo) {
    const total = sum(R.ATTRS.map((k) => swState.base[k] || 0));
    const out = R.ATTRS.filter((k) => swState.base[k] !== null && (swState.base[k] < 15 || swState.base[k] > 90));
    poolInfo.className = 'sw-pool-info' + (total === POINT_BUY_TOTAL && !out.length ? ' ok' : total > POINT_BUY_TOTAL ? ' over' : '');
    poolInfo.innerHTML = `Pontos usados: <strong>${total}</strong> de ${POINT_BUY_TOTAL}` + (total < POINT_BUY_TOTAL ? ` (faltam ${POINT_BUY_TOTAL - total})` : total > POINT_BUY_TOTAL ? ` (${total - POINT_BUY_TOTAL} a mais)` : ' ✓')
      + (out.length ? `<br>Fora do intervalo de 15 a 90: ${out.map((k) => R.ATTR_ABBR[k]).join(', ')}.` : '');
  }
}

function renderAgePanel(info) {
  const el = $('sw-age-panel');
  const age = swState.age;
  const toggle = `<label class="sw-check"><input type="checkbox" ${swState.ageAuto ? 'checked' : ''} onchange="toggleAgeAuto(this.checked)" /> Aplicar os ajustes de idade automaticamente</label>`;
  if (age === null || age < R.AGE_MIN || age > R.AGE_MAX) {
    el.innerHTML = `<div class="sw-panel-box"><div class="sw-box-title">Ajustes de idade</div><p class="sw-hint">Informe a idade (de ${R.AGE_MIN} a ${R.AGE_MAX} anos) para ver os ajustes que o livro pede.</p></div>`;
    return;
  }
  if (!swState.ageAuto) {
    el.innerHTML = `<div class="sw-panel-box"><div class="sw-box-title">Ajustes de idade</div>${toggle}<p class="sw-hint">Desligado: os números digitados acima são tratados como finais, e nada é descontado pela idade.${swState.legacy ? ' (Esta ficha foi criada antes dos ajustes automáticos.)' : ''}</p></div>`;
    return;
  }
  const band = info.band;
  const lines = [];
  if (band.deduct) {
    const label = band.deduct.from.map((k) => R.ATTR_ABBR[k]).join(', ').replace(/, ([^,]*)$/, ' ou $1');
    const used = info.deductUsed, pool = band.deduct.pool;
    lines.push(`<div class="sw-age-line"><div>Tire <strong>${pool} pontos</strong> de ${label}, divididos como quiser:</div>
      <div class="sw-deduct-row">${band.deduct.from.map((k) => `
        <label>${R.ATTR_ABBR[k]} <input type="number" min="0" max="${pool}" inputmode="numeric" value="${swState.adj.deduct[k] || 0}" onchange="setDeduct('${k}', this.value)" /></label>`).join('')}
        <span class="sw-deduct-count ${used === pool ? 'ok' : (used > pool ? 'over' : '')}">${used} de ${pool}</span></div></div>`);
  }
  if (band.apa) lines.push(`<div class="sw-age-line">Aparência: <strong>${band.apa}</strong> (automático)</div>`);
  if (band.edu) lines.push(`<div class="sw-age-line">Educação: <strong>${band.edu}</strong> (automático)</div>`);
  if (band.mov) lines.push(`<div class="sw-age-line">Movimento: <strong>${band.mov}</strong> (automático)</div>`);
  if (band.luckTwice) lines.push('<div class="sw-age-line">Sorte: role duas vezes e fique com o maior valor (veja o quadro de Sorte abaixo).</div>');
  if (band.eduChecks) {
    const done = swState.adj.eduChecks.length >= band.eduChecks;
    const steps = info.eduSteps;
    lines.push(`<div class="sw-age-line"><div>Melhorias de Educação: <strong>${band.eduChecks}</strong> ${band.eduChecks === 1 ? 'teste' : 'testes'} (1d100: se passar da EDU atual, ganha 1d10 de EDU, máximo 99).</div>
      <div class="sw-edu-actions"><button class="btn-small ${done ? '' : 'primary-small'}" onclick="rollEduChecks()" ${swState.base.educacao === null ? 'disabled' : ''}>${diceIcon()}${done ? 'Rolar de novo' : 'Rolar melhorias de EDU'}</button>
      ${swState.base.educacao === null ? '<span class="sw-hint">Defina a Educação primeiro.</span>' : ''}</div>
      ${steps.length ? `<ul class="sw-edu-steps">${steps.map((st) => `<li>d100 = <strong>${st.roll}</strong> contra EDU ${st.eduBefore}: ${st.success ? `passou, +${st.gain} (1d10 = ${st.d10})` : 'não passou, sem ganho'}</li>`).join('')}</ul>` : ''}</div>`);
  }
  el.innerHTML = `<div class="sw-panel-box"><div class="sw-box-title">Ajustes de idade — ${band.min} a ${band.max} anos</div>${toggle}${lines.join('')}</div>`;
}

export function toggleAgeAuto(on) {
  swState.ageAuto = !!on;
  refreshAttrDerived();
}

export function setDeduct(key, value) {
  const band = R.ageBand(swState.age);
  const n = Math.max(0, parseInt(value, 10) || 0);
  swState.adj.deduct[key] = n;
  if (band?.deduct) {
    const used = sum(band.deduct.from.map((k) => swState.adj.deduct[k] || 0));
    if (used > band.deduct.pool) showToast(`O livro manda tirar ${band.deduct.pool} pontos no total. Você colocou ${used}.`, 'error');
  }
  refreshAttrDerived();
}

export function rollEduChecks() {
  const band = R.ageBand(swState.age);
  if (!band || swState.base.educacao === null) return;
  swState.adj.eduChecks = Array.from({ length: band.eduChecks }, () => ({ roll: R.rollD100(), d10: R.rollD10() }));
  refreshAttrDerived();
  logCriacao('Melhoria de EDU', `EDU ${swState.base.educacao}: ${swState.adj.eduChecks.map((c) => `d100 ${c.roll}, d10 ${c.d10}`).join(' · ')}`);
}

function renderLuckPanel() {
  const el = $('sw-luck-panel');
  const band = currentBand();
  const twice = !!band?.luckTwice;
  const rolls = swState.sorteRolls;
  el.innerHTML = `<div class="sw-panel-box">
    <div class="sw-box-title">Sorte</div>
    <div class="sw-luck-row">
      <button class="btn-small primary-small" onclick="rollLuck()">${diceIcon()}${swState.sorte === null ? 'Rolar Sorte' : 'Rolar de novo'} (3d6×5${twice ? ', duas vezes' : ''})</button>
      <label class="sw-luck-field">Sorte <input type="number" min="0" max="99" inputmode="numeric" id="sw-luck-input" value="${swState.sorte ?? ''}" onchange="setLuckManual(this.value)" /></label>
    </div>
    ${rolls.length > 1 ? `<p class="sw-hint">Rolagens: ${rolls.join(' e ')} — vale a maior.</p>` : ''}
    <p class="sw-hint">A Sorte não vem do Poder: tem rolagem própria.${twice ? ' Aos 15–19 anos, role duas vezes e fique com a melhor.' : ''}</p>
  </div>`;
}

export function rollLuck() {
  const band = currentBand();
  const rolls = band?.luckTwice ? [R.roll3d6x5(), R.roll3d6x5()] : [R.roll3d6x5()];
  swState.sorteRolls = rolls;
  swState.sorte = Math.max(...rolls);
  renderLuckPanel();
  renderDerivedPreview();
  logCriacao('Sorte (3d6×5)', rolls.length > 1 ? `${rolls.join(' e ')}, vale a maior` : null, swState.sorte);
}

export function setLuckManual(value) {
  const n = value === '' ? null : Math.max(0, Math.min(99, parseInt(value, 10) || 0));
  swState.sorte = n;
  swState.sorteRolls = [];
  renderDerivedPreview();
}

function renderDerivedPreview() {
  const d = R.derivedStats(numAttrs(), swState.age, swState.ageAuto);
  const item = (num, lab) => `<div class="sw-derived-item"><div class="num">${num}</div><div class="lab">${lab}</div></div>`;
  $('sw-derived-preview').innerHTML =
    item(d.pv, 'Vida (PV)') + item(d.pm, 'Magia (PM)') + item(d.sanidade, 'Sanidade') +
    item(swState.sorte ?? '—', 'Sorte') + item(d.movimento, 'Movimento') + item(d.bonusDano, 'Bônus de dano') +
    item(d.corpo, 'Corpo') + item(d.esquiva, 'Esquivar') + item(d.linguaNativa, 'Língua (Nativa)');
}

// ============================================================
// ETAPA 2 — OCUPAÇÃO
// ============================================================
function eraChip(o) {
  if (o.era.length === 1) return `<span class="sw-chip">${o.era[0] === '1920s' ? 'Só 1920' : 'Só era moderna'}</span>`;
  return '';
}

export function renderOccupationsList() {
  const search = ($('occ-search').value || '');
  const list = $('occupations-list');
  const filtered = R.searchOccupations(search, swState.era);
  const available = R.allOccupations().filter((o) => R.occupationAvailable(o, swState.era));
  const total = available.length;
  const houseTotal = available.filter((o) => o.house).length;
  const A = numAttrs();

  const cards = filtered.map((o) => {
    const opts = R.occupationPointOptions(o, A);
    const best = opts.length ? Math.max(...opts.map((x) => x.value)) : 0;
    const confirmed = swState.occupationId === o.id;
    const open = swPreviewOccId === o.id;
    const chips = `${o.group && o.group !== o.name ? `<span class="sw-chip">${esc(o.group)}</span>` : ''}${o.lovecraft ? '<span class="sw-chip">Lovecraft</span>' : ''}${eraChip(o)}${confirmed ? '<span class="sw-chip sw-chip-on">Ocupação atual</span>' : ''}`;
    const blurb = occupationBlurb(o.id);
    const detail = open ? `
      <div class="occupation-card-detail" id="occ-detail-${o.id}">
        ${blurb ? `<p class="occupation-card-blurb">${esc(blurb)}</p>` : ''}
        <dl class="occupation-facts">
          <dt>Perícias</dt><dd>${esc(o.text)}</dd>
          <dt>Nível de Crédito</dt><dd>${o.credit[0]} a ${o.credit[1]}</dd>
          <dt>Pontos de ocupação</dt><dd>${opts.map((x) => `${esc(x.label)} = ${x.value}`).join('  ou  ') || '—'}${opts.length > 1 ? ` (você escolhe depois; o maior valor com seus atributos é ${best})` : ''}</dd>
        </dl>
        <div class="occupation-card-actions">
          <button type="button" class="btn-small primary-small" onclick="confirmOccupation(${jsArg(o.id)})">${confirmed ? 'Continuar com esta ocupação' : 'Confirmar ocupação'}</button>
          <button type="button" class="btn-small" onclick="previewOccupation(${jsArg(o.id)})">Escolher outra</button>
        </div>
      </div>` : '';
    return `
      <div class="occupation-card ${confirmed ? 'selected' : ''} ${open ? 'open' : ''}">
        <button type="button" class="occupation-card-head" id="occ-head-${o.id}" aria-expanded="${open}" ${open ? `aria-controls="occ-detail-${o.id}"` : ''} onclick="previewOccupation(${jsArg(o.id)})">
          <span class="occupation-card-name">${esc(o.name)} ${chips}</span>
          <span class="occupation-card-meta">Nível de Crédito: ${o.credit[0]} a ${o.credit[1]}${open ? '' : ' • Toque para ver a descrição'}</span>
          <span class="occupation-card-chevron" aria-hidden="true">${open ? '▴' : '▾'}</span>
        </button>${detail}
      </div>`;
  }).join('');

  const cur = currentOcc();
  const currentBanner = cur ? `<div class="occupation-current" role="status">Ocupação atual: <strong>${esc(cur.name)}</strong>
      <button type="button" class="btn-small" onclick="goToStep(3)">Continuar para as perícias</button></div>` : '';
  list.innerHTML = currentBanner + `<p class="sw-hint" role="status">${filtered.length === total ? `${total} ocupações${houseTotal ? ` (${total - houseTotal} do Guia do Investigador e ${houseTotal} extras da casa)` : ' do Guia do Investigador'}.` : `${filtered.length} de ${total} ocupações.`}</p>` +
    (cards || `<p class="sv-empty">${search ? 'Nenhuma ocupação com esse nome. Tente outra palavra ou apague a busca.' : 'Não há ocupações para esta ambientação.'}</p>`);
}

// Tocar numa ocupação abre a descrição dela (e fecha a que estava aberta). Só "Confirmar ocupação" muda a escolha.
export function previewOccupation(occId) {
  swPreviewOccId = swPreviewOccId === occId ? null : occId;
  renderOccupationsList();
  const head = document.getElementById('occ-head-' + occId);
  if (!head) return;
  head.focus({ preventScroll: true });
  const list = $('occupations-list');
  const card = head.closest('.occupation-card');
  if (swPreviewOccId === occId && list && card) {
    // Leva o cartão aberto para o topo da lista, para a descrição e o botão Confirmar ficarem à vista
    list.scrollTop += card.getBoundingClientRect().top - list.getBoundingClientRect().top - 6;
    const actions = card.querySelector('.occupation-card-actions');
    if (actions) actions.scrollIntoView({ block: 'nearest' });
  } else {
    head.scrollIntoView({ block: 'nearest' });
  }
}

function resetOccupation(id) {
  const s = swState;
  s.occupationId = id;
  s.slotChoice = {};
  s.slotPoints = {};
  s.legacyDropped = { occ: 0, pers: 0 }; // o aviso da ficha antiga vale só para a ocupação original
  const occ = currentOcc();
  s.creditPoints = occ ? occ.credit[0] : 0;
  const opts = R.occupationPointOptions(occ, numAttrs());
  s.occFormula = Math.max(0, opts.findIndex((o) => o.suggested));
}

export async function confirmOccupation(occId) {
  const occ = R.findOccupation(occId);
  if (!occ) return;
  const cur = currentOcc();
  if (cur && cur.id !== occId) {
    // Trocar de ocupação refaz a distribuição dos pontos de ocupação: avisa se já havia pontos colocados
    const placed = sum(Object.values(swState.slotPoints));
    if (placed > 0) {
      const ok = await confirmDialog({
        title: 'Trocar de ocupação?',
        text: `Os ${placed} pontos que você colocou nas perícias de ${cur.name} voltam para você distribuir de novo, e o Nível de Crédito volta ao mínimo de ${occ.name}. Os pontos pessoais não mudam.`,
        confirmLabel: 'Trocar de ocupação',
        cancelLabel: `Manter ${cur.name}`,
      });
      if (!ok) return;
    }
  }
  if (swState.occupationId !== occId) resetOccupation(occId);
  swPreviewOccId = null;
  renderOccupationsList();
  goToStep(3);
}

// ============================================================
// ETAPA 3 — PERÍCIAS
// ============================================================
export function renderSkillsStep() {
  refreshSkills();
}

function refreshSkills() {
  renderPointsBar();
  renderOccHead();
  renderCreditCard();
  renderOccupationSlots();
  renderAllSkills();
  renderCustomSkills();
}

function pctBlock(total) { return `<span class="sw-skill-fractions">½ ${R.half(total)} · ⅕ ${R.fifth(total)}</span>`; }

// Os pontos saem dos atributos (EDU, INT...): sem eles completos não existe total, e mostrar "restam -30 de 0" só confunde
function attrsReady() { const A = finalAttrs(); return R.ATTRS.every((k) => Number(A[k]) > 0); }

function renderPointsBar() {
  if (!attrsReady()) {
    $('sw-points-bar').innerHTML = '<div class="sw-points-pill">Pontos: defina os atributos para calcular</div>';
    $('sw-points-note').innerHTML = '<p class="sw-points-note" role="note">Os atributos ainda não estão completos, então não dá para calcular os pontos de ocupação e os pessoais. <button type="button" class="btn-small" onclick="goToStep(1)">Voltar aos atributos</button></p>';
    return;
  }
  const P = pools();
  const pill = (label, left, total) => `<div class="sw-points-pill ${left === 0 ? 'depleted' : ''} ${left < 0 ? 'over' : ''}">${label}: restam <strong>${left}</strong> de ${total}</div>`;
  // Sem ocupação escolhida ainda não existe um total de pontos de ocupação: não mostra números sem sentido
  const occPill = currentOcc() ? pill('Ocupação', P.occLeft, P.occTotal) : '<div class="sw-points-pill">Ocupação: escolha uma ocupação para ver os pontos</div>';
  $('sw-points-bar').innerHTML = occPill + pill('Pessoais', P.persLeft, P.persTotal);

  const notes = [];
  const d = swState.legacyDropped || { occ: 0, pers: 0 };
  if (swState.legacy && currentOcc() && (d.occ || d.pers)) {
    const parts = [];
    if (d.occ) parts.push(`${d.occ} ponto${d.occ === 1 ? '' : 's'} de ocupação`);
    if (d.pers) parts.push(d.pers === 1 ? '1 ponto pessoal' : `${d.pers} pontos pessoais`);
    notes.push(`<p class="sw-points-note" role="note">Esta ficha foi feita antes das regras novas. ${parts.join(' e ')} não couberam nas perícias e nos totais atuais, então ${d.occ + d.pers === 1 ? 'foi devolvido' : 'foram devolvidos'}. Distribua de novo logo abaixo.</p>`);
  }
  if (P.persLeft < 0) notes.push(`<p class="sw-points-note over" role="alert">Você usou ${P.persLeft === -1 ? '1 ponto pessoal' : `${-P.persLeft} pontos pessoais`} a mais do que tem (${P.persTotal}). Tire pontos de alguma perícia na lista de pontos pessoais.</p>`);
  // Se o total não chega nem ao Crédito mínimo da ocupação, o cartão de Crédito já explica; aqui seria repetir (e errado: ninguém gastou nada)
  if (currentOcc() && P.occLeft < 0 && P.occTotal >= creditRange()[0]) notes.push(`<p class="sw-points-note over" role="alert">Você usou ${-P.occLeft} ponto${P.occLeft === -1 ? '' : 's'} de ocupação a mais do que tem (${P.occTotal}). Tire pontos de alguma perícia da ocupação ou do Crédito.</p>`);
  $('sw-points-note').innerHTML = notes.join('');
}

function renderOccHead() {
  const occ = currentOcc();
  const el = $('sw-occ-head');
  if (!occ) {
    el.innerHTML = '<p class="sv-empty">Você ainda não escolheu uma ocupação. <button class="btn-small" onclick="goToStep(2)">Escolher ocupação</button></p>';
    return;
  }
  const P = pools();
  el.innerHTML = `<div class="sw-occ-head">
    <div class="sw-occ-title"><strong>${esc(occ.name)}</strong> <button class="btn-small" onclick="goToStep(2)">Trocar ocupação</button></div>
    ${P.opts.length > 1 ? `<div class="sw-hint">Esta ocupação deixa escolher os atributos dos pontos de ocupação (o maior valor já vem marcado):</div>
      <div class="sw-formula-choice" role="group" aria-label="Atributos usados nos pontos de ocupação">
        ${P.opts.map((o) => `<button type="button" class="sw-chip-btn ${o.index === P.opt.index ? 'selected' : ''}" aria-pressed="${o.index === P.opt.index}" onclick="setOccFormula(${o.index})">${o.label} = ${o.value}</button>`).join('')}
      </div>` : `<div class="sw-hint">Pontos de ocupação: ${P.opt ? P.opt.label + ' = ' + P.opt.value : '—'}</div>`}
  </div>`;
}

export function setOccFormula(i) { swState.occFormula = i; refreshSkills(); }

// ----- Nível de Crédito -----
function renderCreditCard() {
  const occ = currentOcc();
  const el = $('sw-credit-card');
  if (!occ) { el.innerHTML = '<p class="sv-empty">Escolha uma ocupação para definir o Nível de Crédito.</p>'; return; }
  const [min, max] = creditRange();
  const nc = swState.creditPoints || 0;
  const w = R.wealthFor(nc, swState.era);
  const P = pools();
  const msg = nc < min ? `<span class="sw-bad">Abaixo da faixa da ocupação (mínimo ${min}).</span>`
    : nc > max ? `<span class="sw-bad">Acima da faixa da ocupação (máximo ${max}).</span>`
    : P.occTotal < min ? `<span class="sw-bad">Seus pontos de ocupação (${P.occTotal}) não chegam nem ao mínimo de Crédito (${min}).</span>` : '';
  el.innerHTML = `<div class="sw-credit">
    <div class="sw-credit-top">
      <div class="sw-credit-ctrl">
        <button class="sw-skill-btn" aria-label="Diminuir o Nível de Crédito em 1" onclick="adjustCredit(-1)">−</button>
        <input type="number" id="sw-credit-input" class="sw-skill-input sw-credit-input" min="${min}" max="${max}" inputmode="numeric" value="${nc}" aria-label="Nível de Crédito, de ${min} a ${max}" onchange="setCredit(this.value)" />
        <button class="sw-skill-btn" aria-label="Aumentar o Nível de Crédito em 1" onclick="adjustCredit(1)">+</button>
      </div>
      <div class="sw-credit-range">A ocupação permite <strong>${min} a ${max}</strong>
        <button class="btn-small" onclick="setCredit(${min})">Mínimo</button><button class="btn-small" onclick="setCredit(${max})">Máximo</button></div>
    </div>
    <div class="sw-credit-result">
      <span class="sw-standard">${w.standard.label}</span>
      <span>Dinheiro em mãos: <strong>${w.cashText}</strong></span>
      <span>Patrimônio: <strong>${w.assetsText}</strong></span>
      <span>Gasto livre por dia: <strong>${w.spendText}</strong></span>
    </div>
    ${msg ? `<div class="sw-credit-msg" role="status">${msg}</div>` : ''}
    <div class="sw-standards" aria-label="Padrões de vida">
      ${R.LIVING_STANDARDS.map((s) => `<span class="sw-standard-chip ${s.id === w.standard.id ? 'on' : ''}">${s.label} <small>${s.range}</small></span>`).join('')}
    </div>
    <p class="sw-hint">O Nível de Crédito é uma perícia que começa em 0. Cada ponto de ocupação gasto aqui vale 1 de Crédito, sempre dentro da faixa da ocupação. Ele define o padrão de vida e o dinheiro do investigador (${swState.era === 'moderna' ? 'valores da era moderna' : 'valores da década de 1920'}).</p>
  </div>`;
}

export function adjustCredit(delta) { setCredit((swState.creditPoints || 0) + delta); }

export function setCredit(value) {
  if (!currentOcc()) return;
  const [min, max] = creditRange();
  let n = Math.floor(Number(value));
  if (!Number.isFinite(n)) n = swState.creditPoints || 0;
  const wanted = n;
  n = Math.max(min, Math.min(max, n));
  if (wanted < min || wanted > max) showToast(`Esta ocupação permite Crédito de ${min} a ${max}. O valor foi ajustado para ${n}.`, 'info');
  const P = pools();
  const room = (swState.creditPoints || 0) + Math.max(0, P.occLeft);
  if (n > room) {
    n = Math.max(min <= room ? min : 0, room);
    n = Math.min(n, max);
    showToast('Os pontos de ocupação não chegam para esse Crédito. Tire pontos de outra perícia da ocupação.', 'error');
  }
  swState.creditPoints = n;
  refreshSkills();
}

// ----- Perícias da ocupação -----
function skillOptionsHtml(info, i, currentPick) {
  const taken = new Set(occSlots().map((_, j) => (j === i ? null : slotKeyOf(j))).filter(Boolean));
  const opts = info.keys.map((k) => ({ value: k, label: skillName(k) }));
  const freeFams = info.kind === 'spec' ? (info.free ? [info.family] : []) : (info.kind === 'any' ? FAMILIES.filter((f) => f.free).map((f) => f.id) : (info.freeFamilies || []));
  freeFams.forEach((f) => opts.push({ value: f + '::*', label: `${getFamily(f).name} — outra (digitar o nome)…` }));
  return `<option value="">Escolha a perícia…</option>` + opts.map((o) =>
    `<option value="${esc(o.value)}" ${o.value === currentPick ? 'selected' : ''} ${taken.has(o.value) ? 'disabled' : ''}>${esc(o.label)}</option>`).join('');
}

function renderOccupationSlots() {
  const occ = currentOcc();
  const el = $('sw-occupation-skills');
  if (!occ) { el.innerHTML = ''; return; }
  const dls = FAMILIES.filter((f) => f.free).map((f) => `<datalist id="sw-dl-${f.id}">${f.specs.map(([n]) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`).join('');
  el.innerHTML = dls + occ.skills.map((slot, i) => {
    const info = R.slotInfo(slot, swState.era);
    const key = slotKeyOf(i);
    const choice = swState.slotChoice[i] || {};
    let nameHtml;
    if (info.kind === 'fixed') {
      const def = skillDef(key);
      nameHtml = `<span class="sw-skill-name">${esc(def ? def.name : key)} <span class="sw-skill-base">(base ${baseOf(key)})</span>${skillInfoButton(key, def ? def.name : key)}</span>`;
    } else {
      const hint = info.kind === 'any' ? 'Perícia à sua escolha' : info.kind === 'spec' ? `${getFamily(info.family).name}: escolha a especialização` : info.keys.length === 4 && info.keys.includes('charme') ? 'Uma perícia interpessoal' : 'Escolha entre as opções';
      const needsText = choice.pick && choice.pick.endsWith('::*');
      nameHtml = `<span class="sw-skill-name sw-slot-pick">
        <select class="form-input sw-slot-select" aria-label="${esc(hint)}" onchange="setSlotChoice(${i}, this.value)">${skillOptionsHtml(info, i, choice.pick)}</select>
        ${needsText ? `<input type="text" class="form-input sw-slot-spec" list="sw-dl-${choice.pick.slice(0, -3)}" placeholder="Ex.: Francês" aria-label="Nome da especialização" value="${esc(choice.spec || '')}" onchange="setSlotSpec(${i}, this.value)" />` : ''}
        ${key ? `<span class="sw-skill-base">(base ${baseOf(key)})</span>${skillInfoButton(key, skillName(key))}` : `<span class="sw-skill-base">${esc(hint)}</span>`}</span>`;
    }
    const total = key ? totalOf(key) : 0;
    const warn = key && total > SKILL_SOFT_CAP ? 'warn' : '';
    const nm = key ? skillName(key) : 'perícia';
    return `<div class="sw-skill-row ${warn} ${key ? '' : 'pending'}">
      ${nameHtml}
      <div class="sw-skill-controls">
        <button class="sw-skill-btn" ${key ? '' : 'disabled'} aria-label="Tirar 5 pontos de ${esc(nm)}" onclick="adjustSlotPoints(${i}, -5)">−</button>
        <input type="number" class="sw-skill-input" min="${key ? baseOf(key) : 0}" max="99" inputmode="numeric" ${key ? '' : 'disabled'} value="${key ? total : ''}" aria-label="Valor de ${esc(nm)}" onchange="setSlotTotal(${i}, this.value)" />
        <button class="sw-skill-btn" ${key ? '' : 'disabled'} aria-label="Pôr 5 pontos em ${esc(nm)}" onclick="adjustSlotPoints(${i}, 5)">+</button>
        ${key ? pctBlock(total) : ''}
      </div>${key ? skillInfoPanel(key) : ''}</div>`;
  }).join('');
}

export function setSlotChoice(i, value) {
  if (!value) { delete swState.slotChoice[i]; }
  else { swState.slotChoice[i] = { pick: value, spec: '' }; }
  swState.slotPoints[i] = 0; // trocar a perícia devolve os pontos
  refreshSkills();
}

export function setSlotSpec(i, value) {
  const c = swState.slotChoice[i];
  if (!c) return;
  const spec = String(value || '').trim();
  // Se o texto digitado é uma especialização que já existe em outro espaço, avisa em vez de duplicar
  const key = c.pick.endsWith('::*') && spec ? skillKey(c.pick.slice(0, -3), spec) : null;
  if (key && occSlots().some((_, j) => j !== i && slotKeyOf(j) === skillDef(key)?.key)) {
    showToast('Essa perícia já está em outro espaço da ocupação.', 'error');
    refreshSkills();
    return;
  }
  c.spec = spec;
  swState.slotPoints[i] = 0;
  refreshSkills();
}

function applySlotPoints(i, wanted) {
  const key = slotKeyOf(i);
  if (!key) { showToast('Escolha a perícia desse espaço antes de colocar pontos.', 'info'); return; }
  const cur = swState.slotPoints[i] || 0;
  const P = pools();
  const byPool = cur + Math.max(0, P.occLeft);
  const byCap = 99 - baseOf(key) - (occPointsOnKey(key) - cur) - persPointsOnKey(key);
  const v = Math.max(0, Math.min(wanted, byPool, Math.max(0, byCap)));
  if (wanted > cur && v < wanted) {
    showToast(v === byPool && byPool < byCap
      ? 'Os pontos de ocupação acabaram. Tire pontos de outra perícia para colocar aqui.'
      : 'Nenhuma perícia passa de 99%.', 'error');
  }
  swState.slotPoints[i] = v;
  refreshSkills();
}

export function adjustSlotPoints(i, delta) { applySlotPoints(i, (swState.slotPoints[i] || 0) + delta); }

export function setSlotTotal(i, total) {
  const key = slotKeyOf(i);
  if (!key) return;
  const n = parseInt(total, 10);
  if (!Number.isFinite(n)) { refreshSkills(); return; }
  applySlotPoints(i, n - baseOf(key) - (occPointsOnKey(key) - (swState.slotPoints[i] || 0)) - persPointsOnKey(key));
}

// ----- Pontos pessoais (qualquer perícia) -----
function personalList() {
  const era = swState.era;
  const known = new Map(allChoosableSkills(era).map((d) => [d.key, d]));
  [...swState.persExtra, ...Object.keys(swState.persPoints)].forEach((k) => {
    const d = skillDef(k);
    if (d && !d.needsSpec && !known.has(d.key)) known.set(d.key, d);
  });
  return [...known.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function renderAllSkills() {
  const search = ($('skill-search').value || '').toLowerCase();
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const list = personalList().filter((d) => norm(d.name).includes(norm(search)));
  $('sw-all-skills').innerHTML = list.map((d) => {
    const key = d.key;
    const total = totalOf(key);
    const pers = persPointsOnKey(key);
    const occ = occPointsOnKey(key);
    return `<div class="sw-skill-row ${total > SKILL_SOFT_CAP ? 'warn' : ''} ${pers || occ ? 'has-points' : ''}">
      <span class="sw-skill-name">${esc(d.name)} <span class="sw-skill-base">(base ${baseOf(key)}${occ ? ` + ${occ} ocup.` : ''})</span>${skillInfoButton(key, d.name)}</span>
      <div class="sw-skill-controls">
        <button class="sw-skill-btn" aria-label="Tirar 5 pontos de ${esc(d.name)}" onclick="adjustPersPoints(${jsArg(key)}, -5)">−</button>
        <input type="number" class="sw-skill-input" min="${baseOf(key)}" max="99" inputmode="numeric" value="${total}" aria-label="Valor de ${esc(d.name)}" onchange="setPersTotal(${jsArg(key)}, this.value)" />
        <button class="sw-skill-btn" aria-label="Pôr 5 pontos em ${esc(d.name)}" onclick="adjustPersPoints(${jsArg(key)}, 5)">+</button>
        ${pctBlock(total)}
      </div>${skillInfoPanel(key)}</div>`;
  }).join('') || '<p class="sv-empty">Nenhuma perícia com esse nome. Tente outra palavra, ou crie uma especialização logo abaixo.</p>';

  const freeFams = FAMILIES.filter((f) => f.free);
  $('sw-add-spec').innerHTML = `<div class="sw-add-spec-row">
    <label class="visually-hidden" for="sw-spec-family">Tipo de perícia</label>
    <select id="sw-spec-family" class="form-input">${freeFams.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select>
    <label class="visually-hidden" for="sw-spec-name">Nome da especialização</label>
    <input id="sw-spec-name" type="text" class="form-input" placeholder="Nome, ex.: Francês, Pintura, Deserto" autocomplete="off" />
    <button class="btn-small" onclick="addPersSpec()">+ Criar especialização</button></div>`;
}

export function adjustPersPoints(key, delta) { applyPersPoints(key, (swState.persPoints[key] || 0) + delta); }

export function setPersTotal(key, total) {
  const n = parseInt(total, 10);
  if (!Number.isFinite(n)) { refreshSkills(); return; }
  applyPersPoints(key, n - baseOf(key) - occPointsOnKey(key));
}

function applyPersPoints(key, wanted) {
  const cur = swState.persPoints[key] || 0;
  const P = pools();
  const byPool = cur + Math.max(0, P.persLeft);
  const byCap = 99 - baseOf(key) - occPointsOnKey(key);
  const v = Math.max(0, Math.min(wanted, byPool, Math.max(0, byCap)));
  if (wanted > cur && v < wanted) {
    showToast(byPool < byCap ? 'Os pontos pessoais acabaram. Tire pontos de outra perícia para colocar aqui.' : 'Nenhuma perícia passa de 99%.', 'error');
  }
  if (v) swState.persPoints[key] = v; else delete swState.persPoints[key];
  refreshSkills();
}

export function addPersSpec() {
  const fam = $('sw-spec-family').value;
  const name = ($('sw-spec-name').value || '').trim();
  if (!name) { showToast('Digite o nome da especialização, por exemplo “Francês”.', 'info'); $('sw-spec-name').focus(); return; }
  const def = skillDef(skillKey(fam, name));
  if (!def) return;
  if (!swState.persExtra.includes(def.key)) swState.persExtra.push(def.key);
  $('skill-search').value = def.name;
  showToast(`${def.name} criada. Coloque os pontos na lista.`, 'success');
  refreshSkills();
}

// Perícias que não estão na lista (o que o livro deixa o Guardião criar). Gastam pontos pessoais; valor = pontos.
export function addCustomSkillRow() {
  swState.customSkills.push({ id: 'custom_' + Date.now() + '_' + Math.random().toString(36).slice(2), name: '', value: 0 });
  renderCustomSkills();
}

export function removeCustomSkillRow(id) {
  swState.customSkills = swState.customSkills.filter((c) => c.id !== id);
  refreshSkills();
}

export function updateCustomSkillName(id, name) {
  const row = swState.customSkills.find((c) => c.id === id);
  if (row) row.name = name;
}

export function updateCustomSkillValue(id, value) {
  const row = swState.customSkills.find((c) => c.id === id);
  if (!row) return;
  const P = pools();
  const other = P.persUsed - (parseInt(row.value, 10) || 0);
  const newVal = Math.max(0, parseInt(value, 10) || 0);
  if (other + newVal > P.persTotal) {
    showToast('Os pontos pessoais não chegam para esse valor. Tire pontos de outra perícia ou escolha um valor menor.', 'error');
    renderCustomSkills();
    return;
  }
  row.value = newVal;
  renderPointsBar();
}

export function renderCustomSkills() {
  $('sw-custom-skills').innerHTML = swState.customSkills.map((c) => `
    <div class="sw-custom-skill-row">
      <input type="text" aria-label="Nome da perícia personalizada" placeholder="Ex.: Conhecimento (Sonhos)" value="${esc(c.name || '')}" oninput="updateCustomSkillName(${jsArg(c.id)}, this.value)" />
      <input type="number" min="0" max="99" inputmode="numeric" aria-label="Pontos da perícia personalizada" value="${esc(c.value || 0)}" onchange="updateCustomSkillValue(${jsArg(c.id)}, this.value)" />
      <button class="sw-custom-skill-remove" aria-label="Remover esta perícia personalizada" title="Remover" onclick="removeCustomSkillRow(${jsArg(c.id)})">✕</button>
    </div>`).join('') || '<p class="sv-empty">Nenhuma perícia fora da lista. Use o botão abaixo só se o Guardião aprovou uma perícia nova.</p>';
}

// ============================================================
// ETAPA 4 — COMBATE
// ============================================================
function weaponSkillKey(w) {
  const sk = w.skill || {};
  if (sk.skill) return skillKey(sk.skill, sk.spec || '');
  const map = { 'Artilharia': 'armas_de_fogo::Artilharia', 'Demolições': 'demolicoes', 'Consertos Elétricos': 'consertos_eletricos' };
  return map[sk.unknown] || null;
}

function halfBonus(bd) {
  return { '+1d4': '+1d2', '+1d6': '+1d3', '+2d6': '+1d6', '+3d6': '+1d6+1d3', '+4d6': '+2d6', '+5d6': '+2d6+1d3' }[bd] || '';
}

function damageText(dmg) {
  const bd = R.damageBonus(numAttrs().forca, numAttrs().tamanho).bd;
  return String(dmg).replace(/\+?\s*½\s*BD/g, () => halfBonus(bd)).replace(/\+\s*BD/g, () => (bd === '0' ? '' : bd));
}

function weaponAvailable(w) {
  const e = swState.era;
  if (w.eras.includes(e)) return true;
  return w.eras.includes('raro') && !w.eras.includes('1920s') && !w.eras.includes('moderna');
}

function syncWeaponSkills() {
  swState.weapons.forEach((w) => {
    if (w.skillKey && w.auto !== false) {
      w.regular = totalOf(w.skillKey);
      w.dificil = R.half(w.regular);
      w.extremo = R.fifth(w.regular);
    }
  });
}

// ---------- Armas coerentes com a ficha e o Nível de Crédito ----------
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Uma arma do catálogo já com preço da época, faixa de dinheiro e se a perícia dela foi treinada (pontos gastos nela)
function weaponEntry(w, wealth) {
  const price = weaponPrice(w, swState.era);
  const tier = weaponTier(price, wealth);
  const key = weaponSkillKey(w);
  return {
    w, key, price, tier,
    trained: !!key && totalOf(key) > baseOf(key),
    restricted: isRestricted(w),
    reach: isInReach(w, price, tier),
  };
}

// A ocupação lista Armas de Fogo? Então uma arma de serviço pode vir do ofício (decisão do Guardião)
function occupationUsesFirearms() {
  return occSlots().some((s) => s === 'armas_de_fogo' || (s && typeof s === 'object' && s.skill === 'armas_de_fogo'));
}

export function setWeaponFilter(mode) {
  weaponView.mode = mode === 'all' ? 'all' : 'reach';
  renderWeaponCatalog();
}

function weaponItemHtml(e) {
  const { w, key, price, tier } = e;
  const t = TIERS[tier];
  const priceTxt = price.kind === 'price' ? price.text : '';
  const skillTxt = key ? `${skillName(key)} ${totalOf(key)}%` : (w.skill.unknown || '—');
  const tags = [
    `<span class="sw-tag sw-tag-${t.tone}">${esc(priceTxt ? `${priceTxt} · ${t.short}` : t.short)}</span>`,
    price.rare && price.kind === 'price' ? '<span class="sw-tag sw-tag-warn">Rara</span>' : '',
    e.restricted ? '<span class="sw-tag sw-tag-warn">Uso restrito</span>' : '',
    e.trained ? '<span class="sw-tag sw-tag-skill">Perícia treinada</span>' : '',
  ].join('');
  const spoken = [`Adicionar ${w.name}`, priceTxt && `custa ${priceTxt}`, t.label, price.rare && price.kind === 'price' && 'rara', e.restricted && 'uso restrito, o Guardião decide', e.trained && 'perícia treinada'].filter(Boolean).join('. ');
  return `<button type="button" class="sw-wc-item has-art" onclick="addCatalogWeapon(${jsArg(w.id)})" aria-label="${esc(spoken)}">
      ${weaponArtSvg(w.id, 'weapon-art-sm')}
      <span class="sw-wc-body">
        <span class="sw-wc-name">${esc(w.name)}</span>
        <span class="sw-wc-meta">${esc(damageText(w.damage))} • ${esc(skillTxt)}</span>
        <span class="sw-wc-tags">${tags}</span>
      </span></button>`;
}

// Do mais indicado para o menos: perícia treinada, cabe no bolso, depois o mais barato
function byFit(a, b) {
  const val = (e) => (e.price.kind === 'price' ? e.price.value : Infinity);
  return (b.trained - a.trained) || (b.reach - a.reach) || (val(a) - val(b));
}

export function renderWeaponCatalog() {
  const box = $('sw-weapon-catalog');
  if (!box) return;
  const q = plain(($('weapon-search') || {}).value || '');
  const onlyTrained = !!($('sw-wf-trained') || {}).checked;
  const reachMode = weaponView.mode === 'reach';
  const wealth = R.wealthFor(swState.creditPoints, swState.era);

  const all = WEAPONS.filter(weaponAvailable).map((w) => weaponEntry(w, wealth));
  const shown = all.filter((e) => (!q || plain(e.w.name + ' ' + e.w.group).includes(q))
    && (!reachMode || e.reach) && (!onlyTrained || e.trained));

  // Sugestões: perícia treinada + cabe no dinheiro + com preço de verdade; as mais caras que dá para pagar vêm primeiro
  const picks = q ? [] : all.filter((e) => e.reach && e.trained && e.price.kind === 'price')
    .sort((a, b) => (totalOf(b.key) - totalOf(a.key)) || (b.price.value - a.price.value)).slice(0, 5);

  let html = '';
  if (picks.length) html += '<div class="sw-wc-group sw-wc-group-picks">Sugeridas para esta ficha</div>' + picks.map(weaponItemHtml).join('');
  const groups = [...new Set(shown.map((e) => e.w.group))];
  html += groups.map((g) => `<div class="sw-wc-group">${esc(g)}</div>` + shown.filter((e) => e.w.group === g).sort(byFit).map(weaponItemHtml).join('')).join('');

  if (!html) {
    html = q ? '<p class="sv-empty">Nenhuma arma com esse nome nesta ambientação e neste filtro.</p>'
      : reachMode ? '<p class="sv-empty">Nenhuma arma da lista cabe no seu dinheiro com este Nível de Crédito. Use o filtro "Todas da época" para ver tudo, ou combine com o Guardião.</p>'
        : '<p class="sv-empty">Nenhuma arma com perícia treinada nesta ambientação.</p>';
  }
  box.innerHTML = html;

  const hasAny = shown.length > 0;
  const count = $('sw-wc-count');
  if (count) {
    const scope = [reachMode ? 'só as que cabem no seu dinheiro' : 'todas', onlyTrained && 'só com perícia treinada', q && 'com esse nome'].filter(Boolean).join(', ');
    count.textContent = `Mostrando ${shown.length} de ${all.length} armas da época (${scope}).`
      + (reachMode && !q && !picks.length && hasAny ? ' Nenhuma delas é de uma perícia em que você gastou pontos.' : '');
  }
  $('sw-wf-reach')?.setAttribute('aria-pressed', String(reachMode));
  $('sw-wf-all')?.setAttribute('aria-pressed', String(!reachMode));
}

// Painel "Seu bolso": os três números do Crédito e a soma das armas escolhidas
function renderWeaponBudget() {
  const el = $('sw-weapon-budget');
  if (!el) return;
  const wealth = R.wealthFor(swState.creditPoints, swState.era);
  const sum = sumPrices(swState.weapons, swState.era, WEAPON_BY_ID, wealth.spend);
  const over = sum.total > wealth.cash;
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  let spent = '';
  if (swState.weapons.length) {
    // Pelo livro: até o nível de gastos não sai do dinheiro; o que passa disso é descontado do Dinheiro
    spent = `<p class="sw-budget-spent${over ? ' over' : ''}">Armas que passam do nível de gastos (saem do dinheiro): <strong>${R.formatMoney(sum.total)}</strong> de <strong>${wealth.cashText}</strong> em dinheiro.`
      + (sum.within ? ` ${n(sum.within, 'arma cabe', 'armas cabem')} no nível de gastos e não ${sum.within === 1 ? 'conta' : 'contam'}.` : '')
      + (over ? (wealth.assets === null
        ? ' Passou do dinheiro e este padrão de vida não tem patrimônio para cobrir a diferença. Combine com o Guardião.'
        : ' Passou do dinheiro: o resto só sai do patrimônio (vender bens, hipoteca, empréstimo), e o Guardião define quanto tempo isso leva.') : '')
      + (sum.skipped ? ` ${n(sum.skipped, 'arma sem preço de compra ficou', 'armas sem preço de compra ficaram')} fora da conta.` : '') + '</p>';
  }
  const armed = occupationUsesFirearms()
    ? `<p class="sw-budget-note">A ocupação (${esc(currentOcc().name)}) usa Armas de Fogo. O livro manda pensar nos itens úteis do ofício e falar com o Guardião em caso de dúvida: uma arma de serviço pode entrar nisso. Para escolher uma assim, use o filtro "Todas da época".</p>`
    : '';
  el.innerHTML = `<p class="sw-budget-head"><strong>Seu bolso</strong>: Nível de Crédito ${swState.creditPoints || 0} (${esc(wealth.standard.label)}), ${esc(ERAS[swState.era] || '')}.</p>
    <dl class="sw-budget-grid">
      <div><dt>Nível de gastos</dt><dd>${wealth.spendText}</dd></div>
      <div><dt>Dinheiro</dt><dd>${wealth.cashText}</dd></div>
      <div><dt>Patrimônio</dt><dd>${esc(wealth.assetsText)}</dd></div>
    </dl>${spent}${armed}`;
}

export function addCatalogWeapon(id) {
  const w = WEAPON_BY_ID.get(id);
  if (!w) return;
  const key = weaponSkillKey(w);
  const price = weaponPrice(w, swState.era);
  const row = {
    id: 'wpn_' + Date.now() + '_' + Math.random().toString(36).slice(2), catId: w.id, name: w.name, skillKey: key, auto: !!key,
    regular: key ? totalOf(key) : 0, dificil: 0, extremo: 0,
    dano: damageText(w.damage) + (w.impale ? ' (empala)' : ''), alcance: w.range, ataques: w.attacks,
    municao: w.ammo === '-' ? '' : w.ammo, defeito: w.malfunction === '-' ? '' : w.malfunction, custo: price.text,
  };
  row.dificil = R.half(row.regular); row.extremo = R.fifth(row.regular);
  swState.weapons.push(row);
  renderWeaponList();
  const e = weaponEntry(w, R.wealthFor(swState.creditPoints, swState.era));
  if (e.reach) showToast(`${w.name} adicionada.`, 'success');
  else showToast(`${w.name} adicionada. ${TIERS[e.tier].label}${e.restricted ? ' (uso restrito)' : ''}: combine com o Guardião.`, 'info');
}

export function addWeaponRow() {
  swState.weapons.push({ id: 'wpn_' + Date.now() + '_' + Math.random().toString(36).slice(2), name: '', skillKey: null, auto: false, regular: 0, dificil: 0, extremo: 0, dano: '', alcance: '', ataques: '1', municao: '', defeito: '' });
  renderWeaponList();
}

export function removeWeaponRow(id) {
  swState.weapons = swState.weapons.filter((w) => w.id !== id);
  renderWeaponList();
}

export function updateWeaponField(id, field, value) {
  const w = swState.weapons.find((x) => x.id === id);
  if (!w) return;
  if (field === 'regular') {
    w.regular = Math.max(0, Math.min(99, parseInt(value, 10) || 0));
    w.dificil = R.half(w.regular);
    w.extremo = R.fifth(w.regular);
    w.auto = false; // digitou à mão: deixa de acompanhar a perícia
    const idx = swState.weapons.indexOf(w);
    const hard = $(`sw-w${idx}-hard`), ext = $(`sw-w${idx}-ext`);
    if (hard) hard.value = w.dificil;
    if (ext) ext.value = w.extremo;
    return;
  }
  w[field] = value;
}

export function renderWeaponsStep() {
  syncWeaponSkills();
  if (!$('sw-weapon-catalog').dataset.ready) {
    $('sw-weapon-catalog').dataset.ready = '1';
  }
  renderWeaponCatalog();
  renderWeaponList();
}

function renderWeaponList() {
  syncWeaponSkills();
  const A = numAttrs();
  const brawl = totalOf('lutar::Briga');
  const dmg = R.damageBonus(A.forca, A.tamanho).bd;
  $('sw-unarmed').innerHTML = `<strong>Desarmado</strong> (sempre disponível): Lutar (Briga) ${brawl}% — Difícil ${R.half(brawl)}% — Extremo ${R.fifth(brawl)}% — dano 1d3${dmg === '0' ? '' : dmg} — Esquivar ${R.half(A.destreza)}%.`;

  $('sw-weapons-list').innerHTML = swState.weapons.map((w, i) => {
    const f = (name) => `sw-w${i}-${name}`;
    const linked = w.skillKey && w.auto !== false;
    const artId = weaponArtId(w);
    const p = rowPrice(w, swState.era, WEAPON_BY_ID);
    const costNote = p && p.kind === 'price' ? ` Custo na época: ${p.text}${p.rare ? ' (arma rara)' : ''}.` : (p && p.kind === 'rare' ? ' Arma rara: o Guardião decide.' : (p && p.kind === 'nd' ? ' Não disponível para compra (N/D): só com o Guardião.' : ''));
    const skillNote = w.skillKey ? `${linked ? 'Usa' : 'Perícia da arma:'} ${skillName(w.skillKey)} (${totalOf(w.skillKey)}%).${linked ? ' O valor acompanha a perícia.' : ' Valor digitado à mão.'}` : '';
    return `
    <div class="sw-weapon-row">
      <div class="sw-weapon-name"><label for="${f('name')}">Arma</label><input id="${f('name')}" type="text" value="${esc(w.name || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'name', this.value)" placeholder="Ex.: Revólver .38" /></div>
      <div><label for="${f('regular')}">Regular (%)</label><input id="${f('regular')}" type="number" min="0" max="99" inputmode="numeric" value="${esc(w.regular || 0)}" onchange="updateWeaponField(${jsArg(w.id)}, 'regular', this.value)" aria-describedby="sw-weapons-calc-hint" /></div>
      <div><label for="${f('hard')}">Difícil (%)</label><input id="${f('hard')}" type="text" class="readonly-calc" value="${esc(w.dificil || 0)}" readonly /></div>
      <div><label for="${f('ext')}">Extremo (%)</label><input id="${f('ext')}" type="text" class="readonly-calc" value="${esc(w.extremo || 0)}" readonly /></div>
      <div><label for="${f('dano')}">Dano</label><input id="${f('dano')}" type="text" value="${esc(w.dano || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'dano', this.value)" /></div>
      <div><label for="${f('alc')}">Alcance</label><input id="${f('alc')}" type="text" value="${esc(w.alcance || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'alcance', this.value)" /></div>
      <div><label for="${f('atq')}">Ataques</label><input id="${f('atq')}" type="text" value="${esc(w.ataques || 1)}" oninput="updateWeaponField(${jsArg(w.id)}, 'ataques', this.value)" /></div>
      <div><label for="${f('mun')}">Munição</label><input id="${f('mun')}" type="text" value="${esc(w.municao || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'municao', this.value)" /></div>
      <div><label for="${f('def')}">Defeito</label><input id="${f('def')}" type="text" value="${esc(w.defeito || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'defeito', this.value)" /></div>
      <div class="sw-weapon-remove-wrap"><button class="sw-custom-skill-remove" aria-label="Remover a arma ${esc(w.name || (i + 1))}" title="Remover arma" onclick="removeWeaponRow(${jsArg(w.id)})">✕</button></div>
      ${artId || skillNote || costNote ? `<div class="sw-weapon-foot">${artId ? weaponArtSvg(artId, 'weapon-art-sm') : ''}${skillNote || costNote ? `<p class="sw-weapon-note">${esc(skillNote + costNote)}</p>` : ''}</div>` : ''}
    </div>`;
  }).join('') || '<p class="sv-empty">Nenhuma arma adicionada ainda. Escolha uma na lista acima ou crie uma do zero.</p>';
  renderWeaponBudget();
}

// ============================================================
// ETAPA 5 — ANTECEDENTES E DINHEIRO
// ============================================================
function moneyValues() {
  const w = R.wealthFor(swState.creditPoints, swState.era);
  return { nivel_gastos: w.spendText, dinheiro: w.cashText, patrimonio: w.assetsText, standard: w.standard.label };
}

export function renderAntecedentesStep() {
  const a = swState.antecedentes || {};
  $('ante-descricao').value = a.descricao_pessoal || '';
  $('ante-caracteristicas').value = a.caracteristicas || '';
  $('ante-ideologias').value = a.ideologias || '';
  $('ante-ferimentos').value = a.ferimentos_cicatrizes || '';
  $('ante-pessoas').value = a.pessoas_significativas || '';
  $('ante-fobias').value = a.fobias_manias || '';
  $('ante-locais').value = a.locais_importantes || '';
  $('ante-tomos').value = a.tomos_artefatos || '';
  $('ante-pertences').value = a.pertences_queridos || '';
  $('ante-encontros').value = a.encontros_estranhos || '';
  $('sw-equipment').value = swState.equipment || '';
  $('sw-backstory').value = swState.backstory || '';

  if (swState.dinheiroAuto) {
    const m = moneyValues();
    swState.dinheiro = { nivel_gastos: m.nivel_gastos, dinheiro: m.dinheiro, patrimonio: m.patrimonio };
  }
  const d = swState.dinheiro || {};
  $('ante-nivel-gastos').value = d.nivel_gastos || '';
  $('ante-dinheiro').value = d.dinheiro || '';
  $('ante-patrimonio').value = d.patrimonio || '';
  $('ante-credito').value = swState.creditPoints || 0;
  const std = R.livingStandard(swState.creditPoints).label;
  $('sw-money-note').innerHTML = swState.dinheiroAuto
    ? `Calculado pelo Nível de Crédito ${swState.creditPoints} (<strong>${std}</strong>), pela Tabela II do livro. Você pode editar os campos.`
    : `Valores editados por você. <button class="btn-small" onclick="recalcMoney()">Recalcular pelo Nível de Crédito</button>`;
}

export function recalcMoney() { swState.dinheiroAuto = true; renderAntecedentesStep(); }
export function markMoneyEdited() { swState.dinheiroAuto = false; const n = $('sw-money-note'); if (n) n.innerHTML = 'Valores editados por você. <button class="btn-small" onclick="recalcMoney()">Recalcular pelo Nível de Crédito</button>'; }

// ============================================================
// SALVAR
// ============================================================
function collectProblems() {
  const problems = [];
  let back = 0;
  const flag = (text, step) => { problems.push(text); if (!back) back = step; };
  const s = swState;

  const missing = R.ATTRS.filter((k) => s.base[k] === null || s.base[k] === undefined);
  if (missing.length) flag('Atributos em branco: ' + missing.map((k) => R.ATTR_NAME[k]).join(', ') + '. Eles serão salvos como 0.', 1);
  const band = currentBand();
  if (s.ageAuto && (s.age === null || s.age < R.AGE_MIN || s.age > R.AGE_MAX)) flag('A idade não foi informada, então os ajustes de idade não foram aplicados.', 1);
  if (band?.deduct) {
    const used = sum(band.deduct.from.map((k) => s.adj.deduct[k] || 0));
    if (used !== band.deduct.pool) flag(`Pelo livro, a idade pede tirar ${band.deduct.pool} pontos de ${band.deduct.from.map((k) => R.ATTR_ABBR[k]).join('/')} (você tirou ${used}).`, 1);
  }
  if (band?.eduChecks && s.adj.eduChecks.length < band.eduChecks && s.base.educacao !== null) flag('As melhorias de Educação pela idade ainda não foram roladas.', 1);
  if (s.sorte === null) flag('A Sorte não foi rolada. Ela será salva como 0.', 1);

  if (!s.occupationId) { flag('Nenhuma ocupação escolhida.', 2); return { problems, back }; }

  const unresolved = occSlots().filter((_, i) => !slotKeyOf(i)).length;
  if (unresolved) flag(`${unresolved} perícia(s) da ocupação ainda sem escolha.`, 3);
  const P = pools();
  if (P.occLeft < 0 || P.persLeft < 0) flag('Você usou mais pontos de perícia do que tem. Isso acontece quando um atributo é reduzido depois de distribuir os pontos.', 3);
  else {
    if (P.occLeft > 0) flag(`Sobraram ${P.occLeft} pontos de ocupação. Pontos que não são distribuídos se perdem.`, 3);
    if (P.persLeft > 0) flag(`Sobraram ${P.persLeft} pontos pessoais. Pontos que não são distribuídos se perdem.`, 3);
  }
  const [min, max] = creditRange();
  if (s.creditPoints < min || s.creditPoints > max) flag(`O Nível de Crédito (${s.creditPoints}) está fora da faixa da ocupação (${min} a ${max}).`, 3);
  return { problems, back };
}

export async function finalizeSheet() {
  const s = swState;
  s.equipment = $('sw-equipment').value;
  s.backstory = $('sw-backstory').value;
  s.antecedentes = {
    descricao_pessoal: $('ante-descricao').value, caracteristicas: $('ante-caracteristicas').value,
    ideologias: $('ante-ideologias').value, ferimentos_cicatrizes: $('ante-ferimentos').value,
    pessoas_significativas: $('ante-pessoas').value, fobias_manias: $('ante-fobias').value,
    locais_importantes: $('ante-locais').value, tomos_artefatos: $('ante-tomos').value,
    pertences_queridos: $('ante-pertences').value, encontros_estranhos: $('ante-encontros').value,
    data_nascimento: normalizeBirthDate(s.birthDate),
  };
  s.dinheiro = { nivel_gastos: $('ante-nivel-gastos').value, dinheiro: $('ante-dinheiro').value, patrimonio: $('ante-patrimonio').value };
  s.nivelCredito = Math.max(0, Math.min(99, s.creditPoints || 0));

  const { problems, back } = collectProblems();
  if (problems.length) {
    const goOn = await confirmDialog({
      title: 'Salvar a ficha assim mesmo?',
      text: problems.join(' '),
      confirmLabel: 'Salvar mesmo assim',
      cancelLabel: 'Voltar e corrigir',
    });
    if (!goOn) { goToStep(back || 1); return; }
  }

  syncWeaponSkills();
  const A = numAttrs();
  const D = R.derivedStats(A, s.age, s.ageAuto);
  const occ = currentOcc();

  const skills = {};
  occSlots().forEach((_, i) => { const k = slotKeyOf(i); if (k) skills[k] = totalOf(k); });
  Object.keys(s.persPoints).forEach((k) => { skills[k] = totalOf(k); });
  s.persExtra.forEach((k) => { skills[k] = totalOf(k); });
  skills.credito = s.nivelCredito;

  const raw = {
    __v: 2, era: s.era, age: s.age, ageAuto: s.ageAuto, method: s.method, base: s.base, adj: s.adj, sorteRolls: s.sorteRolls,
    occFormula: s.occFormula, slotChoice: s.slotChoice, slotPoints: s.slotPoints, creditPoints: s.creditPoints,
    persPoints: s.persPoints, persExtra: s.persExtra,
    occupation: occ ? { id: occ.id, name: occ.name } : null,
  };

  const payload = {
    character_id: swEditingSheetCharId,
    forca: A.forca, constituicao: A.constituicao, tamanho: A.tamanho, destreza: A.destreza,
    aparencia: A.aparencia, inteligencia: A.inteligencia, poder: A.poder, educacao: A.educacao,
    occupation_id: s.occupationId,
    pv_max: D.pv, pm_max: D.pm, sanidade_max: D.sanidade,
    sorte: s.sorte ?? 0,
    movimento: D.movimento, bonus_dano: D.bonusDano, corpo: D.corpo,
    skills, raw_skill_allocation: raw,
    custom_skills: s.customSkills, weapons: s.weapons,
    antecedentes: s.antecedentes, dinheiro: s.dinheiro, nivel_credito: s.nivelCredito,
    equipment: s.equipment, backstory: s.backstory,
    updated_at: new Date().toISOString(),
  };

  await runBusy($('sw-finish-btn'), 'Salvando…', async () => {
    const save = async (p) => {
      if (swExistingSheetId) {
        // em edição: preserva PV/PM/Sanidade atuais. .select('id') confirma que o banco de fato alterou a ficha:
        // sem permissão, o Supabase devolve "sucesso" com 0 linhas (e a pessoa acharia que salvou).
        const r = await sb.from('coc_sheets').update(p).eq('id', swExistingSheetId).select('id');
        if (!r.error && (!r.data || !r.data.length)) return { error: { code: '42501', message: 'permission denied: nenhuma linha alterada' } };
        return r;
      }
      return sb.from('coc_sheets').insert({ ...p, pv_atual: D.pv, pm_atual: D.pm, sanidade_atual: D.sanidade });
    };
    let { error } = await save(payload);
    // O banco antigo só aceitava as 22 ocupações cadastradas. Se recusar a nova, guarda a ficha sem o vínculo
    // (o nome da ocupação fica dentro da própria ficha) — o ideal é rodar a migração 0003 no Supabase.
    if (error && error.code === '23503' && payload.occupation_id) {
      ({ error } = await save({ ...payload, occupation_id: null }));
    }
    if (error) {
      showToast(friendlyError(error, 'salvar a ficha') + ' Nada foi perdido: a ficha continua aberta aqui.', 'error');
      return;
    }

    // Idade e ocupação do investigador (só preenche o que está vazio ou mudou a idade)
    // (na ficha de outro jogador só mexe se os dados dele foram lidos: sem eles não dá para saber o que está vazio)
    const char = (store.myCharacters || []).find((c) => c.id === swEditingSheetCharId) || (swOtherPlayerChar && 'name' in swOtherPlayerChar ? swOtherPlayerChar : null);
    const patch = {};
    if (char && s.age && String(s.age) !== String(char.age || '')) patch.age = String(s.age);
    if (char && occ && !(char.occupation || '').trim()) patch.occupation = occ.name;
    if (Object.keys(patch).length) {
      const r = await sb.from('characters').update(patch).eq('id', swEditingSheetCharId);
      if (r.error) console.warn('[aviso] não foi possível atualizar idade/ocupação do investigador', r.error);
    }

    showToast('Ficha salva.', 'success');
    closeSheetWizard();
    await loadMyCharacters();
    if (sheetStore.swViewerReturnCharId) openSheetViewer(sheetStore.swViewerReturnCharId);
  });
}
