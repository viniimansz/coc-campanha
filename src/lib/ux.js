// ============================================================
//  UX: comportamento compartilhado por todas as telas
//  • atalhos de teclado (/, ?, Esc, g + letra, Ctrl+S, setas na ficha)
//  • janelas (modais): foco, Esc, clique fora, foco preso dentro delas
//  • busca em listas (qualquer <input data-filter="seletor">)
//  • cards clicáveis acessíveis por teclado
//  • confirmação padrão, erros de campo, botão "ocupado"
//  • aviso antes de fechar a aba com alterações não salvas
//  Este módulo NÃO importa os outros módulos do app (evita ciclos):
//  ele chama as funções delas pelo `window`, onde o main.js as expõe.
// ============================================================

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

// ---------- Erros de campo ----------

export function setFieldError(el, msg, errId) {
  if (!el) return;
  if (errId) el.dataset.errorId = errId;
  el.classList.add('is-invalid');
  el.setAttribute('aria-invalid', 'true');
  const err = document.getElementById(el.dataset.errorId || el.id + '-error');
  if (err) { err.textContent = msg; err.classList.add('show'); }
}

export function clearFieldError(el) {
  if (!el) return;
  el.classList.remove('is-invalid');
  el.removeAttribute('aria-invalid');
  const err = document.getElementById(el.dataset.errorId || el.id + '-error');
  if (err) { err.classList.remove('show'); err.textContent = ''; }
  // Os campos do login também limpam a caixa de mensagem do topo
  if (el.closest('#login-screen')) {
    const box = document.getElementById('auth-error');
    if (box && box.style.display === 'block') { box.style.display = 'none'; box.innerHTML = ''; }
  }
}

// Foca o primeiro campo com erro de um formulário/contêiner.
export function focusFirstInvalid(root = document) {
  const el = $('[aria-invalid="true"]', root);
  if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}

// ---------- Botão ocupado (feedback + evita clique duplo) ----------

export async function runBusy(btn, label, fn) {
  if (!btn) return fn();
  if (btn.dataset.busy) return;
  btn.dataset.busy = '1';
  const original = btn.textContent;
  btn.textContent = label;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  try { return await fn(); }
  finally {
    btn.disabled = false;
    btn.textContent = original;
    btn.removeAttribute('aria-busy');
    delete btn.dataset.busy;
  }
}

// ---------- Confirmação padrão ----------

let confirmResolve = null;

