import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { loadCampaigns } from '../campaigns/campaigns.js';
import { showToast, esc, safeUrl, jsArg, friendlyError, emptyState } from '../lib/utils.js';
import { fetchCharIdsWithSheet } from '../sheet/sheetViewer.js';

let guardianProfilesById = {};
let guardianSheetCharIds = new Set(); // investigadores que já têm ficha digital



export async function loadGuardianPanel() {
    await loadCampaigns();
    const { data: chars, error } = await sb.from('characters').select('*');
    const container = document.getElementById('guardian-campaigns');

    if (error) {
      container.innerHTML = emptyState('Não foi possível carregar o painel', friendlyError(error, 'carregar o painel'),
        '<button class="btn-small primary-small" onclick="loadGuardianPanel()">Tentar de novo</button>');
      return;
    }

    const userIds = [...new Set((chars || []).map(c => c.user_id).filter(Boolean))];
    guardianProfilesById = {};
    if (userIds.length) {
      const { data: profs } = await sb.from('profiles').select('user_id, nickname, display_name').in('user_id', userIds);
      (profs || []).forEach(p => { guardianProfilesById[p.user_id] = p; });
    }
    guardianSheetCharIds = await fetchCharIdsWithSheet((chars || []).map(c => c.id));

    if (!store.allCampaigns.length) {
      container.innerHTML = emptyState('Nenhuma campanha criada ainda', 'Use o formulário acima para criar a primeira.');
      return;
    }

    let html = '';
    store.allCampaigns.forEach(camp => {
      const campChars = (chars || []).filter(c => c.campaign_id === camp.id);
      html += `
        <div class="guardian-section-title guardian-section-row">
          <span>${esc(camp.name)} <span class="guardian-count">(${campChars.length} investigador${campChars.length === 1 ? '' : 'es'})</span></span>
          <button class="btn-small" onclick="openEditCampaignModal(${jsArg(camp.id)})">Editar campanha</button>
        </div>
        <div class="guardian-grid">
      `;
      if (campChars.length === 0) {
        html += emptyState('Nenhum investigador nesta campanha', 'Use o seletor de campanha em um investigador abaixo para trazê-lo para cá.');
      } else {
        html += campChars.map(c => playerCardHtml(c)).join('');
      }
      html += '</div>';
    });

    const unassigned = (chars || []).filter(c => !c.campaign_id);
    if (unassigned.length > 0) {
      html += `
        <div class="guardian-section-title">Sem campanha <span class="guardian-count">(${unassigned.length})</span></div>
        <div class="guardian-grid">
          ${unassigned.map(c => playerCardHtml(c)).join('')}
        </div>
      `;
    }

    container.innerHTML = html;
  }

// Botões de ficha de um investigador: a ficha digital (do próprio site) e/ou o PDF enviado pelo jogador
function guardianSheetActions(c) {
    const digital = guardianSheetCharIds.has(c.id);
    const parts = [];
    if (digital) parts.push(`<button class="btn-small primary-small" onclick="openSheetViewer(${jsArg(c.id)})" aria-label="Abrir a ficha digital de ${esc(c.name || 'investigador sem nome')}">Abrir ficha digital</button>`);
    if (c.ficha_url) parts.push(`<button class="btn-small ${digital ? '' : 'primary-small'}" onclick="window.open(${jsArg(safeUrl(c.ficha_url))}, '_blank', 'noopener')">Ver ficha em PDF</button>`);
    return parts.join('') || '<span class="guardian-nosheet">Sem ficha ainda</span>';
  }

export function playerCardHtml(c) {
    const prof = guardianProfilesById[c.user_id];
    const playerLabel = prof && prof.display_name
      ? (prof.nickname ? `${prof.display_name} (@${prof.nickname})` : prof.display_name)
      : (c.user_email ? c.user_email.split('@')[0] : 'jogador desconhecido');
    const campaignOptions = ['<option value="">Sem campanha</option>']
      .concat(store.allCampaigns.map(camp => `<option value="${esc(camp.id)}" ${camp.id === c.campaign_id ? 'selected' : ''}>${esc(camp.name)}</option>`))
      .join('');
    return `
      <div class="player-card" data-search="${esc((c.name || '') + ' ' + playerLabel + ' ' + (c.occupation || ''))}">
        <div onclick="openPlayerModal(${jsArg(c)})" aria-label="Ver os dados de ${esc(c.name || 'investigador sem nome')}">
          ${c.avatar_url ? `<img class="player-card-img" src="${esc(safeUrl(c.avatar_url))}" alt="" />` : `<div class="player-card-img-placeholder" aria-hidden="true">👤</div>`}
        </div>
        <div class="player-card-body">
          <div class="player-card-owner">Jogador: ${esc(playerLabel)}</div>
          <div class="player-card-name">${esc(c.name || '(sem nome)')}</div>
          <div class="player-card-occupation">${esc(c.occupation || '—')}</div>
          <label class="visually-hidden" for="assign-${esc(c.id)}">Campanha de ${esc(c.name || 'investigador')}</label>
          <select id="assign-${esc(c.id)}" class="player-card-campaign-select" onchange="assignToCampaign(${jsArg(c.id)}, this.value)">
            ${campaignOptions}
          </select>
          <div class="player-card-actions">
            ${guardianSheetActions(c)}
          </div>
        </div>
      </div>
    `;
  }

export async function assignToCampaign(charId, campaignId) {
    const camp = store.allCampaigns.find(c => c.id === campaignId);
    const { error } = await sb.from('characters').update({ campaign_id: campaignId || null }).eq('id', charId);
    if (error) { showToast(friendlyError(error, 'mover o investigador'), 'error'); loadGuardianPanel(); return; }
    showToast(camp ? `Investigador movido para “${camp.name}”.` : 'Investigador tirado da campanha.', 'success');
    loadGuardianPanel();
  }

export function openPlayerModal(char) {
    document.querySelector('#player-modal .modal').classList.remove('modal--profile');
    document.getElementById('modal-player-name').textContent = char.name || 'Investigador';
    const rows = [
      ['E-mail', char.user_email], ['Ocupação', char.occupation], ['Idade', char.age],
      ['Gênero', char.gender], ['Naturalidade', char.birthplace], ['Residência', char.residence],
    ];
    document.getElementById('modal-content').innerHTML = `
      <dl class="detail-list">
        ${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`).join('')}
      </dl>
      ${guardianSheetCharIds.has(char.id) || char.ficha_url ? `<div class="detail-actions player-card-actions">
        ${guardianSheetCharIds.has(char.id) ? `<button class="btn-small primary-small" onclick="openSheetViewer(${jsArg(char.id)})">Abrir ficha digital</button>` : ''}
        ${char.ficha_url ? `<button class="btn-small ${guardianSheetCharIds.has(char.id) ? '' : 'primary-small'}" onclick="window.open(${jsArg(safeUrl(char.ficha_url))}, '_blank', 'noopener')">Abrir ficha em PDF</button>` : ''}
      </div>` : ''}
    `;
    document.getElementById('player-modal').classList.add('open');
  }

export function closeModal() { document.getElementById('player-modal').classList.remove('open'); }
