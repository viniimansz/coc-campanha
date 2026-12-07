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

    profiles.forEach(p => profileCache.set(p.user_id, p));   // o perfil abre na hora com isto (ver openPublicProfile)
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

// ---------- Perfil de um jogador ----------
// Abrir um perfil fazia até 3 consultas ao banco em fila (perfil, investigadores, fichas) e a janela só aparecia depois da última:
// com 0,3 a 0,9 s por consulta eram 1 a 3 s olhando para nada. Agora a janela abre na hora, com o que a grade de Jogadores já leu,
// e o perfil e os investigadores (com a ficha digital incorporada) vêm numa rodada só.
const profileCache = new Map();   // user_id -> perfil, preenchido pela grade de Jogadores
let profileOpenSeq = 0;           // cada abertura ou fechamento soma 1: a resposta atrasada de uma abertura antiga é descartada

const CHAR_COLS = 'id, name, occupation, avatar_url, campaign_id';
const PROFILE_FIELDS = ['display_name', 'nickname', 'bio', 'avatar_url', 'cover_url'];

// Investigadores de um jogador. O Guardião vê, em cada um, o botão que abre a ficha digital direto: pede junto, pela relação
// coc_sheets (chave estrangeira única), numa consulta só. Se o banco não aceitar a relação, cai para o jeito antigo (duas consultas).
async function fetchProfileChars(userId) {
    if (!store.isGuardian) {
      const { data } = await sb.from('characters').select(CHAR_COLS).eq('user_id', userId);
      return { chars: data || [], withSheet: new Set() };
    }
    const { data, error } = await sb.from('characters').select(CHAR_COLS + ', coc_sheets(character_id)').eq('user_id', userId);
    if (!error && Array.isArray(data)) {
      const hasSheet = (c) => (Array.isArray(c.coc_sheets) ? c.coc_sheets.length > 0 : !!c.coc_sheets);
      return { chars: data, withSheet: new Set(data.filter(hasSheet).map(c => c.id)) };
    }
    const { data: plain } = await sb.from('characters').select(CHAR_COLS).eq('user_id', userId);
    const chars = plain || [];
    return { chars, withSheet: await fetchCharIdsWithSheet(chars.map(c => c.id)) };
  }

function profileRosterHtml(chars, withSheet) {
    if (!chars || chars.length === 0) return '';
    return `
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

const PROFILE_LOADING_ROSTER = '<p class="pp-bio pp-bio-empty" role="status">Carregando os investigadores…</p>';

function profileBodyHtml(p, rosterHtml) {
    const avatarUrl = p.avatar_url || defaultAvatarSvg();
    const coverHtml = p.cover_url
      ? `<img class="pp-cover" src="${esc(safeUrl(p.cover_url))}" alt="" />`
      : `<div class="pp-cover pp-cover-empty"></div>`;
    return `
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
        <div id="pp-roster">${rosterHtml}</div>
      </div>
    `;
  }

export async function openPublicProfile(userId) {
    const seq = ++profileOpenSeq;
    const modal = document.getElementById('player-modal');
    const box = modal.querySelector('.modal');
    const content = document.getElementById('modal-content');
    const setLabel = (p) => box.setAttribute('aria-label', 'Perfil de ' + (p.display_name || 'jogador'));

    // A janela abre já: com o cabeçalho que a grade de Jogadores leu, ou só com o aviso quando o perfil vem de outro lugar (campanha)
    const cached = profileCache.get(userId);
    document.getElementById('modal-player-name').textContent = '';
    box.classList.add('modal--profile');
    setLabel(cached || {});
    content.innerHTML = cached
      ? profileBodyHtml(cached, PROFILE_LOADING_ROSTER)
      : '<div class="modal-body-inner"><p class="pp-bio pp-bio-empty" role="status">Carregando o perfil…</p></div>';
    modal.classList.add('open');

    // Perfil e investigadores saem juntos
    let prof, found;
    try {
      [prof, found] = await Promise.all([
        sb.from('profiles').select('*').eq('user_id', userId).maybeSingle(),
        fetchProfileChars(userId),
      ]);
    } catch (err) {
      if (seq !== profileOpenSeq) return;
      content.innerHTML = '<div class="modal-body-inner">' + emptyState('Não foi possível carregar o perfil', friendlyError(err, 'carregar o perfil')) + '</div>';
      return;
    }
    if (seq !== profileOpenSeq) return;   // fechou a janela, ou abriu outro perfil, enquanto o banco respondia

    if (prof.error && !cached) {
      content.innerHTML = '<div class="modal-body-inner">' + emptyState('Não foi possível carregar o perfil', friendlyError(prof.error, 'carregar o perfil')) + '</div>';
      return;
    }
    const p = prof.data || cached || {};
    if (prof.data) profileCache.set(userId, prof.data);
    const rosterHtml = profileRosterHtml(found.chars, found.withSheet);

    // Se o cabeçalho que já está na tela é igual ao do banco, só preenche os investigadores (sem refazer a foto e a capa)
    const sameHead = cached && PROFILE_FIELDS.every(f => (cached[f] || '') === (p[f] || ''));
    if (sameHead) document.getElementById('pp-roster').innerHTML = rosterHtml;
    else { setLabel(p); content.innerHTML = profileBodyHtml(p, rosterHtml); }
  }

// Fecha a janela do perfil de um jogador (o botão ✕ do index.html e o Esc do ux.js chamam este nome).
// Vive aqui, e não no guardian.js, porque a página Jogadores é de todos e o guardian.js só é baixado sob demanda.
export function closeModal() {
    profileOpenSeq++;   // uma resposta do banco que ainda esteja a caminho não deve mexer em nada
    document.getElementById('player-modal').classList.remove('open');
  }
