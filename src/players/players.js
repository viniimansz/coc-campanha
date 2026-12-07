import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { defaultAvatarSvg, esc, safeUrl, jsArg, friendlyError, emptyState } from '../lib/utils.js';
import { fetchCharIdsWithSheet } from '../sheet/sheetIds.js';

export async function loadPlayersGrid() {
    const grid = document.getElementById('players-grid');
    const { data: profiles, error } = await sb.from('profiles').select('*').order('display_name', { ascending: true });

    if (error) {
      grid.innerHTML = emptyState('Não foi possível carregar os jogadores', friendlyError(error, 'carregar os jogadores'),
        '<button class="btn-small primary-small" onclick="loadPlayersGrid()">Tentar de novo</button>');
      return;
    }

    if (!profiles || profiles.length === 0) {
      grid.innerHTML = emptyState('Ainda não há jogadores', 'Quando alguém criar uma conta, aparece aqui.');
      return;
    }

    grid.innerHTML = profiles.map(p => {
      const avatarUrl = p.avatar_url || defaultAvatarSvg();
      const coverStyle = p.cover_url ? `background-image:url('${esc(safeUrl(p.cover_url))}'); background-size:cover; background-position:center;` : '';
      const nick = p.nickname ? '@' + p.nickname.replace(/^@/, '') : '';
      return `
        <div class="player-tile" onclick="openPublicProfile(${jsArg(p.user_id)})" data-search="${esc((p.display_name || '') + ' ' + nick)}" aria-label="Ver o perfil de ${esc(p.display_name || 'jogador sem nome')}">
          <div class="player-tile-cover" style="${coverStyle}"></div>
          <img class="player-tile-avatar" src="${esc(safeUrl(avatarUrl))}" alt="" />
          <div class="player-tile-body">
            <div class="player-tile-name">${esc(p.display_name || '(sem nome)')}</div>
            ${nick ? `<div class="player-tile-nick">${esc(nick)}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

export async function openPublicProfile(userId) {
    const { data } = await sb.from('profiles').select('*').eq('user_id', userId).maybeSingle();
    const p = data || {};

    const { data: chars } = await sb.from('characters').select('id, name, occupation, avatar_url, campaign_id').eq('user_id', userId);
    // O Guardião vê, em cada investigador do perfil, o botão que abre a ficha digital direto
    const withSheet = store.isGuardian ? await fetchCharIdsWithSheet((chars || []).map(c => c.id)) : new Set();

    document.getElementById('modal-player-name').textContent = '';
    document.querySelector('#player-modal .modal').classList.add('modal--profile');
    document.getElementById('player-modal').querySelector('.modal').setAttribute('aria-label', 'Perfil de ' + (p.display_name || 'jogador'));

    const avatarUrl = p.avatar_url || defaultAvatarSvg();
    const coverHtml = p.cover_url
      ? `<img class="pp-cover" src="${esc(safeUrl(p.cover_url))}" alt="" />`
      : `<div class="pp-cover pp-cover-empty"></div>`;

    let charsHtml = '';
    if (chars && chars.length > 0) {
      charsHtml = `
        <h3 class="profile-section-title">Investigadores</h3>
        <div class="campaign-roster">
          ${chars.map(c => `
            <div class="roster-card">
              ${c.avatar_url ? `<img class="roster-card-img" src="${esc(safeUrl(c.avatar_url))}" alt="" />` : `<div class="roster-card-img-placeholder" aria-hidden="true">👤</div>`}
              <div class="roster-card-body">
                <div class="roster-card-name">${esc(c.name || '(sem nome)')}</div>
                <div class="roster-card-occupation">${esc(c.occupation || '—')}</div>
              </div>
              ${store.isGuardian ? `<div class="roster-card-actions">${withSheet.has(c.id)
                ? `<button type="button" class="btn-small primary-small" onclick="openSheetViewer(${jsArg(c.id)})" aria-label="Abrir a ficha de ${esc(c.name || 'este investigador')}">Abrir ficha</button>`
                : '<span class="guardian-nosheet">Sem ficha digital</span>'}</div>` : ''}
            </div>
          `).join('')}
        </div>
      `;
    }

    document.getElementById('modal-content').innerHTML = `
      ${coverHtml}
      <div class="modal-body-inner">
        <div class="pp-head">
          <img class="pp-avatar" src="${esc(safeUrl(avatarUrl))}" alt="" />
          <div>
            <div class="pp-name">${esc(p.display_name || '(sem nome)')}</div>
            ${p.nickname ? `<div class="pp-nick">@${esc(p.nickname.replace(/^@/, ''))}</div>` : ''}
          </div>
        </div>
        ${p.bio ? `<p class="pp-bio">${esc(p.bio)}</p>` : '<p class="pp-bio pp-bio-empty">Este jogador ainda não escreveu nada sobre si.</p>'}
        ${charsHtml}
      </div>
    `;
    document.getElementById('player-modal').classList.add('open');
  }

// Fecha a janela do perfil de um jogador (o botão ✕ do index.html e o Esc do ux.js chamam este nome).
// Vive aqui, e não no guardian.js, porque a página Jogadores é de todos e o guardian.js só é baixado sob demanda.
export function closeModal() { document.getElementById('player-modal').classList.remove('open'); }
