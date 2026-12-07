import { sb } from '../lib/supabaseClient.js';
import { showToast, esc, safeUrl, jsArg, friendlyError } from '../lib/utils.js';
import { confirmDialog, runBusy, setFieldError, clearFieldError } from '../lib/ux.js';
import { store } from '../lib/store.js';
import { sheetStore } from './sheetStore.js';
import { openSheetWizard } from './sheetWizard.js';
import { findOccupation, rollD100, skillTestOutcome } from './coc7e.js';
import { SIMPLE_SKILLS, skillDef, skillName, skillBaseValue } from './data/skills.js';
import { skillInfoButton, skillInfoPanel, skillInfoRowClass } from './skillInfo.js';
import { weaponArtId, weaponArtSvg, unarmedArtSvg } from './data/weaponArt.js';
import { formatBirthDate } from './birth.js';
import { registrarRolagem } from '../dice/rollLog.js';
import { createDiceStage, specsForRoll } from '../dice/dice3d.js';
import { diceIcon } from '../lib/icons.js';

// Quais investigadores já têm ficha digital (para mostrar "Abrir ficha" só onde ela existe)
export async function fetchCharIdsWithSheet(charIds) {
    const ids = [...new Set((charIds || []).filter(Boolean))];
    if (!ids.length) return new Set();
    const { data } = await sb.from('coc_sheets').select('character_id').in('character_id', ids);
    return new Set((data || []).map(r => r.character_id));
  }

// Abre a ficha de qualquer investigador. Os investigadores de quem está logado abrem como sempre;
// o Guardião também abre os dos jogadores (as regras do banco já deixam todo mundo logado ler as fichas).
export async function openSheetViewer(charId) {
    sheetStore.svCurrentCharId = charId;
    sheetStore.swViewerReturnCharId = null;

    let char = store.myCharacters.find(c => c.id === charId) || null;
    const isOwn = !!char;
    const [sheetRes, charRes] = await Promise.all([
      sb.from('coc_sheets').select('*').eq('character_id', charId).maybeSingle(),
      isOwn ? Promise.resolve({ data: char }) : sb.from('characters').select('*').eq('id', charId).maybeSingle(),
    ]);
    const { data: sheet, error: sheetError } = sheetRes;
    if (!isOwn) char = charRes.data || null;
    if (sheetError) { showToast(friendlyError(sheetError, 'abrir a ficha'), 'error'); return; }
    if (!sheet) {
      showToast(isOwn
        ? 'Este investigador ainda não tem ficha digital. Use “Criar ficha digital” para começar.'
        : `${(char && char.name) || 'Este investigador'} ainda não tem ficha digital.`, 'info');
      return;
    }
    sheetStore.svCurrentSheet = sheet;
    sheetStore.svCurrentChar = char;
    sheetStore.svIsOwn = isOwn;
    sheetStore.svCanPlay = isOwn || !!store.isGuardian;
    sheetStore.svCanEdit = isOwn || !!store.isGuardian;

    // Quem joga com o investigador e o Guardião editam a ficha e a lista de companheiros
    // (o banco confere de novo: o Guardião é reconhecido pelo e-mail nas regras de cada tabela)
    const editBtn = document.getElementById('sv-edit-btn');
    editBtn.setAttribute('onclick', `prepareEditFromViewer('${charId}')`);
    editBtn.style.display = sheetStore.svCanEdit ? '' : 'none';
    // Nome, ocupação, idade etc. do investigador de outro jogador: só o Guardião muda (o dono usa a tela Investigadores)
    const basicsBtn = document.getElementById('sv-basics-btn');
    if (basicsBtn) basicsBtn.style.display = (!isOwn && store.isGuardian) ? '' : 'none';
    const addCompanionBtn = document.getElementById('sv-companion-add-btn');
    if (addCompanionBtn) addCompanionBtn.style.display = sheetStore.svCanEdit ? '' : 'none';
    await renderOwnerNote(char, isOwn);

    renderViewerPage1(char, sheet);
    await renderViewerPage2(char, sheet);

    document.getElementById('sheet-viewer-overlay').classList.add('open');
    switchViewerTab(1);
  }

