import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { showToast, esc, safeUrl, jsArg, friendlyError, emptyState, checkFile, safeFileExt } from '../lib/utils.js';
import { runBusy, setFieldError, clearFieldError, confirmDialog } from '../lib/ux.js';
import { loadNotes } from '../notes/notes.js';
import { fetchCharIdsWithSheet } from '../sheet/sheetViewer.js';

let editCampaignId = null;

let editCampaignCoverFile = null;

let rosterNames = {}; // id do investigador -> nome, para a confirmação de "Tirar da campanha"



export async function loadCampaigns() {
    const { data } = await sb.from('campaigns').select('*').order('created_at', { ascending: true });
    store.allCampaigns = data || [];
  }

export function populateCharCampaignSelect(selectedId) {
    const sel = document.getElementById('char-campaign');
    sel.innerHTML = '<option value="">Sem campanha</option>' +
      store.allCampaigns.map(c => `<option value="${esc(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  }

export async function createCampaign() {
    const nameEl = document.getElementById('new-campaign-name');
    const name = nameEl.value.trim();
    const desc = document.getElementById('new-campaign-desc').value.trim();
    clearFieldError(nameEl);
    if (!name) { setFieldError(nameEl, 'Dê um nome à campanha.', 'new-campaign-error'); nameEl.focus(); return; }

    await runBusy(document.getElementById('new-campaign-btn'), 'Criando…', async () => {
      const { error } = await sb.from('campaigns').insert({ name, description: desc, created_by: store.currentUser.id });
      if (error) { showToast(friendlyError(error, 'criar a campanha'), 'error'); return; }

      nameEl.value = '';
      document.getElementById('new-campaign-desc').value = '';
      showToast(`Campanha “${name}” criada.`, 'success');
      await loadCampaigns();
      loadGuardianPanel();
    });
  }

export function openEditCampaignModal(campaignId) {
    const camp = store.allCampaigns.find(c => c.id === campaignId);
    if (!camp) return;

    editCampaignId = campaignId;
    editCampaignCoverFile = null;

    const nameEl = document.getElementById('edit-campaign-name');
    clearFieldError(nameEl);
    nameEl.value = camp.name || '';
    document.getElementById('edit-campaign-desc').value = camp.description || '';

    const preview = document.getElementById('edit-campaign-cover-preview');
    if (camp.cover_url) {
      preview.style.backgroundImage = `url('${safeUrl(camp.cover_url)}')`;
    } else {
      preview.style.backgroundImage = 'none';
    }

    document.getElementById('edit-campaign-modal').classList.add('open');
  }

// Atalho do botão "Editar campanha" da página da campanha (só o Guardião o vê; o banco confere de novo)
export function editCurrentCampaign() {
    if (!store.isGuardian || !store.currentCampaignId) return;
    openEditCampaignModal(store.currentCampaignId);
  }

// Do botão "Nova campanha" da lista de campanhas: o formulário fica no Painel do Guardião
export function goNewCampaign() {
    if (!store.isGuardian) return;
    window.showPage('guardian');
    const name = document.getElementById('new-campaign-name');
    if (name) { name.scrollIntoView({ block: 'center' }); name.focus({ preventScroll: true }); }
  }

export function closeEditCampaignModal() {
    document.getElementById('edit-campaign-modal').classList.remove('open');
    editCampaignId = null;
  }

export function handleEditCampaignCoverChange(event) {
    const file = event.target.files[0];
    if (!file) return;
    const problem = checkFile(file, { kind: 'image', maxMB: 5 });
    if (problem) { event.target.value = ''; showToast(problem, 'error'); return; }
    editCampaignCoverFile = file;
    const reader = new FileReader();
    reader.onload = (ev) => {
      document.getElementById('edit-campaign-cover-preview').style.backgroundImage = `url('${ev.target.result}')`;
    };
    reader.readAsDataURL(file);
  }

export async function saveEditCampaign() {
    if (!editCampaignId) return;

    const nameEl = document.getElementById('edit-campaign-name');
    const name = nameEl.value.trim();
    const desc = document.getElementById('edit-campaign-desc').value.trim();
    clearFieldError(nameEl);
    if (!name) { setFieldError(nameEl, 'Dê um nome à campanha.', 'edit-campaign-error'); nameEl.focus(); return; }

    await runBusy(document.getElementById('edit-campaign-save-btn'), 'Salvando…', async () => {
      let coverUrl = null;
      if (editCampaignCoverFile) {
        const ext = safeFileExt(editCampaignCoverFile);
        const path = `${store.currentUser.id}/campaign-covers/${editCampaignId}.${ext}`;
        const { error: uploadError } = await sb.storage.from('characters').upload(path, editCampaignCoverFile, { upsert: true });
        if (uploadError) { showToast(friendlyError(uploadError, 'enviar a capa'), 'error'); return; }
        const { data: urlData } = sb.storage.from('characters').getPublicUrl(path);
        coverUrl = urlData.publicUrl + '?t=' + Date.now();
      }

      const payload = { name, description: desc };
      if (coverUrl) payload.cover_url = coverUrl;

      // .select('id') confirma que o banco de fato mexeu na linha (sem permissão, o Supabase devolve "sucesso" com 0 linhas)
      const { data: saved, error } = await sb.from('campaigns').update(payload).eq('id', editCampaignId).select('id');
      if (error) { showToast(friendlyError(error, 'salvar a campanha'), 'error'); return; }
      if (!saved || !saved.length) { showToast('Não foi possível salvar a campanha: o banco não aceitou a alteração.', 'error'); return; }

      const savedId = editCampaignId;
      showToast('Campanha atualizada.', 'success');
      closeEditCampaignModal();
      await loadCampaigns();
      if (store.currentCampaignId === savedId) paintCampaignHeader(); // a página da campanha está aberta: atualiza título, descrição e capa
      const guardianPage = document.getElementById('page-guardian');
      if (guardianPage && guardianPage.classList.contains('active')) loadGuardianPanel();
    });
  }

export async function renderCampaignsList() {
    await loadCampaigns();
    const grid = document.getElementById('campaigns-grid');
    document.getElementById('campaigns-guardian-tools').classList.toggle('hidden', !store.isGuardian);

    if (!store.allCampaigns.length) {
      grid.innerHTML = emptyState('Ainda não há campanhas', store.isGuardian ? 'Crie a primeira no Painel do Guardião.' : 'Quando o Guardião criar uma, ela aparece aqui.');
      return;
    }

    const { data: chars } = await sb.from('characters').select('campaign_id');
    const counts = {};
    (chars || []).forEach(c => { if (c.campaign_id) counts[c.campaign_id] = (counts[c.campaign_id] || 0) + 1; });

    grid.innerHTML = store.allCampaigns.map(camp => {
      const bannerStyle = camp.cover_url ? `style="background-image:url('${esc(safeUrl(camp.cover_url))}'); background-size:cover; background-position:center;"` : '';
      const n = counts[camp.id] || 0;
      return `
      <div class="campaign-tile" onclick="openCampaignDetail(${jsArg(camp.id)})" aria-label="Abrir a campanha ${esc(camp.name)}">
        <div class="campaign-tile-banner" ${bannerStyle}>
          ${camp.cover_url ? '' : '<span aria-hidden="true">🦑</span>'}
          <span class="campaign-tile-count">${n} investigador${n === 1 ? '' : 'es'}</span>
        </div>
        <div class="campaign-tile-body">
          <div class="campaign-tile-name">${esc(camp.name)}</div>
          <div class="campaign-tile-desc">${esc(camp.description || '')}</div>
        </div>
      </div>
    `;
    }).join('');
  }

// Título, descrição, capa e ferramentas do Guardião no topo da página da campanha aberta
function paintCampaignHeader() {
    const camp = store.allCampaigns.find(c => c.id === store.currentCampaignId);
    document.getElementById('campaign-detail-title').textContent = camp ? camp.name : '—';
    document.getElementById('campaign-detail-desc').textContent = camp ? (camp.description || '') : '';
    document.title = (camp ? camp.name : 'Campanha') + ' · O Arquivo de Londres';

    const banner = document.getElementById('campaign-detail-banner');
    if (camp && camp.cover_url) {
      banner.style.backgroundImage = `url('${safeUrl(camp.cover_url)}')`;
      banner.textContent = '';
    } else {
      banner.style.backgroundImage = 'none';
      banner.textContent = '🦑';
    }

    document.getElementById('campaign-detail-tools').classList.toggle('hidden', !store.isGuardian);
  }

export function openCampaignDetail(campaignId) {
    store.currentCampaignId = campaignId;
    paintCampaignHeader();

    const noteSearch = document.getElementById('note-search');
    if (noteSearch) noteSearch.value = '';
    document.getElementById('campaigns-list-view').classList.add('hidden');
    document.getElementById('campaign-detail-view').classList.remove('hidden');
    window.scrollTo({ top: 0 });
    loadCampaignRoster();
    loadNotes();
  }

export function closeCampaignDetail() {
    store.currentCampaignId = null;
    document.title = 'Campanhas · O Arquivo de Londres';
    document.getElementById('campaign-detail-view').classList.add('hidden');
    document.getElementById('campaigns-list-view').classList.remove('hidden');
    renderCampaignsList();
  }

export async function loadCampaignRoster() {
    const campaignId = store.currentCampaignId;
    const roster = document.getElementById('campaign-roster');

    if (!campaignId) { roster.innerHTML = ''; return; }

    const { data } = await sb.from('characters').select('id, name, occupation, avatar_url, user_id').eq('campaign_id', campaignId);

    if (!data || data.length === 0) {
      rosterNames = {};
      roster.innerHTML = emptyState('Nenhum investigador nesta campanha ainda', store.isGuardian
        ? 'Para trazer um investigador, use o seletor de campanha no cartão dele, no Painel do Guardião.'
        : 'Abra um investigador seu e escolha esta campanha no campo “Campanha”.');
      return;
    }
    rosterNames = {};
    data.forEach(c => { rosterNames[c.id] = c.name || 'este investigador'; });

    const userIds = [...new Set(data.map(c => c.user_id).filter(Boolean))];
    let profilesById = {};
    if (userIds.length) {
      const { data: profs } = await sb.from('profiles').select('user_id, nickname, display_name').in('user_id', userIds);
      (profs || []).forEach(p => { profilesById[p.user_id] = p; });
    }

    // O Guardião ganha um botão para abrir a ficha direto; para os outros, tocar no cartão continua abrindo o perfil
    const withSheet = store.isGuardian ? await fetchCharIdsWithSheet(data.map(c => c.id)) : new Set();

    roster.innerHTML = data.map(c => {
      const prof = profilesById[c.user_id];
      const playerTag = prof && prof.nickname ? `@${prof.nickname}` : (prof && prof.display_name ? prof.display_name : '');
      const charName = c.name || 'este investigador';
      const actions = store.isGuardian ? `
        <div class="roster-card-actions">${withSheet.has(c.id)
          ? `<button type="button" class="btn-small primary-small" onclick="openSheetViewer(${jsArg(c.id)})" aria-label="Abrir a ficha de ${esc(charName)}">Abrir ficha</button>`
          : '<span class="guardian-nosheet">Sem ficha digital</span>'}
          <button type="button" class="btn-small" onclick="removeFromCampaign(${jsArg(c.id)})" aria-label="Tirar ${esc(charName)} desta campanha">Tirar da campanha</button>
        </div>` : '';
      return `
      <div class="roster-card">
        <div class="roster-card-main" onclick="openPublicProfile(${jsArg(c.user_id)})" aria-label="Ver o perfil de quem joga com ${esc(charName)}">
          ${c.avatar_url ? `<img class="roster-card-img" src="${esc(safeUrl(c.avatar_url))}" alt="" />` : `<div class="roster-card-img-placeholder" aria-hidden="true">👤</div>`}
          <div class="roster-card-body">
            <div class="roster-card-name">${esc(c.name || '(sem nome)')}</div>
            <div class="roster-card-occupation">${esc(c.occupation || '—')}</div>
            ${playerTag ? `<div class="roster-card-player">jogado por ${esc(playerTag)}</div>` : ''}
          </div>
        </div>${actions}
      </div>
    `;
    }).join('');
  }

// O Guardião tira um investigador desta campanha. O investigador e a ficha continuam com o jogador; só deixam de estar na campanha.
export async function removeFromCampaign(charId) {
    const campaignId = store.currentCampaignId;
    if (!store.isGuardian || !campaignId) return;
    const camp = store.allCampaigns.find(c => c.id === campaignId);
    const charName = rosterNames[charId] || 'este investigador';
    const ok = await confirmDialog({
      title: `Tirar ${charName} da campanha?`,
      text: `${charName} deixa de aparecer em “${camp ? camp.name : 'esta campanha'}”, mas continua existindo com a ficha e o jogador. Você pode trazê-lo de volta depois pelo Painel do Guardião.`,
      confirmLabel: 'Sim, tirar da campanha',
      cancelLabel: 'Não, voltar',
      danger: true,
    });
    if (!ok) return;
    // .select('id') confirma que a linha mudou (sem permissão, o Supabase devolve "sucesso" com 0 linhas)
    const { data, error } = await sb.from('characters').update({ campaign_id: null }).eq('id', charId).eq('campaign_id', campaignId).select('id');
    if (error) { showToast(friendlyError(error, 'tirar o investigador da campanha'), 'error'); return; }
    if (!data || !data.length) {
      showToast('Não foi possível tirar o investigador: ele já não está nesta campanha ou o banco não permitiu. Atualizei a lista.', 'error');
    } else {
      showToast(`${charName} saiu da campanha.`, 'success');
    }
    loadCampaignRoster();
  }
