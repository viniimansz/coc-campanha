import { sb } from '../lib/supabaseClient.js';
import { showToast, esc, jsArg, friendlyError } from '../lib/utils.js';
import { runBusy, confirmDialog, registerDirtyCheck } from '../lib/ux.js';
import { store } from '../lib/store.js';
import { sheetStore } from './sheetStore.js';
import { openSheetViewer } from './sheetViewer.js';

const ATTR_LABELS = {
  forca: 'FOR', constituicao: 'CON', tamanho: 'TAM', destreza: 'DES',
  aparencia: 'APA', inteligencia: 'INT', poder: 'POD', educacao: 'EDU'
};

const ATTR_FULL_NAMES = {
  forca: 'Força', constituicao: 'Constituição', tamanho: 'Tamanho', destreza: 'Destreza',
  aparencia: 'Aparência', inteligencia: 'Inteligência', poder: 'Poder', educacao: 'Educação'
};

const ATTR_ROLL_TYPE = {
  forca: '3d6', constituicao: '3d6', tamanho: '2d6+6', destreza: '3d6',
  aparencia: '3d6', inteligencia: '2d6+6', poder: '3d6', educacao: '2d6+6'
};

let swState = null; // estado da ficha em construção

let swEditingSheetCharId = null;

let swExistingSheetId = null;

let swSelectedChipId = null;

const SW_STEP_META = {
  1: { title: 'Atributos', sub: 'Role os dados ou digite os oito atributos básicos do investigador.' },
  2: { title: 'Ocupação', sub: 'Escolha a profissão do investigador. Ela define quais perícias ele treina melhor.' },
  3: { title: 'Perícias', sub: 'Distribua os pontos entre as coisas que o investigador sabe fazer.' },
  4: { title: 'Combate', sub: 'Registre as armas e o equipamento de combate.' },
  5: { title: 'Antecedentes', sub: 'Conte a história, os medos e as pessoas importantes. Tudo aqui é opcional.' },
};

const SW_TOTAL_STEPS = 5;

// Há alterações na ficha que ainda não foram gravadas? Usado para avisar antes de fechar.
let swDirty = false;
export function markSheetDirty() { swDirty = true; }
registerDirtyCheck(() => swDirty && document.getElementById('sheet-wizard-overlay').classList.contains('open'));

(function watchWizardChanges() {
  const overlay = document.getElementById('sheet-wizard-overlay');
  if (!overlay) return;
  // Campos digitados (a busca não conta como alteração da ficha)
  const onEdit = (e) => { if (!e.target.closest('.search-field')) swDirty = true; };
  overlay.addEventListener('input', onEdit);
  overlay.addEventListener('change', onEdit);
  // Cliques que mexem nos dados (escolher ocupação, pontos, valores rolados...). Navegar entre etapas não conta.
  overlay.addEventListener('click', (e) => {
    if (e.target.closest('.sw-panel') && !e.target.closest('.form-actions, .search-field, .sw-step')) swDirty = true;
  });
})();

// Fechar pelo botão "Fechar" ou pela tecla Esc: pergunta antes se houver algo não salvo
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



export function roll3d6x5() { return (Math.floor(Math.random()*6+1)+Math.floor(Math.random()*6+1)+Math.floor(Math.random()*6+1)) * 5; }

export function roll2d6p6x5() { return (Math.floor(Math.random()*6+1)+Math.floor(Math.random()*6+1)+6) * 5; }

export async function loadSheetReferenceData() {
    if (sheetStore.swSkillsReference.length && sheetStore.swOccupationsReference.length) return;
    const { data: skills } = await sb.from('skills_reference').select('*').order('name');
    const { data: occs } = await sb.from('occupations_reference').select('*').order('name');
    sheetStore.swSkillsReference = skills || [];
    sheetStore.swOccupationsReference = occs || [];
  }