// Aviso no topo quando a ficha é de outro jogador: de quem é e o que dá para fazer nela
async function renderOwnerNote(char, isOwn) {
    const note = document.getElementById('sv-owner-note');
    if (!note) return;
    if (isOwn || !char) { note.hidden = true; note.textContent = ''; return; }
    let who = char.user_email ? char.user_email.split('@')[0] : 'outro jogador';
    if (char.user_id) {
      const { data: prof } = await sb.from('profiles').select('display_name, nickname').eq('user_id', char.user_id).maybeSingle();
      if (prof && prof.display_name) who = prof.nickname ? `${prof.display_name} (@${prof.nickname.replace(/^@/, '')})` : prof.display_name;
    }
    note.textContent = store.isGuardian
      ? `Ficha de ${char.name || 'investigador'}, jogado por ${who}. Como Guardião, você pode editar a ficha inteira (“Editar ficha”), os dados do investigador (“Editar dados”) e os companheiros, além de marcar perícias e ajustar PV, Sanidade, PM e Sorte.`
      : `Ficha de ${char.name || 'investigador'}, jogado por ${who}. Só quem joga com este investigador pode alterá-la.`;
    note.hidden = false;
  }

export async function prepareEditFromViewer(charId) {
    if (!sheetStore.svCanEdit) return;
    sheetStore.swViewerReturnCharId = charId;
    const own = !!store.myCharacters.find(c => c.id === charId);
    if (own) store.editingCharId = charId; // como sempre foi para o dono; a ficha de outro jogador não mexe no formulário de investigadores
    document.getElementById('sheet-viewer-overlay').classList.remove('open');
    await openSheetWizard(own ? undefined : charId);
    // O assistente não abriu (erro ao ler a ficha, por exemplo): volta para a ficha em vez de deixar a tela vazia
    if (!document.getElementById('sheet-wizard-overlay').classList.contains('open')) openSheetViewer(charId);
  }

// ---------- Dados do investigador de outro jogador (só o Guardião) ----------
let charBasicsId = null;
let charBasicsSaving = false;
const BASICS_FIELDS = [['name', 'char-basics-name'], ['occupation', 'char-basics-occupation'], ['age', 'char-basics-age'],
  ['gender', 'char-basics-gender'], ['birthplace', 'char-basics-birthplace'], ['residence', 'char-basics-residence']];

export function openCharBasicsModal() {
    const char = sheetStore.svCurrentChar;
    if (!store.isGuardian || !char || sheetStore.svIsOwn) return;
    charBasicsId = char.id;
    const nameEl = document.getElementById('char-basics-name');
    clearFieldError(nameEl);
    BASICS_FIELDS.forEach(([field, id]) => { document.getElementById(id).value = char[field] || ''; });
    document.getElementById('char-basics-modal').classList.add('open');
  }

export function closeCharBasicsModal() {
    document.getElementById('char-basics-modal').classList.remove('open');
    charBasicsId = null;
  }

// Atualiza as listas que podem estar por baixo da ficha (elas leem o nome e a ocupação do banco)
function refreshListsBehindViewer() {
    const isActive = (id) => { const el = document.getElementById(id); return !!el && el.classList.contains('active'); };
    const detail = document.getElementById('campaign-detail-view');
    if (store.currentCampaignId && detail && !detail.classList.contains('hidden') && window.loadCampaignRoster) window.loadCampaignRoster();
    if (isActive('page-guardian') && window.loadGuardianPanel) window.loadGuardianPanel();
  }

