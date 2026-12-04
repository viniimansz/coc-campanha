// Rolador de dados: botão redondo no canto inferior direito que abre um painel com d4, d6, d8, d10, d12, d20 e d100,
// quantidade de dados e bônus somado ao total. É um extra para a mesa e não mexe nas fichas; cada rolagem
// só é avisada ao histórico do Guardião (rollLog.js), em segundo plano.
// A marcação fica no index.html (#dice-root); aqui ficam só o comportamento e o sorteio (lib/dice.js).
import { DICE_SIDES, randomInt, rollDice } from '../lib/dice.js';
import { registrarRolagem } from './rollLog.js';

const LIMITS = { count: [1, 20], bonus: [-99, 99] };
const HISTORY_MAX = 8;
const TUMBLE_TICKS = 8; // quantas "trocas de número" a animação faz antes de mostrar o resultado
const TUMBLE_MS = 55;

const state = { count: 1, bonus: 0, history: [] };
let root, tray, fab, animTimer = null;

const $ = (id) => document.getElementById(id);
const sign = (n) => (n < 0 ? '−' : '+'); // sinal de menos de verdade, não hífen
const formulaText = (count, sides, bonus) => `${count}d${sides}${bonus ? ` ${sign(bonus)} ${Math.abs(bonus)}` : ''}`;
const prefersReducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// ---------- Campos (quantidade e bônus) ----------

function setField(name, value) {
  const [min, max] = LIMITS[name];
  let n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) n = name === 'count' ? 1 : 0;
  n = Math.max(min, Math.min(max, n));
  state[name] = n;
  const input = $('dice-' + name);
  if (input && document.activeElement !== input) input.value = n;
  tray.querySelectorAll(`[data-dice-step="${name}"]`).forEach((btn) => {
    const dir = Number(btn.dataset.dir);
    btn.disabled = (dir < 0 && n <= min) || (dir > 0 && n >= max);
  });
  return n;
}

// Garante que o que está nos campos é um número válido antes de rolar (a pessoa pode ter digitado e clicado direto num dado)
function syncFields() {
  ['count', 'bonus'].forEach((name) => {
    const input = $('dice-' + name);
    setField(name, input.value);
    input.value = state[name];
  });
}

// ---------- Resultado ----------

function renderDetail(r) {
  const box = $('dice-result-detail');
  box.textContent = '';
  r.dice.forEach((v) => {
    const chip = document.createElement('span');
    chip.className = 'dice-chip';
    chip.textContent = v;
    box.appendChild(chip);
  });
  if (r.bonus) {
    const b = document.createElement('span');
    b.className = 'dice-chip dice-chip-bonus';
    b.textContent = `${sign(r.bonus)} ${Math.abs(r.bonus)}`;
    box.appendChild(b);
  }
}

function renderHistory() {
  const box = $('dice-history-box');
  const list = $('dice-history');
  box.hidden = state.history.length === 0;
  list.textContent = '';
  state.history.forEach((h) => {
    const li = document.createElement('li');
    const f = document.createElement('span');
    f.className = 'dice-hist-formula';
    f.textContent = formulaText(h.count, h.sides, h.bonus);
    const d = document.createElement('span');
    d.className = 'dice-hist-dice';
    d.textContent = h.count > 1 || h.bonus ? `(${h.dice.join(', ')}${h.bonus ? ` ${sign(h.bonus)} ${Math.abs(h.bonus)}` : ''})` : '';
    const t = document.createElement('strong');
    t.textContent = h.total;
    li.append(f, d, t);
    list.appendChild(li);
  });
}

function announce(r) {
  const parts = [`Resultado de ${formulaText(r.count, r.sides, r.bonus)}: ${r.total}.`];
  if (r.count > 1 || r.bonus) parts.push(`Dados: ${r.dice.join(', ')}${r.bonus ? `, bônus ${sign(r.bonus)}${Math.abs(r.bonus)}` : ''}.`);
  $('dice-live').textContent = parts.join(' ');
}