export async function openSheetWizard() {
    if (!store.editingCharId) { showToast('Salve o investigador antes de criar a ficha digital.', 'info'); return; }
    await loadSheetReferenceData();

    swEditingSheetCharId = store.editingCharId;
    swExistingSheetId = null;

    swState = {
      attrs: { forca: null, constituicao: null, tamanho: null, destreza: null, aparencia: null, inteligencia: null, poder: null, educacao: null },
      rolledPool: [],
      occupationId: null,
      occSkillPoints: 0,
      persSkillPoints: 0,
      skillAllocation: {},
      customSkills: [],
      weapons: [],
      equipment: '',
      backstory: '',
      antecedentes: {},
      dinheiro: {},
      nivelCredito: 0
    };

    const { data: existing, error: existingError } = await sb.from('coc_sheets').select('*').eq('character_id', store.editingCharId).maybeSingle();
    if (existingError) {
      // Sem isso, uma falha de rede faria o assistente abrir "em branco" e criar uma segunda ficha
      showToast(friendlyError(existingError, 'abrir a ficha'), 'error');
      return;
    }
    if (existing) {
      swExistingSheetId = existing.id;
      swState.attrs = {
        forca: existing.forca, constituicao: existing.constituicao, tamanho: existing.tamanho, destreza: existing.destreza,
        aparencia: existing.aparencia, inteligencia: existing.inteligencia, poder: existing.poder, educacao: existing.educacao
      };
      swState.occupationId = existing.occupation_id;
      swState.skillAllocation = existing.raw_skill_allocation || {};
      swState.customSkills = existing.custom_skills || [];
      swState.weapons = existing.weapons || [];
      swState.equipment = existing.equipment || '';
      swState.backstory = existing.backstory || '';
      swState.antecedentes = existing.antecedentes || {};
      swState.dinheiro = existing.dinheiro || {};
      swState.nivelCredito = existing.nivel_credito || 0;
    }

    swDirty = false;
    swSelectedChipId = null;
    document.getElementById('sheet-wizard-overlay').classList.add('open');
    goToStep(1);
  }

export function closeSheetWizard() {
    swDirty = false;
    document.getElementById('sheet-wizard-overlay').classList.remove('open');
  }