export async function saveCharBasics() {
    if (!store.isGuardian || !charBasicsId || charBasicsSaving) return;
    const nameEl = document.getElementById('char-basics-name');
    const name = nameEl.value.trim();
    clearFieldError(nameEl);
    if (!name) { setFieldError(nameEl, 'Dê um nome ao investigador.', 'char-basics-error'); nameEl.focus(); return; }
    const patch = { name };
    BASICS_FIELDS.forEach(([field, id]) => { if (field !== 'name') patch[field] = document.getElementById(id).value.trim(); });

    charBasicsSaving = true;
    const savedId = charBasicsId;
    try {
      await runBusy(document.getElementById('char-basics-save-btn'), 'Salvando…', async () => {
        // .select('id') confirma que o banco de fato mexeu na linha (sem permissão, o Supabase devolve "sucesso" com 0 linhas)
        const { data: saved, error } = await sb.from('characters').update(patch).eq('id', savedId).select('id');
        if (error) { showToast(friendlyError(error, 'salvar os dados do investigador'), 'error'); return; }
        if (!saved || !saved.length) { showToast('Não foi possível salvar: o banco não aceitou a alteração.', 'error'); return; }

        showToast('Dados do investigador salvos.', 'success');
        closeCharBasicsModal();
        if (sheetStore.svCurrentCharId === savedId && sheetStore.svCurrentChar && sheetStore.svCurrentSheet) {
          sheetStore.svCurrentChar = { ...sheetStore.svCurrentChar, ...patch };
          renderViewerPage1(sheetStore.svCurrentChar, sheetStore.svCurrentSheet);
          await renderOwnerNote(sheetStore.svCurrentChar, false);
        }
        refreshListsBehindViewer();
      });
    } finally {
      charBasicsSaving = false;
    }
  }

export function closeSheetViewer() {
    document.getElementById('sheet-viewer-overlay').classList.remove('open');
    sheetStore.svCurrentCharId = null;
    sheetStore.svCurrentChar = null;
    sheetStore.svCurrentSheet = null;
  }

export function switchViewerTab(tab) {
    document.querySelectorAll('.sv-page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.sv-tab').forEach(t => { t.classList.remove('active'); t.setAttribute('aria-pressed', 'false'); });
    document.getElementById('sv-page-' + tab).classList.add('active');
    const activeTab = document.getElementById('sv-tab-' + tab);
    activeTab.classList.add('active');
    activeTab.setAttribute('aria-pressed', 'true');
  }

export function thirdsBox(total) {
    const half = Math.floor(total / 2);
    const fifth = Math.floor(total / 5);
    return `<span class="sv-frac-box" title="Metade (sucesso difícil)">${half}<small>½</small></span><span class="sv-frac-box" title="Um quinto (sucesso extremo)">${fifth}<small>⅕</small></span>`;
  }