function showResult(r) {
  $('dice-result-empty').hidden = true;
  $('dice-result-body').hidden = false;
  $('dice-result-formula').textContent = formulaText(r.count, r.sides, r.bonus);
  const total = $('dice-result-total');
  const detail = $('dice-result-detail');
  clearInterval(animTimer);

  const finish = () => {
    total.classList.remove('rolling');
    total.textContent = r.total;
    renderDetail(r);
    detail.style.visibility = 'visible';
    renderHistory();
    announce(r);
  };

  if (prefersReducedMotion()) { finish(); return; }

  // Os números "rolam" por uma fração de segundo; o resultado de verdade já foi sorteado antes (r)
  detail.style.visibility = 'hidden';
  total.classList.add('rolling');
  const lo = r.count + r.bonus, hi = r.count * r.sides + r.bonus;
  let ticks = 0;
  animTimer = setInterval(() => {
    ticks += 1;
    if (ticks >= TUMBLE_TICKS) { clearInterval(animTimer); finish(); return; }
    total.textContent = randomInt(lo, hi);
  }, TUMBLE_MS);
}

function rollNow(sides) {
  syncFields();
  const r = rollDice(state.count, sides, state.bonus);
  state.history.unshift(r);
  state.history.length = Math.min(state.history.length, HISTORY_MAX);
  showResult(r);
  registrarRolagem({
    origem: 'dados',
    titulo: formulaText(r.count, r.sides, r.bonus),
    resultado: r.total,
    detalhe: r.count > 1 || r.bonus ? `${r.dice.join(', ')}${r.bonus ? ` ${sign(r.bonus)} ${Math.abs(r.bonus)}` : ''}` : null,
  });
}

// ---------- Abrir e fechar ----------

const isOpen = () => !!tray && !tray.hidden;

export function toggleDiceTray() {
  if (!tray) return;
  if (isOpen()) closeDiceTray(); else openTray();
}

function openTray() {
  tray.hidden = false;
  fab.setAttribute('aria-expanded', 'true');
  fab.setAttribute('aria-label', 'Fechar o rolador de dados');
  tray.focus({ preventScroll: true });
}

export function closeDiceTray() {
  if (!tray || tray.hidden) return;
  const hadFocus = tray.contains(document.activeElement);
  tray.hidden = true;
  clearInterval(animTimer);
  fab.setAttribute('aria-expanded', 'false');
  fab.setAttribute('aria-label', 'Abrir o rolador de dados');
  if (hadFocus) fab.focus({ preventScroll: true });
}

// O botão só existe para quem está logado (a tela de entrada e o cadastro de perfil não têm dados)
function syncVisibility() {
  const app = $('app');
  const visible = !!app && getComputedStyle(app).display !== 'none';
  root.hidden = !visible;
  if (!visible) closeDiceTray();
}

// ---------- Início ----------

export function initDiceTray() {
  root = $('dice-root');
  tray = $('dice-tray');
  fab = $('dice-fab');
  if (!root || !tray || !fab || tray.dataset.ready) return;
  tray.dataset.ready = '1';

  const faces = $('dice-faces');
  DICE_SIDES.forEach((sides) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dice-face' + (sides === 100 ? ' dice-face-wide' : '');
    b.textContent = 'd' + sides;
    b.setAttribute('aria-label', `Rolar d${sides}`);
    b.addEventListener('click', () => rollNow(sides));
    faces.appendChild(b);
  });

  tray.querySelectorAll('[data-dice-step]').forEach((btn) => {
    btn.addEventListener('click', () => setField(btn.dataset.diceStep, state[btn.dataset.diceStep] + Number(btn.dataset.dir)));
  });
  ['count', 'bonus'].forEach((name) => {
    const input = $('dice-' + name);
    input.addEventListener('change', () => { setField(name, input.value); input.value = state[name]; });
    // Enter num campo não rola nada: só confirma o número
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setField(name, input.value); input.value = state[name]; } });
    setField(name, state[name]);
  });

  $('dice-clear').addEventListener('click', () => { state.history = []; renderHistory(); });
  $('dice-close').addEventListener('click', () => closeDiceTray());
  fab.addEventListener('click', toggleDiceTray);
  // Esc fecha o painel quando o foco está dentro dele (o ux.js cuida do Esc no resto da página)
  tray.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeDiceTray(); } });

  const app = $('app');
  if (app) new MutationObserver(syncVisibility).observe(app, { attributes: true, attributeFilter: ['style', 'class'] });
  syncVisibility();
}