export function goToStep(step) {
    document.querySelectorAll('.sw-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.sw-step').forEach((s, i) => {
      s.classList.remove('active');
      s.classList.toggle('done', (i + 1) < step);
      if ((i + 1) === step) s.setAttribute('aria-current', 'step'); else s.removeAttribute('aria-current');
    });
    document.getElementById('sw-panel-' + step).classList.add('active');
    document.getElementById('sw-tab-' + step).classList.add('active');

    const meta = SW_STEP_META[step];
    const eyebrow = document.getElementById('sw-eyebrow');
    const heading = document.getElementById('sw-heading');
    const sub = document.getElementById('sw-sub');
    const count = document.getElementById('sw-count');
    const bar = document.getElementById('sw-progress-bar');
    if (eyebrow) eyebrow.textContent = 'Etapa ' + step + ' de ' + SW_TOTAL_STEPS;
    if (heading && meta) heading.textContent = meta.title;
    if (sub && meta) sub.textContent = meta.sub;
    if (count) count.innerHTML = step + '<span>/' + SW_TOTAL_STEPS + '</span>';
    if (bar) bar.style.width = Math.round((step / SW_TOTAL_STEPS) * 100) + '%';
    const progress = document.getElementById('sw-progress');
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

export function rollAllAttributes() {
    swState.rolledPool = [];
    Object.keys(ATTR_ROLL_TYPE).forEach(key => {
      const isHighRoll = ATTR_ROLL_TYPE[key] === '2d6+6';
      const value = isHighRoll ? roll2d6p6x5() : roll3d6x5();
      swState.rolledPool.push({ id: key + '_' + Date.now() + '_' + Math.random(), value, formula: ATTR_ROLL_TYPE[key], used: false });
    });
    renderAttributeStep();
  }

export function clearRolledPool() {
    swState.rolledPool = [];
    renderAttributeStep();
  }

export function renderAttributeStep() {
    const pool = document.getElementById('sw-rolled-pool');
    pool.innerHTML = swState.rolledPool.map(chip => `
      <div class="sw-rolled-chip ${chip.used ? 'used' : ''} ${chip.id === swSelectedChipId ? 'selected' : ''}" draggable="${!chip.used}" data-chip-id="${chip.id}"
        ondragstart="onChipDragStart(event, '${chip.id}')" onclick="onChipClick('${chip.id}')">
        ${chip.value} <span class="sw-chip-formula">(${chip.formula})</span>
      </div>
    `).join('') || '<p class="sv-empty">Nenhuma rolagem pendente. Use “Rolar atributos” ou digite os valores direto nos campos abaixo.</p>';

    if (swState.rolledPool.length) {
      const hint = document.createElement('div');
      hint.className = 'sw-rolled-hint';
      hint.textContent = swSelectedChipId ? 'Agora toque no atributo onde quer colocar esse valor.' : 'Toque num valor para selecioná-lo, depois toque no atributo desejado (ou arraste no computador).';
      pool.appendChild(hint);
    }

    const grid = document.getElementById('sw-attr-grid');
    grid.innerHTML = Object.keys(ATTR_LABELS).map(key => `
      <div class="sw-attr-card" id="sw-attr-card-${key}" ondragover="event.preventDefault(); this.classList.add('drag-over')" ondragleave="this.classList.remove('drag-over')" ondrop="onAttrDrop(event, '${key}')" onclick="onAttrCardClick('${key}')">
        <div class="sw-attr-label" title="${ATTR_FULL_NAMES[key]}">${ATTR_LABELS[key]}</div>
        <div class="sw-attr-value"><input type="number" min="0" max="99" inputmode="numeric" aria-label="${ATTR_FULL_NAMES[key]} (${ATTR_LABELS[key]}), de 0 a 99" value="${swState.attrs[key] ?? ''}" oninput="setAttrManual('${key}', this.value)" onclick="event.stopPropagation()" /></div>
        <div class="sw-attr-formula">${ATTR_ROLL_TYPE[key]}×5</div>
      </div>
    `).join('');

    renderDerivedPreview();
  }

export function onChipDragStart(ev, chipId) { ev.dataTransfer.setData('text/plain', chipId); }

export function onChipClick(chipId) {
    const chip = swState.rolledPool.find(c => c.id === chipId);
    if (!chip || chip.used) return;
    swSelectedChipId = (swSelectedChipId === chipId) ? null : chipId;
    renderAttributeStep();
  }

export function onAttrCardClick(attrKey) {
    if (!swSelectedChipId) return;
    const chip = swState.rolledPool.find(c => c.id === swSelectedChipId);
    if (!chip || chip.used) { swSelectedChipId = null; return; }
    chip.used = true;
    swState.attrs[attrKey] = chip.value;
    swSelectedChipId = null;
    renderAttributeStep();
  }

export function onAttrDrop(ev, attrKey) {
    ev.preventDefault();
    document.getElementById('sw-attr-card-' + attrKey).classList.remove('drag-over');
    const chipId = ev.dataTransfer.getData('text/plain');
    const chip = swState.rolledPool.find(c => c.id === chipId);
    if (!chip || chip.used) return;
    chip.used = true;
    swState.attrs[attrKey] = chip.value;
    renderAttributeStep();
  }

export function setAttrManual(key, val) {
    let n = val === '' ? null : parseInt(val, 10);
    if (Number.isNaN(n)) n = null;
    // Evita valores impossíveis: atributos vão de 0 a 99
    if (n !== null && (n < 0 || n > 99)) {
      n = Math.min(99, Math.max(0, n));
      const input = document.querySelector('#sw-attr-card-' + key + ' input');
      if (input) input.value = n;
      showToast('Os atributos vão de 0 a 99. O valor foi ajustado para ' + n + '.', 'info');
    }
    swState.attrs[key] = n;
    renderDerivedPreview();
  }

export function computeDerived() {
    const a = swState.attrs;
    const con = a.constituicao || 0, tam = a.tamanho || 0, pod = a.poder || 0;
    const for_ = a.forca || 0, edu = a.educacao || 0, des = a.destreza || 0;

    const pv = Math.round((con + tam) / 10) || 0;
    const pm = Math.round(pod / 5) || 0;
    const sanidade = pod || 0;
    const sorte = pod || 0;

    const forTam = for_ + tam;
    let bonusDano = '0', corpo = 0;
    if (forTam <= 64) { bonusDano = '-2'; corpo = -2; }
    else if (forTam <= 84) { bonusDano = '-1'; corpo = -1; }
    else if (forTam <= 124) { bonusDano = '0'; corpo = 0; }
    else if (forTam <= 164) { bonusDano = '+1d4'; corpo = 1; }
    else if (forTam <= 204) { bonusDano = '+1d6'; corpo = 2; }
    else { bonusDano = '+2d6'; corpo = 3; }

    let movimento = 8;
    if (des < tam && for_ < tam) movimento = 7;
    else if (des > tam && for_ > tam) movimento = 9;

    return { pv, pm, sanidade, sorte, bonusDano, corpo, movimento, occPoints: edu * 4, persPoints: (a.inteligencia || 0) * 2 };
  }

export function renderDerivedPreview() {
    const d = computeDerived();
    document.getElementById('sw-derived-preview').innerHTML = `
      <div class="sw-derived-item"><div class="num">${d.pv}</div><div class="lab">Vida (PV)</div></div>
      <div class="sw-derived-item"><div class="num">${d.pm}</div><div class="lab">Magia (PM)</div></div>
      <div class="sw-derived-item"><div class="num">${d.sanidade}</div><div class="lab">Sanidade</div></div>
      <div class="sw-derived-item"><div class="num">${d.sorte}</div><div class="lab">Sorte</div></div>
      <div class="sw-derived-item"><div class="num">${d.movimento}</div><div class="lab">Movimento</div></div>
      <div class="sw-derived-item"><div class="num">${d.bonusDano}</div><div class="lab">Bônus de dano</div></div>
    `;
  }

export function renderOccupationsList() {
    const search = (document.getElementById('occ-search').value || '').toLowerCase();
    const list = document.getElementById('occupations-list');
    const filtered = sheetStore.swOccupationsReference.filter(o => o.name.toLowerCase().includes(search));

    list.innerHTML = filtered.map(o => {
      const formula = o.skill_points_formula.replace(/EDU/g, '<b>EDU</b>').replace(/FOR/g, '<b>FOR</b>').replace(/DES/g, '<b>DES</b>').replace(/APA/g, '<b>APA</b>');
      return `
      <div class="occupation-card ${swState.occupationId === o.id ? 'selected' : ''}" aria-label="Escolher a ocupação ${esc(o.name)}" aria-pressed="${swState.occupationId === o.id}" onclick="selectOccupation(${jsArg(o.id)})">
        <div class="occupation-card-name">${esc(o.name)}</div>
        <div class="occupation-card-desc">${esc(o.description || '')}</div>
        <div class="occupation-card-meta">Pontos de perícia: ${formula} • Crédito: ${o.credit_rating_min} a ${o.credit_rating_max}</div>
      </div>
    `;
    }).join('') || `<p class="sv-empty">${search ? 'Nenhuma ocupação com esse nome. Tente outra palavra ou apague a busca.' : 'Não há ocupações cadastradas.'}</p>`;
  }

export function selectOccupation(occId) {
    swState.occupationId = occId;
    renderOccupationsList();
    goToStep(3);
  }

export function evalFormula(formula) {
    const a = swState.attrs;
    const expr = formula
      .replace(/EDU/g, (a.educacao || 0))
      .replace(/FOR/g, (a.forca || 0))
      .replace(/DES/g, (a.destreza || 0))
      .replace(/APA/g, (a.aparencia || 0))
      .replace(/CON/g, (a.constituicao || 0))
      .replace(/POD/g, (a.poder || 0))
      .replace(/INT/g, (a.inteligencia || 0))
      .replace(/TAM/g, (a.tamanho || 0));
    try { return Math.round(Function('"use strict"; return (' + expr + ')')()); } catch (e) { return 0; }
  }

export function renderSkillsStep() {
    const occ = sheetStore.swOccupationsReference.find(o => o.id === swState.occupationId);
    const occTotal = occ ? evalFormula(occ.skill_points_formula) : 0;
    const persTotal = (swState.attrs.inteligencia || 0) * 2;

    document.getElementById('sw-occ-total').textContent = occTotal;
    document.getElementById('sw-pers-total').textContent = persTotal;

    renderOccupationSkills(occ);
    renderAllSkills();
    renderCustomSkills();
    updatePointsRemaining();
  }

export function getSkillBase(skillId) {
    const ref = sheetStore.swSkillsReference.find(s => s.id === skillId);
    if (!ref) return 0;
    if (skillId === 'idioma_proprio') return swState.attrs.educacao || 0;
    if (skillId === 'esquiva') return Math.round((swState.attrs.destreza || 0) / 2);
    return ref.base_value;
  }

export function skillThirdsHtml(total) {
    const half = Math.floor(total / 2);
    const fifth = Math.floor(total / 5);
    return `<span class="sw-skill-fractions">½ ${half} • ⅕ ${fifth}</span>`;
  }

export function renderOccupationSkills(occ) {
    const container = document.getElementById('sw-occupation-skills');
    if (!occ) { container.innerHTML = '<p class="sv-empty">Você ainda não escolheu uma ocupação. <button class="btn-small" onclick="goToStep(2)">Escolher ocupação</button></p>'; return; }

    container.innerHTML = occ.suggested_skills.map(skillId => {
      const ref = sheetStore.swSkillsReference.find(s => s.id === skillId);
      if (!ref) return '';
      const base = getSkillBase(skillId);
      const allocated = swState.skillAllocation[skillId]?.occ || 0;
      const total = base + allocated + (swState.skillAllocation[skillId]?.pers || 0);
      return `
        <div class="sw-skill-row">
          <span class="sw-skill-name">${esc(ref.name)} <span class="sw-skill-base">(base ${base})</span></span>
          <div class="sw-skill-controls">
            <button class="sw-skill-btn" aria-label="Tirar 5 pontos de ${esc(ref.name)}" onclick="adjustSkillPoints(${jsArg(skillId)}, 'occ', -5)">−</button>
            <span class="sw-skill-total">${total}</span>
            <button class="sw-skill-btn" aria-label="Pôr 5 pontos em ${esc(ref.name)}" onclick="adjustSkillPoints(${jsArg(skillId)}, 'occ', 5)">+</button>
            ${skillThirdsHtml(total)}
          </div>
        </div>
      `;
    }).join('');
  }

export function renderAllSkills() {
    const search = (document.getElementById('skill-search').value || '').toLowerCase();
    const container = document.getElementById('sw-all-skills');
    const filtered = sheetStore.swSkillsReference.filter(s => s.name.toLowerCase().includes(search));

    container.innerHTML = filtered.map(ref => {
      const base = getSkillBase(ref.id);
      const allocated = swState.skillAllocation[ref.id]?.pers || 0;
      const total = base + allocated + (swState.skillAllocation[ref.id]?.occ || 0);
      return `
        <div class="sw-skill-row">
          <span class="sw-skill-name">${esc(ref.name)} <span class="sw-skill-base">(base ${base})</span></span>
          <div class="sw-skill-controls">
            <button class="sw-skill-btn" aria-label="Tirar 5 pontos de ${esc(ref.name)}" onclick="adjustSkillPoints(${jsArg(ref.id)}, 'pers', -5)">−</button>
            <span class="sw-skill-total">${total}</span>
            <button class="sw-skill-btn" aria-label="Pôr 5 pontos em ${esc(ref.name)}" onclick="adjustSkillPoints(${jsArg(ref.id)}, 'pers', 5)">+</button>
            ${skillThirdsHtml(total)}
          </div>
        </div>
      `;
    }).join('') || '<p class="sv-empty">Nenhuma perícia com esse nome. Tente outra palavra ou apague a busca.</p>';
  }

export function adjustSkillPoints(skillId, pool, delta) {
    if (!swState.skillAllocation[skillId]) swState.skillAllocation[skillId] = { occ: 0, pers: 0 };
    const current = swState.skillAllocation[skillId][pool] || 0;
    const newVal = Math.max(0, current + delta);

    const occTotal = parseInt(document.getElementById('sw-occ-total').textContent, 10) || 0;
    const persTotal = parseInt(document.getElementById('sw-pers-total').textContent, 10) || 0;
    const occUsed = Object.values(swState.skillAllocation).reduce((s, v) => s + (v.occ || 0), 0);
    const persUsed = Object.values(swState.skillAllocation).reduce((s, v) => s + (v.pers || 0), 0);

    if (pool === 'occ' && delta > 0 && occUsed + delta > occTotal) {
      showToast(occTotal ? 'Os pontos de ocupação acabaram. Tire pontos de outra perícia para colocar aqui.' : 'Escolha uma ocupação (etapa 2) e defina a Educação (etapa 1) para ter pontos de ocupação.', 'error');
      return;
    }
    if (pool === 'pers' && delta > 0 && persUsed + delta > persTotal) {
      showToast(persTotal ? 'Os pontos pessoais acabaram. Tire pontos de outra perícia para colocar aqui.' : 'Defina a Inteligência (etapa 1) para ter pontos pessoais.', 'error');
      return;
    }

    swState.skillAllocation[skillId][pool] = newVal;
    renderSkillsStep();
  }

export function updatePointsRemaining() {
    const occTotal = parseInt(document.getElementById('sw-occ-total').textContent, 10) || 0;
    const persTotal = parseInt(document.getElementById('sw-pers-total').textContent, 10) || 0;
    const occUsed = Object.values(swState.skillAllocation).reduce((s, v) => s + (v.occ || 0), 0);
    const persUsedSkills = Object.values(swState.skillAllocation).reduce((s, v) => s + (v.pers || 0), 0);
    const persUsedCustom = swState.customSkills.reduce((s, c) => s + (parseInt(c.value, 10) || 0), 0);
    const persUsed = persUsedSkills + persUsedCustom;

    document.getElementById('sw-occ-remaining').textContent = occTotal - occUsed;
    document.getElementById('sw-pers-remaining').textContent = persTotal - persUsed;
    document.getElementById('sw-occ-points-pill').classList.toggle('depleted', occTotal - occUsed === 0);
    document.getElementById('sw-pers-points-pill').classList.toggle('depleted', persTotal - persUsed === 0);
    // Pontos acima do limite (acontece se um atributo foi reduzido depois de distribuir os pontos)
    document.getElementById('sw-occ-points-pill').classList.toggle('over', occTotal - occUsed < 0);
    document.getElementById('sw-pers-points-pill').classList.toggle('over', persTotal - persUsed < 0);
  }

export function addCustomSkillRow() {
    swState.customSkills.push({ id: 'custom_' + Date.now() + '_' + Math.random().toString(36).slice(2), name: '', value: 0 });
    renderCustomSkills();
  }

export function removeCustomSkillRow(id) {
    swState.customSkills = swState.customSkills.filter(c => c.id !== id);
    renderCustomSkills();
    updatePointsRemaining();
  }

export function updateCustomSkillName(id, name) {
    const row = swState.customSkills.find(c => c.id === id);
    if (row) row.name = name;
  }

export function updateCustomSkillValue(id, value) {
    const row = swState.customSkills.find(c => c.id === id);
    if (!row) return;

    const persTotal = parseInt(document.getElementById('sw-pers-total').textContent, 10) || 0;
    const persUsedSkills = Object.values(swState.skillAllocation).reduce((s, v) => s + (v.pers || 0), 0);
    const persUsedOtherCustom = swState.customSkills.filter(c => c.id !== id).reduce((s, c) => s + (parseInt(c.value, 10) || 0), 0);
    const newVal = Math.max(0, parseInt(value, 10) || 0);

    if (persUsedSkills + persUsedOtherCustom + newVal > persTotal) {
      showToast('Os pontos pessoais não chegam para esse valor. Tire pontos de outra perícia ou escolha um valor menor.', 'error');
      renderCustomSkills();
      return;
    }

    row.value = newVal;
    updatePointsRemaining();
  }

export function renderCustomSkills() {
    const container = document.getElementById('sw-custom-skills');
    container.innerHTML = swState.customSkills.map(c => `
      <div class="sw-custom-skill-row">
        <input type="text" aria-label="Nome da perícia personalizada" placeholder="Ex.: Língua (Francês)" value="${esc(c.name || '')}" oninput="updateCustomSkillName(${jsArg(c.id)}, this.value)" />
        <input type="number" min="0" max="99" inputmode="numeric" aria-label="Pontos da perícia personalizada" value="${esc(c.value || 0)}" oninput="updateCustomSkillValue(${jsArg(c.id)}, this.value)" />
        <button class="sw-custom-skill-remove" aria-label="Remover esta perícia personalizada" title="Remover" onclick="removeCustomSkillRow(${jsArg(c.id)})">✕</button>
      </div>
    `).join('') || '<p class="sv-empty">Nenhuma perícia personalizada ainda. Use o botão abaixo para criar uma.</p>';
  }

export function addWeaponRow() {
    swState.weapons.push({ id: 'wpn_' + Date.now() + '_' + Math.random().toString(36).slice(2), name: '', regular: 0, dificil: 0, extremo: 0, dano: '', alcance: '', ataques: 1, municao: '', defeito: '' });
    renderWeaponsStep();
  }

export function removeWeaponRow(id) {
    swState.weapons = swState.weapons.filter(w => w.id !== id);
    renderWeaponsStep();
  }

export function updateWeaponField(id, field, value) {
    const w = swState.weapons.find(w => w.id === id);
    if (!w) return;
    if (field === 'regular') {
      w.regular = Math.max(0, Math.min(99, parseInt(value, 10) || 0));
      w.dificil = Math.floor(w.regular / 2);
      w.extremo = Math.floor(w.regular / 5);
      // Atualiza só os campos calculados: redesenhar a lista tirava o cursor do campo enquanto a pessoa digitava
      const idx = swState.weapons.indexOf(w);
      const hard = document.getElementById(`sw-w${idx}-hard`);
      const ext = document.getElementById(`sw-w${idx}-ext`);
      if (hard) hard.value = w.dificil;
      if (ext) ext.value = w.extremo;
      return;
    }
    if (['ataques'].includes(field)) { w[field] = parseInt(value, 10) || 0; }
    else { w[field] = value; }
  }

export function renderWeaponsStep() {
    const container = document.getElementById('sw-weapons-list');
    container.innerHTML = swState.weapons.map((w, i) => {
      // Cada campo tem rótulo ligado por for/id, para leitores de tela e para clicar no rótulo
      const f = (name) => `sw-w${i}-${name}`;
      return `
      <div class="sw-weapon-row">
        <div><label for="${f('name')}">Arma</label><input id="${f('name')}" type="text" value="${esc(w.name || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'name', this.value)" placeholder="Ex.: Revólver .38" /></div>
        <div><label for="${f('regular')}">Regular (%)</label><input id="${f('regular')}" type="number" min="0" max="99" inputmode="numeric" value="${esc(w.regular || 0)}" oninput="updateWeaponField(${jsArg(w.id)}, 'regular', this.value)" /></div>
        <div><label for="${f('hard')}">Difícil (%)</label><input id="${f('hard')}" type="text" class="readonly-calc" value="${esc(w.dificil || 0)}" readonly aria-describedby="sw-weapons-calc-hint" /></div>
        <div><label for="${f('ext')}">Extremo (%)</label><input id="${f('ext')}" type="text" class="readonly-calc" value="${esc(w.extremo || 0)}" readonly aria-describedby="sw-weapons-calc-hint" /></div>
        <div><label for="${f('dano')}">Dano</label><input id="${f('dano')}" type="text" value="${esc(w.dano || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'dano', this.value)" placeholder="Ex.: 1d10" /></div>
        <div><label for="${f('alc')}">Alcance</label><input id="${f('alc')}" type="text" value="${esc(w.alcance || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'alcance', this.value)" /></div>
        <div><label for="${f('atq')}">Ataques</label><input id="${f('atq')}" type="number" min="0" inputmode="numeric" value="${esc(w.ataques || 1)}" oninput="updateWeaponField(${jsArg(w.id)}, 'ataques', this.value)" /></div>
        <div><label for="${f('mun')}">Munição</label><input id="${f('mun')}" type="text" value="${esc(w.municao || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'municao', this.value)" /></div>
        <div><label for="${f('def')}">Defeito</label><input id="${f('def')}" type="text" value="${esc(w.defeito || '')}" oninput="updateWeaponField(${jsArg(w.id)}, 'defeito', this.value)" /></div>
        <div class="sw-weapon-remove-wrap"><button class="sw-custom-skill-remove" aria-label="Remover a arma ${esc(w.name || (i + 1))}" title="Remover arma" onclick="removeWeaponRow(${jsArg(w.id)})">✕</button></div>
      </div>
    `;
    }).join('') || '<p class="sv-empty">Nenhuma arma adicionada. “Desarmado” já está sempre disponível na ficha.</p>';
  }

export function renderAntecedentesStep() {
    const a = swState.antecedentes || {};
    document.getElementById('ante-descricao').value = a.descricao_pessoal || '';
    document.getElementById('ante-caracteristicas').value = a.caracteristicas || '';
    document.getElementById('ante-ideologias').value = a.ideologias || '';
    document.getElementById('ante-ferimentos').value = a.ferimentos_cicatrizes || '';
    document.getElementById('ante-pessoas').value = a.pessoas_significativas || '';
    document.getElementById('ante-fobias').value = a.fobias_manias || '';
    document.getElementById('ante-locais').value = a.locais_importantes || '';
    document.getElementById('ante-tomos').value = a.tomos_artefatos || '';
    document.getElementById('ante-pertences').value = a.pertences_queridos || '';
    document.getElementById('ante-encontros').value = a.encontros_estranhos || '';

    document.getElementById('sw-equipment').value = swState.equipment || '';
    document.getElementById('sw-backstory').value = swState.backstory || '';

    const d = swState.dinheiro || {};
    document.getElementById('ante-nivel-gastos').value = d.nivel_gastos || '';
    document.getElementById('ante-dinheiro').value = d.dinheiro || '';
    document.getElementById('ante-patrimonio').value = d.patrimonio || '';
    document.getElementById('ante-credito').value = swState.nivelCredito || 0;
  }

export async function finalizeSheet() {
    swState.equipment = document.getElementById('sw-equipment').value;
    swState.backstory = document.getElementById('sw-backstory').value;

    swState.antecedentes = {
      descricao_pessoal: document.getElementById('ante-descricao').value,
      caracteristicas: document.getElementById('ante-caracteristicas').value,
      ideologias: document.getElementById('ante-ideologias').value,
      ferimentos_cicatrizes: document.getElementById('ante-ferimentos').value,
      pessoas_significativas: document.getElementById('ante-pessoas').value,
      fobias_manias: document.getElementById('ante-fobias').value,
      locais_importantes: document.getElementById('ante-locais').value,
      tomos_artefatos: document.getElementById('ante-tomos').value,
      pertences_queridos: document.getElementById('ante-pertences').value,
      encontros_estranhos: document.getElementById('ante-encontros').value
    };

    swState.dinheiro = {
      nivel_gastos: document.getElementById('ante-nivel-gastos').value,
      dinheiro: document.getElementById('ante-dinheiro').value,
      patrimonio: document.getElementById('ante-patrimonio').value
    };
    swState.nivelCredito = Math.max(0, Math.min(99, parseInt(document.getElementById('ante-credito').value, 10) || 0));

    // Prevenção de erros: avisa sobre o que está faltando ou fora do limite antes de gravar
    const problems = [];
    let backToStep = 0;
    const missingAttrs = Object.keys(ATTR_LABELS).filter(k => swState.attrs[k] === null || swState.attrs[k] === undefined);
    if (missingAttrs.length) {
      problems.push('Atributos em branco: ' + missingAttrs.map(k => ATTR_FULL_NAMES[k]).join(', ') + '. Eles serão salvos como 0.');
      backToStep = 1;
    }
    if (!swState.occupationId) {
      problems.push('Nenhuma ocupação escolhida.');
      if (!backToStep) backToStep = 2;
    }
    // Recalcula direto dos dados (os contadores da tela só atualizam quando a etapa 3 é aberta)
    const chosenOcc = sheetStore.swOccupationsReference.find(o => o.id === swState.occupationId);
    const allocs = Object.values(swState.skillAllocation);
    const occLeft = (chosenOcc ? evalFormula(chosenOcc.skill_points_formula) : 0) - allocs.reduce((s, v) => s + (v.occ || 0), 0);
    const persLeft = (swState.attrs.inteligencia || 0) * 2
      - allocs.reduce((s, v) => s + (v.pers || 0), 0)
      - swState.customSkills.reduce((s, c) => s + (parseInt(c.value, 10) || 0), 0);
    if (occLeft < 0 || persLeft < 0) {
      problems.push('Você usou mais pontos de perícia do que tem. Isso acontece quando um atributo é reduzido depois de distribuir os pontos.');
      if (!backToStep) backToStep = 3;
    }
    if (problems.length) {
      const goOn = await confirmDialog({
        title: 'Salvar a ficha assim mesmo?',
        text: problems.join(' '),
        confirmLabel: 'Salvar mesmo assim',
        cancelLabel: 'Voltar e corrigir',
      });
      if (!goOn) { goToStep(backToStep); return; }
    }

    const d = computeDerived();
    const finalSkills = {};
    Object.keys(swState.skillAllocation).forEach(skillId => {
      const base = getSkillBase(skillId);
      const alloc = swState.skillAllocation[skillId];
      finalSkills[skillId] = base + (alloc.occ || 0) + (alloc.pers || 0);
    });

    const payload = {
      character_id: swEditingSheetCharId,
      forca: swState.attrs.forca || 0,
      constituicao: swState.attrs.constituicao || 0,
      tamanho: swState.attrs.tamanho || 0,
      destreza: swState.attrs.destreza || 0,
      aparencia: swState.attrs.aparencia || 0,
      inteligencia: swState.attrs.inteligencia || 0,
      poder: swState.attrs.poder || 0,
      educacao: swState.attrs.educacao || 0,
      occupation_id: swState.occupationId,
      pv_max: d.pv,
      pm_max: d.pm,
      sanidade_max: d.sanidade,
      sorte: d.sorte,
      movimento: d.movimento,
      bonus_dano: d.bonusDano,
      corpo: d.corpo,
      skills: finalSkills,
      raw_skill_allocation: swState.skillAllocation,
      custom_skills: swState.customSkills,
      weapons: swState.weapons,
      antecedentes: swState.antecedentes,
      dinheiro: swState.dinheiro,
      nivel_credito: swState.nivelCredito,
      equipment: swState.equipment,
      backstory: swState.backstory,
      updated_at: new Date().toISOString()
    };

    await runBusy(document.getElementById('sw-finish-btn'), 'Salvando…', async () => {
      let error;
      if (swExistingSheetId) {
        // Em edição: não sobrescreve PV/PM/Sanidade atuais (preserva progresso da sessão)
        const res = await sb.from('coc_sheets').update(payload).eq('id', swExistingSheetId);
        error = res.error;
      } else {
        // Ficha nova: atual = máximo
        payload.pv_atual = d.pv;
        payload.pm_atual = d.pm;
        payload.sanidade_atual = d.sanidade;
        const res = await sb.from('coc_sheets').insert(payload);
        error = res.error;
      }

      if (error) {
        // A ficha continua aberta: nada do que foi digitado se perde
        showToast(friendlyError(error, 'salvar a ficha') + ' Nada foi perdido: a ficha continua aberta aqui.', 'error');
        return;
      }

      showToast('Ficha salva.', 'success');
      closeSheetWizard();
      await loadMyCharacters();
      if (sheetStore.swViewerReturnCharId) {
        openSheetViewer(sheetStore.swViewerReturnCharId);
      }
    });
  }