export function renderViewerPage1(char, sheet) {
    document.getElementById('sv-name').textContent = (char && char.name) || '—';
    const occ = findOccupation(sheet.occupation_id);
    const occName = occ ? occ.name : (sheet.raw_skill_allocation?.occupation?.name || (char && char.occupation) || '—');
    document.getElementById('sv-occupation').textContent = occName;
    document.getElementById('sv-age').textContent = (char && char.age) || '—';
    document.getElementById('sv-birth').textContent = formatBirthDate(sheet.antecedentes && sheet.antecedentes.data_nascimento) || '—';

    const attrs = [
      ['FOR', sheet.forca, 'Força'], ['CON', sheet.constituicao, 'Constituição'], ['TAM', sheet.tamanho, 'Tamanho'], ['DES', sheet.destreza, 'Destreza'],
      ['APA', sheet.aparencia, 'Aparência'], ['INT', sheet.inteligencia, 'Inteligência'], ['POD', sheet.poder, 'Poder'], ['EDU', sheet.educacao, 'Educação']
    ];
    document.getElementById('sv-attrs-row').innerHTML = attrs.map(([lab, val, full]) => `
      <div class="sv-attr-box" title="${full}">
        <div class="lab"><abbr title="${full}">${lab}</abbr></div>
        <div class="val">${val || 0}</div>
        <div class="frac">½${Math.floor((val||0)/2)} ⅕${Math.floor((val||0)/5)}</div>
      </div>
    `).join('');

    renderVitalTrack('pv', sheet.pv_atual, sheet.pv_max);
    renderVitalTrack('san', sheet.sanidade_atual, sheet.sanidade_max);
    renderVitalTrack('pm', sheet.pm_atual, sheet.pm_max);
    document.getElementById('sv-sorte-text').textContent = sheet.sorte || 0;

    const skillRows = sheetSkillRows(sheet);
    const dodge = skillRows.find(r => r.key === 'esquiva');
    document.getElementById('sv-derived-row').innerHTML = `
      <div class="sv-derived-box"><div class="num">${sheet.movimento || 8}</div><div class="lab">Movimento</div></div>
      <div class="sv-derived-box"><div class="num">${esc(sheet.bonus_dano || '0')}</div><div class="lab">Bônus Dano</div></div>
      <div class="sv-derived-box"><div class="num">${sheet.corpo ?? 0}</div><div class="lab">Corpo</div></div>
      <div class="sv-derived-box"><div class="num">${dodge ? dodge.total : Math.floor((sheet.destreza||0)/2)}</div><div class="lab">Esquiva</div></div>
      <div class="sv-derived-box"><div class="num">${sheet.nivel_credito ?? 0}</div><div class="lab">Crédito</div></div>
    `;

    const checkedSkills = checkedKeys(sheet);
    const skillsGrid = document.getElementById('sv-skills-grid');
    const rows = [];

    skillRows.forEach(ref => {
      const total = ref.total;
      const checked = checkedSkills.includes(ref.key);
      rows.push(`
        <div class="sv-skill-cell ${skillInfoRowClass(ref.key)}">
          <div class="chk ${checked ? 'checked' : ''}" role="checkbox" aria-checked="${checked}" aria-label="Marcar ${esc(ref.name)} como usada" onclick="toggleSkillChecked(${jsArg(ref.key)})"></div>
          <span class="nm">${esc(ref.name)}${skillInfoButton(ref.key, ref.name)}</span>
          <span class="vl">${total}%</span>
          ${thirdsBox(total)}
          <button class="sv-roll-btn" onclick="rollSkillTest(${jsArg(ref.name)}, ${Number(total) || 0})" title="Rolar teste de ${esc(ref.name)}" aria-label="Rolar teste de ${esc(ref.name)}">${diceIcon()}</button>
          ${skillInfoPanel(ref.key)}
        </div>
      `);
    });

    (sheet.custom_skills || []).forEach(c => {
      if (!c.name) return;
      const checked = checkedSkills.includes(c.id);
      rows.push(`
        <div class="sv-skill-cell">
          <div class="chk ${checked ? 'checked' : ''}" role="checkbox" aria-checked="${checked}" aria-label="Marcar ${esc(c.name)} como usada" onclick="toggleSkillChecked(${jsArg(c.id)})"></div>
          <span class="nm">${esc(c.name)}</span>
          <span class="vl">${Number(c.value) || 0}%</span>
          ${thirdsBox(c.value || 0)}
          <button class="sv-roll-btn" onclick="rollSkillTest(${jsArg(c.name)}, ${Number(c.value) || 0})" title="Rolar teste de ${esc(c.name)}" aria-label="Rolar teste de ${esc(c.name)}">${diceIcon()}</button>
        </div>
      `);
    });
    skillsGrid.innerHTML = rows.join('') || '<p class="sv-empty">Nenhuma perícia registrada.</p>';

    const weaponsTable = document.getElementById('sv-weapons-table');
    const weapons = sheet.weapons || [];
    const brawl = Number((skillRows.find(r => r.key === 'lutar::Briga') || {}).total) || 25;
    // Cada célula leva uma legenda (data-label): no celular a tabela vira lista e a legenda aparece antes do valor
    const weaponRow = (cells) => `<div class="sv-weapon-line has-art">${cells.map(([label, value]) => `<span data-label="${label}"${label === 'Arma' ? ' class="sv-w-name"' : ''}>${value}</span>`).join('')}</div>`;
    // A ilustração vem do catálogo (catId) ou do nome igual ao do livro; arma inventada pelo jogador ganha só um espaço do mesmo tamanho, para os nomes ficarem alinhados
    const nameCell = (art, name) => `${art || '<span class="weapon-art-ph" aria-hidden="true"></span>'}<b>${name}</b>`;
    let wHtml = `<div class="sv-weapon-line header has-art" aria-hidden="true"><span>Arma</span><span>Regular</span><span>Difícil</span><span>Extremo</span><span>Dano</span><span>Alcance</span><span>Ataques</span></div>`;
    wHtml += weaponRow([['Arma', nameCell(unarmedArtSvg(), 'Desarmado')], ['Regular', brawl], ['Difícil', Math.floor(brawl / 2)], ['Extremo', Math.floor(brawl / 5)], ['Dano', '1d3+BD'], ['Alcance', '—'], ['Ataques', 1]]);
    weapons.forEach(w => {
      const artId = weaponArtId(w);
      wHtml += weaponRow([
        ['Arma', nameCell(artId ? weaponArtSvg(artId) : '', esc(w.name || '—'))], ['Regular', esc(w.regular || 0)], ['Difícil', esc(w.dificil || 0)], ['Extremo', esc(w.extremo || 0)],
        ['Dano', esc(w.dano || '—')], ['Alcance', esc(w.alcance || '—')], ['Ataques', esc(w.ataques || 1)],
      ]);
    });
    weaponsTable.innerHTML = wHtml;
  }

