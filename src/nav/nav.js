import { closeCharEditor, loadMyCharacters } from '../characters/characters.js';
import { loadProfile } from '../profile/profile.js';
import { renderCampaignsList } from '../campaigns/campaigns.js';
import { loadPlayersGrid } from '../players/players.js';

const PAGE_TITLES = {
  profile: 'Perfil', character: 'Investigadores', notes: 'Campanhas',
  players: 'Jogadores', guardian: 'Painel do Guardião',
};

export function toggleMobileMenu() {
    const menu = document.getElementById('mobile-menu');
    const open = menu.classList.toggle('open');
    const btn = document.getElementById('hamburger');
    if (btn) {
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
    }
  }

// Marca o botão da página atual para leitores de tela e para o destaque visual.
function markCurrent(name, btn, fromMobile) {
    document.querySelectorAll('.nav-btn, .nav-profile-btn').forEach(b => { b.classList.remove('active'); b.removeAttribute('aria-current'); });
    const desktop = document.getElementById('nav-' + name);
    const mobile = document.getElementById('mnav-' + name);
    [desktop, mobile].forEach(b => { if (b) { b.classList.add('active'); b.setAttribute('aria-current', 'page'); } });
    if (btn && !btn.id.match(/^m?nav-/)) { btn.classList.add('active'); }
  }

export function showPage(name, btn, fromMobile) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + name).classList.add('active');
    markCurrent(name, btn, fromMobile);
    if (fromMobile) toggleMobileMenuClosed();
    document.title = (PAGE_TITLES[name] || 'Início') + ' · O Arquivo de Londres';
    window.scrollTo({ top: 0 });
    if (name === 'guardian') window.loadGuardianPanel();   // o Painel é baixado sob demanda (lib/lazy.js): em window, não importado
    if (name === 'character') { closeCharEditor(); loadMyCharacters(); }
    if (name === 'profile') loadProfile();
    if (name === 'notes') {
      document.getElementById('campaign-detail-view').classList.add('hidden');
      document.getElementById('campaigns-list-view').classList.remove('hidden');
      renderCampaignsList();
    }
    if (name === 'players') loadPlayersGrid();
  }

function toggleMobileMenuClosed() {
    const menu = document.getElementById('mobile-menu');
    menu.classList.remove('open');
    const btn = document.getElementById('hamburger');
    if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'Abrir menu'); }
  }