export function confirmDialog({ title = 'Confirmar', text = '', confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', danger = false } = {}) {
  const modal = document.getElementById('ux-confirm');
  const ok = document.getElementById('ux-confirm-ok');
  const cancel = document.getElementById('ux-confirm-cancel');
  if (confirmResolve) confirmResolve(false);
  document.getElementById('ux-confirm-title').textContent = title;
  document.getElementById('ux-confirm-text').textContent = text;
  ok.textContent = confirmLabel;
  cancel.textContent = cancelLabel;
  ok.className = 'btn-small ' + (danger ? 'btn-danger' : 'primary-small');
  return new Promise(resolve => {
    confirmResolve = resolve;
    const done = (value) => {
      modal.classList.remove('open');
      ok.onclick = cancel.onclick = null;
      confirmResolve = null;
      resolve(value);
    };
    ok.onclick = () => done(true);
    cancel.onclick = () => done(false);
    modal.classList.add('open');
    // Em ações perigosas o foco começa no botão seguro
    (danger ? cancel : ok).focus();
  });
}

// ---------- Ajuda ----------

export function openHelp() {
  document.getElementById('help-modal').classList.add('open');
}
export function closeHelp() {
  document.getElementById('help-modal').classList.remove('open');
}

// ---------- Alterações não salvas ----------
// Cada tela registra uma função que diz se há alterações pendentes.
const dirtyChecks = [];
export function registerDirtyCheck(fn) { dirtyChecks.push(fn); }
window.addEventListener('beforeunload', (e) => {
  if (dirtyChecks.some(fn => { try { return fn(); } catch { return false; } })) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// ---------- Janelas (modais): ordem, Esc, foco ----------

const OVERLAYS = {
  'help-modal':          () => closeHelp(),
  'ux-confirm':          () => document.getElementById('ux-confirm-cancel').click(),
  'confirm-modal':       () => window.closeConfirmModal && window.closeConfirmModal(),
  'sheet-wizard-overlay':() => window.requestCloseSheetWizard && window.requestCloseSheetWizard(),
  'sheet-viewer-overlay':() => window.closeSheetViewer && window.closeSheetViewer(),
  'download-modal':      () => window.closeDownloadModal && window.closeDownloadModal(),
  'add-companion-modal': () => window.closeAddCompanionModal && window.closeAddCompanionModal(),
  'edit-campaign-modal': () => window.closeEditCampaignModal && window.closeEditCampaignModal(),
  'edit-note-modal':     () => window.closeEditNoteModal && window.closeEditNoteModal(),
  'char-basics-modal':   () => window.closeCharBasicsModal && window.closeCharBasicsModal(),
  'photo-crop-modal':    () => window.cancelPhotoCrop && window.cancelPhotoCrop(),
  'player-modal':        () => window.closeModal && window.closeModal(),
};

function openOverlays() {
  return Object.keys(OVERLAYS)
    .map(id => document.getElementById(id))
    .filter(el => el && el.classList.contains('open'))
    .sort((a, b) => (parseInt(getComputedStyle(b).zIndex, 10) || 0) - (parseInt(getComputedStyle(a).zIndex, 10) || 0));
}

function topOverlay() { return openOverlays()[0] || null; }

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]):not(.hidden), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const returnFocus = new WeakMap();

function visibleFocusables(root) {
  return $$(FOCUSABLE, root).filter(el => el.offsetParent !== null && !el.closest('.hidden'));
}

function watchOverlay(el) {
  let wasOpen = el.classList.contains('open');
  new MutationObserver(() => {
    const isOpen = el.classList.contains('open');
    if (isOpen && !wasOpen) {
      returnFocus.set(el, document.activeElement);
      // Foca o primeiro campo; se não houver, o primeiro botão que não seja "fechar"
      setTimeout(() => {
        if (el.contains(document.activeElement) && document.activeElement !== el) return;
        const items = visibleFocusables(el);
        const target = items.find(i => /^(INPUT|TEXTAREA|SELECT)$/.test(i.tagName)) ||
                       items.find(i => !i.classList.contains('modal-close')) || items[0];
        if (target) target.focus({ preventScroll: true });
      }, 30);
    } else if (!isOpen && wasOpen) {
      const back = returnFocus.get(el);
      if (back && document.contains(back) && !topOverlay()) back.focus({ preventScroll: true });
    }
    wasOpen = isOpen;
  }).observe(el, { attributes: true, attributeFilter: ['class'] });
  // Clique no fundo escuro fecha (só nos modais pequenos, não no assistente de ficha)
  if (el.classList.contains('modal-overlay')) {
    el.addEventListener('mousedown', (e) => { if (e.target === el) OVERLAYS[el.id] && OVERLAYS[el.id](); });
  }
}

function trapFocus(e) {
  const top = topOverlay();
  if (!top || e.key !== 'Tab') return;
  // O rolador de dados é um painel solto (não-modal): quem está dentro dele navega com Tab sem ser puxado para a janela de trás
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('#dice-root')) return;
  const items = visibleFocusables(top);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (!top.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// ---------- Atalhos de teclado ----------

const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const appVisible = () => { const a = document.getElementById('app'); return !!a && getComputedStyle(a).display !== 'none'; };

let gPending = false, gTimer = null;

function goTo(dest) {
  const btn = document.getElementById('nav-' + dest);
  const holder = btn && btn.closest('li');
  if (!btn || (holder && holder.classList.contains('hidden')) || typeof window.showPage !== 'function') return false;
  document.getElementById('mobile-menu').classList.remove('open');
  document.getElementById('hamburger') && document.getElementById('hamburger').setAttribute('aria-expanded', 'false');
  window.showPage(dest, btn);
  return true;
}

function focusSearch() {
  const top = topOverlay();
  const scope = top || $('.page.active') || document;
  const input = $$('.search-field input', scope).find(i => i.offsetParent !== null);
  if (input) { input.focus(); input.select(); return true; }
  return false;
}

function saveCurrent() {
  const top = topOverlay();
  if (top && top.id === 'sheet-wizard-overlay') {
    window.showToast && window.showToast('Para gravar a ficha, vá até a última etapa e clique em “Finalizar ficha”.', 'info');
    return true;
  }
  if (top && top.id === 'edit-note-modal' && typeof window.saveNoteEdit === 'function') { window.saveNoteEdit(); return true; }
  if (top) return false;
  if ($('#char-editor.open') && $('#page-character.active') && typeof window.saveCharacter === 'function') { window.saveCharacter(); return true; }
  const prof = document.getElementById('profile-edit-card');
  if (prof && !prof.classList.contains('hidden') && $('#page-profile.active') && typeof window.saveProfile === 'function') { window.saveProfile(); return true; }
  return false;
}

function handleEscape(e) {
  // 1) tour guiado
  const tour = $('.tut-overlay.on');
  if (tour && typeof window.__tutSkip === 'function') { window.__tutSkip(); e.preventDefault(); return; }
  // 2) janela aberta mais por cima
  const top = topOverlay();
  if (top) { OVERLAYS[top.id](); e.preventDefault(); return; }
  // 2b) rolador de dados aberto
  const dice = document.getElementById('dice-tray');
  if (dice && !dice.hidden && typeof window.closeDiceTray === 'function') { window.closeDiceTray(); e.preventDefault(); return; }
  // 3) busca com texto: limpa
  const active = document.activeElement;
  if (active && active.matches && active.matches('.search-field input')) {
    if (active.value) { active.value = ''; active.dispatchEvent(new Event('input', { bubbles: true })); }
    else active.blur();
    e.preventDefault(); return;
  }
  // 4) menu do celular
  const menu = document.getElementById('mobile-menu');
  if (menu && menu.classList.contains('open')) { window.toggleMobileMenu && window.toggleMobileMenu(); e.preventDefault(); return; }
  // 5) voltar para a lista
  if ($('#char-editor.open') && typeof window.requestCloseCharEditor === 'function') { window.requestCloseCharEditor(); e.preventDefault(); return; }
  const detail = document.getElementById('campaign-detail-view');
  if (detail && !detail.classList.contains('hidden') && $('#page-notes.active') && typeof window.closeCampaignDetail === 'function') { window.closeCampaignDetail(); e.preventDefault(); }
}

function onKeydown(e) {
  if (e.defaultPrevented) return;
  const key = e.key;
  const mod = e.ctrlKey || e.metaKey;

  if (key === 'Tab') return trapFocus(e);
  if (key === 'Escape') return handleEscape(e);

  if (mod && key.toLowerCase() === 's') { if (appVisible() && saveCurrent()) e.preventDefault(); return; }
  if (mod && key === 'Enter' && e.target.closest && e.target.closest('#notes-guardian-form')) {
    e.preventDefault(); window.saveNote && window.saveNote(); return;
  }
  if (mod && key === 'Enter' && e.target.closest && e.target.closest('#edit-note-modal')) {
    e.preventDefault(); window.saveNoteEdit && window.saveNoteEdit(); return;
  }
  if (mod || e.altKey) return;

  // Enter ou espaço em cards clicáveis (divs com onclick)
  if ((key === 'Enter' || key === ' ') && e.target.matches && e.target.matches(CLICKABLE)) {
    e.preventDefault(); e.target.click(); return;
  }

  if (isTyping(e.target)) return;

  if (key === '?') { e.preventDefault(); openHelp(); return; }
  if (!appVisible()) return;

  const top = topOverlay();

  // "d": abre ou fecha o rolador de dados (também com a ficha aberta, onde ele é mais útil)
  if (key.toLowerCase() === 'd' && (!top || top.id === 'sheet-viewer-overlay') && typeof window.toggleDiceTray === 'function') {
    e.preventDefault(); window.toggleDiceTray(); return;
  }

  // Setas: etapas da ficha
  if (top && top.id === 'sheet-wizard-overlay' && (key === 'ArrowRight' || key === 'ArrowLeft')) {
    const panel = $('.sw-panel.active');
    const step = panel ? parseInt(panel.id.replace('sw-panel-', ''), 10) : 1;
    const next = key === 'ArrowRight' ? Math.min(5, step + 1) : Math.max(1, step - 1);
    if (next !== step && typeof window.goToStep === 'function') { e.preventDefault(); window.goToStep(next); }
    return;
  }
  if (top) { if (key === '/') { e.preventDefault(); focusSearch(); } return; }

  if (key === '/') { if (focusSearch()) e.preventDefault(); return; }

  // "g" + letra: ir para uma página
  if (gPending) {
    gPending = false; clearTimeout(gTimer);
    const dest = { i: 'character', c: 'notes', j: 'players', p: 'profile', g: 'guardian' }[key.toLowerCase()];
    if (dest && goTo(dest)) e.preventDefault();
    return;
  }
  if (key === 'g') { gPending = true; gTimer = setTimeout(() => { gPending = false; }, 1200); }
}

// ---------- Cards clicáveis acessíveis ----------

const CLICKABLE = '[onclick]:not(button):not(a):not(input):not(select):not(textarea):not(summary):not(label)';

function enhanceClickables() {
  $$(CLICKABLE).forEach(el => {
    if (el.matches('.modal-overlay, .tut-checklist-head, .tut-overlay')) return;
    if (el.querySelector('button, a, input, select, textarea')) return;
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
  });
}

// ---------- Busca em listas ----------

const normalize = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function applyFilter(input) {
  const q = normalize(input.value.trim());
  const items = $$(input.dataset.filter);
  let shown = 0;
  items.forEach(el => {
    const hay = normalize(el.dataset.search || el.textContent);
    const match = !q || hay.includes(q);
    el.classList.toggle('hidden', !match);
    if (match) shown++;
  });
  const empty = input.dataset.filterEmpty && document.getElementById(input.dataset.filterEmpty);
  if (empty) empty.classList.toggle('show', !!q && items.length > 0 && shown === 0);
}

function wireSearch() {
  $$('input[data-filter]').forEach(input => {
    input.addEventListener('input', () => applyFilter(input));
    // Quando a lista é redesenhada (carregou de novo), reaplica a busca
    const containerSel = input.dataset.filter.split(/[\s>]/)[0];
    const container = $(containerSel);
    if (container) new MutationObserver(() => { if (input.value.trim()) applyFilter(input); }).observe(container, { childList: true });
  });
}

// ---------- Pular para o conteúdo ----------

function wireSkipLink() {
  const skip = document.getElementById('skip-link');
  if (!skip) return;
  skip.addEventListener('click', (e) => {
    e.preventDefault();
    const target = [$('#main-content'), $('#setup-screen main'), $('#login-screen main')].find(el => el && el.offsetParent !== null);
    if (target) { target.setAttribute('tabindex', '-1'); target.focus(); }
  });
}

// ---------- Início ----------

function init() {
  Object.keys(OVERLAYS).forEach(id => { const el = document.getElementById(id); if (el) watchOverlay(el); });
  document.addEventListener('keydown', onKeydown);
  wireSearch();
  wireSkipLink();
  enhanceClickables();
  // Re-aplica o foco por teclado quando o app cria cards novos
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; enhanceClickables(); });
  }).observe(document.body, { childList: true, subtree: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

// O main.js cola estas funções no `window` para o HTML usar (onclick="openHelp()")