export function renderVitalTrack(prefix, current, max) {
    const key = prefix === 'san' ? 'sanidade' : (prefix === 'pv' ? 'pv' : 'pm');
    const label = prefix === 'san' ? 'sanidade' : (prefix === 'pv' ? 'pontos de vida' : 'pontos de magia');
    // Valores vêm do banco: números inteiros, mas sem limite lá. Um 2 bilhões gravado de propósito
    // faria o laço abaixo travar o navegador de quem abrisse a ficha, então o desenho para em 200.
    current = Number.isFinite(Number(current ?? max)) ? Number(current ?? max ?? 0) : 0;
    max = Number.isFinite(Number(max)) ? Math.min(Math.max(Math.trunc(Number(max)), 0), 200) : 0;
    const track = document.getElementById('sv-' + prefix + '-track');
    let cells = '';
    for (let i = 1; i <= max; i++) {
      cells += `<div class="sv-vital-box-cell ${i <= current ? 'filled' : ''}" role="button" aria-label="Definir ${label} como ${i}" onclick="setVitalByClick('${key}', ${i}, ${max})"></div>`;
    }
    track.innerHTML = cells;
    track.classList.toggle('dense', max > 30); // muitos pontos (ex.: Sanidade 65): quadradinhos menores, sem barra de rolagem
    document.getElementById('sv-' + prefix + '-text').textContent = `${current} / ${max}`;

    const box = track.closest('.sv-vital-box');
    box.classList.remove('sv-sanity-critical', 'sv-pv-critical', 'sv-pm-critical');
    const critical = max > 0 && current <= Math.floor(max / 5);
    if (critical) {
      if (prefix === 'san') box.classList.add('sv-sanity-critical');
      if (prefix === 'pv') box.classList.add('sv-pv-critical');
      if (prefix === 'pm') box.classList.add('sv-pm-critical');
    }
  }

export async function setVitalByClick(key, clickedIndex, max) {
    const fieldAtual = key + '_atual';
    const current = sheetStore.svCurrentSheet[fieldAtual] ?? max;
    // Clicar na última célula preenchida desmarca ela; senão marca até o ponto clicado
    const newVal = (clickedIndex === current) ? clickedIndex - 1 : clickedIndex;
    await updateVitalValue(key, newVal);
  }

export async function adjustVital(key, delta) {
    const fieldAtual = key === 'sorte' ? 'sorte' : key + '_atual';
    const fieldMax = key + '_max';
    const current = sheetStore.svCurrentSheet[fieldAtual] ?? sheetStore.svCurrentSheet[fieldMax];
    const max = key === 'sorte' ? 999 : sheetStore.svCurrentSheet[fieldMax];
    const newVal = Math.max(0, Math.min(max, current + delta));
    await updateVitalValue(key, newVal);
  }

export async function updateVitalValue(key, newVal) {
    if (!sheetStore.svCanPlay) { showToast('Só quem joga com este investigador (ou o Guardião) pode alterar a ficha.', 'info'); return; }
    const field = key === 'sorte' ? 'sorte' : key + '_atual';
    sheetStore.svCurrentSheet[field] = newVal;

    if (key === 'sorte') {
      document.getElementById('sv-sorte-text').textContent = newVal;
    } else {
      const prefix = key === 'sanidade' ? 'san' : key;
      renderVitalTrack(prefix, newVal, sheetStore.svCurrentSheet[key + '_max']);
    }

    const { error } = await sb.from('coc_sheets').update({ [field]: newVal, updated_at: new Date().toISOString() }).eq('id', sheetStore.svCurrentSheet.id);
    if (error) showToast(friendlyError(error, 'salvar essa alteração na ficha') + ' O valor mostrado na tela pode estar diferente do salvo.', 'error');
  }

export async function renderViewerPage2(char, sheet) {
    const a = sheet.antecedentes || {};
    const fields = [
      ['Descrição Pessoal', a.descricao_pessoal], ['Características', a.caracteristicas],
      ['Ideologias / Crenças', a.ideologias], ['Ferimentos e Cicatrizes', a.ferimentos_cicatrizes],
      ['Pessoas Significativas', a.pessoas_significativas], ['Fobias e Manias', a.fobias_manias],
      ['Locais Importantes', a.locais_importantes], ['Tomos, Feitiços e Artefatos', a.tomos_artefatos],
      ['Pertences Queridos', a.pertences_queridos], ['Encontros com Entidades Estranhas', a.encontros_estranhos]
    ];
    document.getElementById('sv-ante-display-grid').innerHTML = fields.map(([label, val]) => `
      <div class="sv-ante-box"><label>${label}</label><div class="txt">${esc(val || '—')}</div></div>
    `).join('');

    document.getElementById('sv-equipment-display').textContent = sheet.equipment || '—';
    document.getElementById('sv-backstory-display').textContent = sheet.backstory || '—';

    const d = sheet.dinheiro || {};
    document.getElementById('sv-money-row').innerHTML = `
      <div class="sv-ante-box"><label>Nível de Gastos</label><div class="txt">${esc(d.nivel_gastos || '—')}</div></div>
      <div class="sv-ante-box"><label>Dinheiro</label><div class="txt">${esc(d.dinheiro || '—')}</div></div>
      <div class="sv-ante-box"><label>Patrimônio</label><div class="txt">${esc(d.patrimonio || '—')}</div></div>
    `;

    await renderCompanions(sheetStore.svCurrentCharId);
  }

export async function renderCompanions(charId) {
    const grid = document.getElementById('sv-companions-grid');
    const { data: links, error } = await sb.from('investigator_links').select('*, linked:linked_character_id(id, name, avatar_url)').eq('character_id', charId);

    if (error) {
      grid.innerHTML = '<p class="sv-empty">Não foi possível carregar os companheiros. Feche e abra a ficha para tentar de novo.</p>';
      console.error('[erro] ao carregar companheiros', error);
      return;
    }

    if (!links || links.length === 0) {
      grid.innerHTML = sheetStore.svCanEdit
        ? '<p class="sv-empty">Nenhum companheiro adicionado ainda. Use “Adicionar companheiro” para ligar outro investigador a este.</p>'
        : '<p class="sv-empty">Nenhum companheiro adicionado.</p>';
      return;
    }

    grid.innerHTML = links.map(link => {
      const name = link.linked ? link.linked.name : '(desconhecido)';
      return `
      <div class="sv-companion-card">
        ${sheetStore.svCanEdit ? `<button class="sv-companion-remove" onclick="removeCompanion(${jsArg(link.id)}, ${jsArg(name || '')})" aria-label="Remover ${esc(name || 'companheiro')} dos companheiros" title="Remover companheiro">✕</button>` : ''}
        ${link.linked && link.linked.avatar_url ? `<img src="${esc(safeUrl(link.linked.avatar_url))}" alt="" />` : `<div class="sv-companion-placeholder" aria-hidden="true">👤</div>`}
        <div class="nm">${esc(name || '(sem nome)')}</div>
      </div>
    `;
    }).join('');
  }

export async function openAddCompanionModal() {
    const { data: others, error } = await sb.from('characters').select('id, name').neq('id', sheetStore.svCurrentCharId);
    if (error) { showToast(friendlyError(error, 'listar os investigadores'), 'error'); return; }
    const sel = document.getElementById('companion-select');
    sel.innerHTML = (others || []).map(c => `<option value="${esc(c.id)}">${esc(c.name || '(sem nome)')}</option>`).join('') || '<option value="">Não há outros investigadores para adicionar</option>';
    document.getElementById('add-companion-modal').classList.add('open');
  }

export function closeAddCompanionModal() {
    document.getElementById('add-companion-modal').classList.remove('open');
  }

export async function confirmAddCompanion() {
    const linkedId = document.getElementById('companion-select').value;
    if (!linkedId) { showToast('Não há ninguém para adicionar. Crie outro investigador primeiro.', 'error'); return; }

    const { error } = await sb.from('investigator_links').insert({ character_id: sheetStore.svCurrentCharId, linked_character_id: linkedId });
    if (error) { showToast(friendlyError(error, 'adicionar o companheiro'), 'error'); return; }

    showToast('Companheiro adicionado.', 'success');
    closeAddCompanionModal();
    await renderCompanions(sheetStore.svCurrentCharId);
  }

export async function removeCompanion(linkId, name) {
    // Remover é uma ação que o usuário pode fazer sem querer: pede confirmação antes
    const ok = await confirmDialog({
      title: 'Remover companheiro?',
      text: name ? `“${name}” deixa de aparecer como companheiro desta ficha. O investigador em si não é apagado.` : 'Esse companheiro deixa de aparecer nesta ficha. O investigador em si não é apagado.',
      confirmLabel: 'Remover',
      cancelLabel: 'Manter',
      danger: true,
    });
    if (!ok) return;
    // .select('id') confirma que o banco de fato apagou (sem permissão, o Supabase devolve "sucesso" com 0 linhas)
    const { data: removed, error } = await sb.from('investigator_links').delete().eq('id', linkId).select('id');
    if (error) { showToast(friendlyError(error, 'remover o companheiro'), 'error'); return; }
    if (!removed || !removed.length) { showToast('Não foi possível remover o companheiro: o banco não aceitou a alteração.', 'error'); await renderCompanions(sheetStore.svCurrentCharId); return; }
    showToast('Companheiro removido.', 'success');
    await renderCompanions(sheetStore.svCurrentCharId);
  }

// Chave "canônica" de uma perícia guardada na ficha (as fichas antigas usam ids como luta_briga)
function canonicalKey(k) { const d = skillDef(k); return d ? d.key : k; }

// Perícias que aparecem na ficha: todas as comuns (valor guardado ou base) + as especializações que a pessoa tem.
// Lutar (Briga) e Armas de Fogo (Pistolas, Rifles/Espingardas) aparecem sempre, como na ficha impressa.
export function sheetSkillRows(sheet) {
  const attrs = { destreza: sheet.destreza, educacao: sheet.educacao };
  const stored = {};
  Object.entries(sheet.skills || {}).forEach(([k, v]) => { stored[canonicalKey(k)] = v; });
  const era = (sheet.raw_skill_allocation && sheet.raw_skill_allocation.era) || '1920s';
  const keys = new Set();
  SIMPLE_SKILLS.forEach(s => { if (s.era && s.era !== era && stored[s.id] === undefined) return; if (s.uncommon && stored[s.id] === undefined) return; keys.add(s.id); });
  ['lutar::Briga', 'armas_de_fogo::Pistolas', 'armas_de_fogo::Rifles/Espingardas'].forEach(k => keys.add(k));
  Object.keys(stored).forEach(k => keys.add(k));

  const rows = [];
  keys.forEach(key => {
    const def = skillDef(key);
    if (def && def.needsSpec && stored[key] === undefined) return;
    let total = stored[key];
    if (key === 'credito') total = stored.credito ?? sheet.nivel_credito ?? 0;
    if (total === undefined || total === null) total = skillBaseValue(def, attrs);
    rows.push({ key, name: def ? def.name : skillName(key), total: Number(total) || 0 });
  });
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function checkedKeys(sheet) {
  return (sheet.checked_skills || []).map(canonicalKey);
}

export async function toggleSkillChecked(skillKeyValue) {
    if (!sheetStore.svCanPlay) { showToast('Só quem joga com este investigador (ou o Guardião) pode marcar perícias.', 'info'); return; }
    const sheet = sheetStore.svCurrentSheet;
    const before = (sheet.checked_skills || []).slice();
    const keys = checkedKeys(sheet);
    const idx = keys.indexOf(skillKeyValue);
    if (idx >= 0) keys.splice(idx, 1); else keys.push(skillKeyValue);

    sheet.checked_skills = keys;
    const { error } = await sb.from('coc_sheets').update({ checked_skills: keys }).eq('id', sheet.id);
    if (error) {
      // Desfaz a marcação na tela para não mostrar algo que não foi salvo
      sheet.checked_skills = before;
      showToast(friendlyError(error, 'marcar a perícia'), 'error');
      return;
    }
    renderViewerPage1(sheetStore.svCurrentChar, sheet);
  }

export function rollSkillTest(skillName, target) {
    if (rollToastBusy) return;   // os dados ainda estão caindo: o clique espera, para nenhuma rolagem ser registrada sem aparecer
    const roll = rollD100();
    const result = skillTestOutcome(roll, target);
    showRollResult(skillName, roll, target, result.label, result.cls);
    registrarRolagem({ origem: 'pericia', titulo: skillName, meta: target, resultado: roll, texto: result.label, nivel: result.cls });
  }

// O aviso do teste monta sua estrutura uma vez só; cada rolagem só troca os textos e joga os dados (um d10 de dezenas e um de unidades)
let rollToastStage = null;
let rollToastToken = 0; // cada rolagem tem o seu número, para uma jogada antiga não mostrar resultado por cima da nova
let rollToastBusy = false; // true enquanto os dados do aviso estão caindo
const NBSP = String.fromCharCode(160);

function ensureRollToast(toast) {
    if (toast.dataset.ready) return;
    toast.dataset.ready = '1';
    // O aviso é só visual (aria-hidden no index.html); o leitor de tela recebe o resultado uma vez só, em #roll-live, quando os dados pousam
    toast.innerHTML = `
      <div class="roll-toast-skill"></div>
      <canvas class="roll-toast-stage" aria-hidden="true"></canvas>
      <div class="roll-toast-number"></div>
      <div class="roll-toast-result"></div>
    `;
    rollToastStage = createDiceStage(toast.querySelector('.roll-toast-stage'));
  }

export function showRollResult(skillName, roll, target, resultLabel, resultClass) {
    const toast = document.getElementById('roll-toast');
    ensureRollToast(toast);
    const token = ++rollToastToken;
    const number = toast.querySelector('.roll-toast-number');
    const result = toast.querySelector('.roll-toast-result');
    const live = document.getElementById('roll-live');
    toast.querySelector('.roll-toast-skill').innerHTML = `${esc(skillName)} <span class="roll-toast-target">(meta ${target}%)</span>`;
    number.classList.remove('pop');
    clearTimeout(window._rollToastTimer);
    if (live) live.textContent = '';
    // Tocar no aviso fecha na hora, mesmo no meio da jogada
    toast.onclick = () => {
      rollToastToken += 1;
      rollToastBusy = false;
      rollToastStage.stop();
      toast.classList.remove('show');
      clearTimeout(window._rollToastTimer);
    };

    // O número vem do sorteio de verdade (rollD100); os dados só caem nele. Ele aparece quando eles pousam.
    const reveal = () => {
      rollToastBusy = false;
      toast.className = 'roll-toast show ' + resultClass;
      number.textContent = roll;
      result.textContent = resultLabel;
      if (live) live.textContent = `${skillName}, meta ${target}%: resultado ${roll}. ${resultLabel}.`;
      clearTimeout(window._rollToastTimer);
      window._rollToastTimer = setTimeout(() => { toast.classList.remove('show'); }, 6000);
    };

    const specs = specsForRoll(100, roll);
    const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) {
      rollToastStage.show(specs);
      reveal();
      return;
    }
    toast.className = 'roll-toast show rolling ' + resultClass;
    // Texto de reserva, escondido pelo CSS (.rolling): guarda o espaço para o aviso não crescer quando o resultado aparece
    number.textContent = '00';
    result.textContent = NBSP;
    rollToastBusy = true;
    rollToastStage.roll(specs).then((finished) => {
      if (!finished || token !== rollToastToken) return;
      reveal();
      void number.offsetWidth; // reinicia a animação do número
      number.classList.add('pop');
    });
  }
