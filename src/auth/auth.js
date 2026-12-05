import { sb } from '../lib/supabaseClient.js';
import { escapeHtml, showToast } from '../lib/utils.js';
import { setFieldError, clearFieldError, focusFirstInvalid, runBusy } from '../lib/ux.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SUBTITLES = {
  login: 'Entre para ver seus investigadores e as notas da campanha.',
  register: 'Crie sua conta. Leva menos de um minuto.',
  recovery: 'Crie uma senha nova para a sua conta.',
};

// ---------- Porta de entrada (convite) ----------
// O cadastro exige um código de convite do Guardião. A tela só confere se o código vale (função
// convite_conferir) e leva a pessoa ao formulário; quem barra de verdade é o gatilho do banco (migração 0007).

const KNOWN_KEY = 'arquivo.jaTemConta';   // este navegador já entrou antes: abre direto no "Entrar"
const INVITE_KEY = 'arquivo.convite';     // convite aceito, guardado só até fechar a aba
let inviteCode = '';

export function normalizeInvite(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function groupInvite(c) { return c.length === 8 ? c.slice(0, 4) + '-' + c.slice(4) : c; }

function markKnownUser() { try { localStorage.setItem(KNOWN_KEY, '1'); } catch { /* modo privado */ } }

function setInvite(code) {
  inviteCode = code || '';
  try { if (inviteCode) sessionStorage.setItem(INVITE_KEY, inviteCode); else sessionStorage.removeItem(INVITE_KEY); } catch { /* modo privado */ }
  const chip = document.getElementById('reg-invite-chip');
  if (chip) { chip.textContent = inviteCode ? 'Convite aceito: ' + groupInvite(inviteCode) : ''; chip.classList.toggle('hidden', !inviteCode); }
  const regTab = document.getElementById('tab-btn-register');
  if (regTab) regTab.classList.toggle('hidden', !inviteCode);
}

// Mostra a porta (campo do código). "message" aparece como erro embaixo do campo.
export function showGate(message) {
  document.getElementById('login-screen').classList.add('is-gate');
  document.getElementById('login-stage').classList.add('hidden');
  document.getElementById('gate').classList.remove('hidden');
  clearAuthError();
  const el = document.getElementById('invite-code');
  if (!el) return;
  if (inviteCode) el.value = groupInvite(inviteCode);
  clearFieldError(el);
  if (message) setFieldError(el, message);
  if (!window.matchMedia('(max-width: 720px)').matches) el.focus({ preventScroll: true });   // no celular o teclado taparia o título
}

// Mostra o cartão de entrar / criar conta (criar conta só com convite aceito).
export function showLoginCard(tab = 'login') {
  if (tab === 'register' && !inviteCode) return showGate();
  document.getElementById('login-screen').classList.remove('is-gate');
  document.getElementById('gate').classList.add('hidden');
  document.getElementById('login-stage').classList.remove('hidden');
  setInvite(inviteCode);
  switchTab(tab);
}

// Decide o que mostrar a quem não está logado: link com convite, convite já aceito, conta conhecida ou a porta.
export function routeLoginScreen() {
  let link = '';
  try {
    const p = new URLSearchParams(window.location.search);
    link = normalizeInvite(p.get('convite'));
    if (p.has('convite')) { p.delete('convite'); const qs = p.toString(); window.history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash); }
  } catch { /* URL estranha: segue sem o link */ }
  if (link.length >= 6) {
    const el = document.getElementById('invite-code');
    if (el) el.value = groupInvite(link);
    showGate();
    return submitInvite();
  }
  try { const saved = sessionStorage.getItem(INVITE_KEY); if (saved && !inviteCode) inviteCode = saved; } catch { /* modo privado */ }
  if (inviteCode) return showLoginCard('register');
  let known = false;
  try { known = !!localStorage.getItem(KNOWN_KEY); } catch { /* modo privado */ }
  return known ? showLoginCard('login') : showGate();
}

export async function submitInvite() {
  const el = document.getElementById('invite-code');
  if (!el) return;
  clearFieldError(el);
  const code = normalizeInvite(el.value);
  if (code.length < 6) { setFieldError(el, 'Digite o código de convite que o Guardião te enviou.'); return el.focus(); }
  const wait = msUntilAllowed('invite');
  if (wait > 0) return setFieldError(el, 'Foram muitos códigos errados seguidos. Espere ' + waitText(wait) + ' e tente de novo.');
  await runBusy(document.getElementById('invite-btn'), 'Conferindo…', async () => {
    const { data, error } = await sb.rpc('convite_conferir', { p_codigo: code });
    if (error) {
      // PGRST202: a função não existe (a migração 0007 não foi rodada no Supabase)
      if (error.code === 'PGRST202') return setFieldError(el, 'O cadastro por convite ainda não foi ligado no servidor. Avise o Guardião.');
      return setFieldError(el, humanizeAuthError(error.message, 'invite'));
    }
    if (data !== true) {
      noteAttempt('invite');
      return setFieldError(el, 'Esse código não vale. Confira se digitou certo. Ele pode ter vencido, esgotado ou sido cancelado. Peça outro ao Guardião.');
    }
    forgetAttempts('invite');
    setInvite(code);
    showToast('Convite aceito. Agora crie a sua conta.', 'success');
    showLoginCard('register');
  });
}

// ---------- Mensagens (topo do cartão) ----------

export function clearAuthError() {
    const el = document.getElementById('auth-error');
    if (!el) return;
    el.style.display = 'none';
    el.className = 'error-msg';
    el.innerHTML = '';
  }

function showMessage(kind, title, body) {
    const el = document.getElementById('auth-error');
    if (!el) return;
    el.className = 'error-msg' + (kind === 'success' ? ' success' : '');
    el.setAttribute('role', kind === 'success' ? 'status' : 'alert');
    el.innerHTML = '<strong>' + escapeHtml(title) + '</strong><span>' + escapeHtml(body || '') + '</span>';
    el.style.display = 'block';
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

export function showError(title, body) { showMessage('error', title, body); }
export function showSuccess(title, body) { showMessage('success', title, body); }

// Tradução dos erros do Supabase: diz o que houve e o que fazer.
export function humanizeAuthError(msg, ctx) {
    const m = (msg || '').toLowerCase();
    if (m.includes('invalid login') || m.includes('invalid credentials')) return 'E-mail ou senha incorretos. Confira o que digitou. Se esqueceu a senha, clique em “Esqueci minha senha”.';
    if (m.includes('email not confirmed')) return 'Falta confirmar seu e-mail. Abra a mensagem que enviamos e clique no link. Olhe também a caixa de spam.';
    if (m.includes('already registered') || m.includes('user already')) return 'Já existe uma conta com esse e-mail. Use “Entrar” ou clique em “Esqueci minha senha”.';
    // Cadastro desligado no Supabase (Authentication > Sign In / Providers > Allow new users to sign up).
    if (m.includes('signups not allowed') || m.includes('signup is disabled') || m.includes('signups are disabled') || m.includes('signup disabled')) return 'Os cadastros estão fechados no momento. Peça ao Guardião para liberar e tente de novo.';
    // Sem SMTP próprio, o Supabase só manda e-mail para membros da organização do projeto.
    if (m.includes('not authorized')) return 'Não conseguimos enviar e-mail para esse endereço agora. Avise o Guardião para conferir o envio de e-mails do site.';
    if (m.includes('error sending') || m.includes('sending confirmation') || m.includes('sending recovery') || m.includes('smtp')) return 'Não conseguimos enviar o e-mail agora. Espere alguns minutos e tente de novo. Se continuar, avise o Guardião.';
    if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    // O gatilho do banco (migração 0007) recusou o cadastro. O Supabase devolve a frase do próprio gatilho
    // (conferido em produção) ou, em algumas versões, a genérica "Database error saving new user".
    if (m.includes('database error saving new user') || m.includes('exige um código de convite')) return 'O convite não foi aceito na hora de criar a conta. Ele pode ter acabado de esgotar, vencer ou ser cancelado. Peça um novo ao Guardião.';
    if (m.includes('password')) return 'A senha não foi aceita. Use pelo menos 6 caracteres.';
    if (m.includes('network') || m.includes('fetch') || !navigator.onLine) return 'Não conseguimos falar com o servidor. Confira sua internet e tente de novo.';
    console.error('[auth]', ctx, msg);
    return 'Algo deu errado do nosso lado. Tente de novo em instantes.';
  }

// ---------- Limite de tentativas (neste navegador) ----------
// Isto segura cliques repetidos e senhas chutadas pela própria tela, e explica quanto falta esperar.
// NÃO é a proteção de verdade: quem chama a API direto ignora este código. O limite que vale é o do
// servidor (Supabase Auth > Rate Limits, ver README). Aqui só evitamos gastar o limite dele à toa.
const RATE_KEY = 'arquivo.auth.tentativas';
const RATE_RULES = {
  login:    { max: 5, windowMs: 5 * 60e3, gapMs: 0 },         // só erros de senha contam
  register: { max: 3, windowMs: 10 * 60e3, gapMs: 0 },
  reset:    { max: 3, windowMs: 10 * 60e3, gapMs: 30e3 },     // mínimo de 30 s entre dois pedidos de link
  invite:   { max: 8, windowMs: 5 * 60e3, gapMs: 0 },         // só códigos errados contam
};

function readAttempts() {
  try {
    const o = JSON.parse(localStorage.getItem(RATE_KEY));
    return o && typeof o === 'object' ? o : {};
  } catch { return {}; }
}
function writeAttempts(o) { try { localStorage.setItem(RATE_KEY, JSON.stringify(o)); } catch { /* modo privado: segue sem guardar */ } }

function recentAttempts(action) {
  const now = Date.now();
  const list = readAttempts()[action];
  return (Array.isArray(list) ? list : [])
    .filter((t) => typeof t === 'number' && t <= now && now - t < RATE_RULES[action].windowMs)
    .sort((a, b) => a - b);
}

// Quantos milissegundos ainda faltam para poder tentar (0 = pode agora).
function msUntilAllowed(action) {
  const rule = RATE_RULES[action];
  const hits = recentAttempts(action);
  const now = Date.now();
  let wait = 0;
  if (hits.length >= rule.max) wait = hits[hits.length - rule.max] + rule.windowMs - now;
  if (rule.gapMs && hits.length) wait = Math.max(wait, hits[hits.length - 1] + rule.gapMs - now);
  return Math.max(0, wait);
}

function noteAttempt(action) {
  const all = readAttempts();
  all[action] = [...recentAttempts(action), Date.now()];
  writeAttempts(all);
}

function forgetAttempts(action) {
  const all = readAttempts();
  delete all[action];
  writeAttempts(all);
}

function waitText(ms) {
  const s = Math.ceil(ms / 1000);
  if (s < 60) return s + (s === 1 ? ' segundo' : ' segundos');
  const m = Math.ceil(s / 60);
  return m + (m === 1 ? ' minuto' : ' minutos');
}

// Devolve true (e mostra o aviso) se a pessoa precisa esperar antes de tentar de novo.
function blockedByLimit(action, title) {
  const ms = msUntilAllowed(action);
  if (ms <= 0) return false;
  showError(title, 'Foram muitas tentativas seguidas. Espere ' + waitText(ms) + ' e tente de novo.');
  return true;
}

// ---------- Validação ----------

function validEmail(input, label = 'Digite seu e-mail.') {
    const v = (input.value || '').trim();
    if (!v) { setFieldError(input, label); return false; }
    if (!EMAIL_RE.test(v)) { setFieldError(input, 'Esse e-mail parece incompleto. Confira se tem “@” e o final, como nome@exemplo.com.'); return false; }
    return true;
  }

// ---------- Ações ----------

export async function doLogin() {
    clearAuthError();
    const emailEl = document.getElementById('login-email');
    const passEl = document.getElementById('login-password');
    const email = (emailEl.value || '').trim();
    const pass = passEl.value || '';
    clearFieldError(emailEl); clearFieldError(passEl);
    let ok = validEmail(emailEl);
    if (!pass) { setFieldError(passEl, 'Digite sua senha.'); ok = false; }
    if (!ok) return focusFirstInvalid(document.getElementById('tab-login'));
    if (blockedByLimit('login', 'Espere um pouco para tentar entrar')) return;

    const btn = document.querySelector('#tab-login .btn-primary');
    await runBusy(btn, 'Entrando…', async () => {
      const { error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (!error) { markKnownUser(); return forgetAttempts('login'); }
      // Só erro de senha/e-mail conta: falha de rede ou limite do servidor não é culpa de quem digitou.
      if (/invalid|credentials|not confirmed/i.test(error.message || '')) noteAttempt('login');
      showError('Não foi possível entrar', humanizeAuthError(error.message, 'login'));
    });
  }

export async function doRegister() {
    clearAuthError();
    if (!inviteCode) return showGate();   // sem convite não há cadastro (o banco também confere)
    const nameEl = document.getElementById('reg-name');
    const emailEl = document.getElementById('reg-email');
    const passEl = document.getElementById('reg-password');
    const name = (nameEl.value || '').trim();
    const email = (emailEl.value || '').trim();
    const pass = passEl.value || '';
    [nameEl, emailEl, passEl].forEach(clearFieldError);
    let ok = true;
    if (name.length < 2) { setFieldError(nameEl, 'Digite seu nome (pelo menos 2 letras).'); ok = false; }
    if (!validEmail(emailEl)) ok = false;
    if (pass.length < 6) { setFieldError(passEl, 'A senha precisa ter pelo menos 6 caracteres. Faltam ' + (6 - pass.length) + '.'); ok = false; }
    if (!ok) return focusFirstInvalid(document.getElementById('tab-register'));
    if (blockedByLimit('register', 'Espere um pouco para criar a conta')) return;

    const btn = document.querySelector('#tab-register .btn-primary');
    await runBusy(btn, 'Criando conta…', async () => {
      noteAttempt('register'); // cada cadastro gera um e-mail de confirmação, que tem cota no servidor
      const { error } = await sb.auth.signUp({ email, password: pass, options: { data: { display_name: name, invite_code: inviteCode } } });
      if (error) {
        // convite recusado pelo banco (esgotou, venceu ou foi cancelado no meio do caminho): volta para a porta
        if (/database error saving new user|exige um c[oó]digo de convite/i.test(error.message || '')) { setInvite(''); return showGate(humanizeAuthError(error.message, 'register')); }
        return showError('Não foi possível criar a conta', humanizeAuthError(error.message, 'register'));
      }
      markKnownUser();
      setInvite('');
      switchTab('login');
      document.getElementById('login-email').value = email;
      document.getElementById('login-password').value = '';
      showSuccess('Quase lá!', 'Enviamos uma mensagem para ' + email + '. Clique no link dela para confirmar e depois entre aqui. Se não chegar em alguns minutos, olhe o spam. Se você já tinha conta com esse e-mail, entre normalmente ou clique em “Esqueci minha senha”.');
      document.getElementById('login-password').focus();
    });
  }

export async function doLogout() {
    await sb.auth.signOut();
    showToast('Você saiu da conta.', 'info');
  }

export async function doForgotPassword() {
    clearAuthError();
    const emailEl = document.getElementById('login-email');
    clearFieldError(emailEl);
    if (!(emailEl.value || '').trim()) {
      setFieldError(emailEl, 'Digite seu e-mail aqui e clique de novo em “Esqueci minha senha”.');
      return focusFirstInvalid(document.getElementById('tab-login'));
    }
    if (!validEmail(emailEl)) return focusFirstInvalid(document.getElementById('tab-login'));
    const email = emailEl.value.trim();
    if (blockedByLimit('reset', 'Espere um pouco para pedir outro link')) return;
    noteAttempt('reset'); // cada pedido gera um e-mail, que tem cota no servidor
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) return showError('Não foi possível enviar o link', humanizeAuthError(error.message, 'reset'));
    showSuccess('Link enviado', 'Se existir uma conta com ' + email + ', você vai receber um link para criar uma nova senha. Olhe também a caixa de spam.');
  }

// Chamado quando a pessoa volta pelo link do e-mail de recuperação.
export function showRecoveryForm() {
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('login-screen').classList.remove('is-gate');
    document.getElementById('gate').classList.add('hidden');
    document.getElementById('login-stage').classList.remove('hidden');
    document.getElementById('app').style.display = 'none';
    document.getElementById('setup-screen').style.display = 'none';
    document.querySelector('.tab-group').classList.add('hidden');
    document.getElementById('tab-login').classList.add('hidden');
    document.getElementById('tab-register').classList.add('hidden');
    document.getElementById('tab-recovery').classList.remove('hidden');
    document.getElementById('login-subtitle').textContent = SUBTITLES.recovery;
    showSuccess('Link confirmado', 'Digite abaixo a sua nova senha.');
    document.getElementById('recovery-password').focus();
  }

export async function doSetNewPassword() {
    clearAuthError();
    const passEl = document.getElementById('recovery-password');
    clearFieldError(passEl);
    const pass = passEl.value || '';
    if (pass.length < 6) {
      setFieldError(passEl, 'A senha precisa ter pelo menos 6 caracteres. Faltam ' + (6 - pass.length) + '.');
      return passEl.focus();
    }
    const btn = document.querySelector('#tab-recovery .btn-primary');
    await runBusy(btn, 'Salvando…', async () => {
      const { error } = await sb.auth.updateUser({ password: pass });
      if (error) return showError('Não foi possível trocar a senha', humanizeAuthError(error.message, 'reset'));
      document.getElementById('tab-recovery').classList.add('hidden');
      document.querySelector('.tab-group').classList.remove('hidden');
      document.getElementById('tab-login').classList.remove('hidden');
      document.getElementById('login-subtitle').textContent = SUBTITLES.login;
      passEl.value = '';
      clearAuthError();
      showToast('Senha trocada com sucesso.', 'success');
      window.dispatchEvent(new Event('senha-redefinida'));
    });
  }

// ---------- Campos ----------

export function togglePwd(id, btn) {
    const inp = document.getElementById(id);
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    if (btn) {
      btn.textContent = show ? 'Ocultar' : 'Mostrar';
      btn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
      btn.setAttribute('aria-pressed', String(show));
    }
  }

export function updatePwdStrength() {
    const inp = document.getElementById('reg-password');
    const meter = document.getElementById('pwd-meter');
    const hint = document.getElementById('pwd-hint');
    if (!inp || !meter) return;
    const v = inp.value || '';
    let score = 0;
    if (v.length >= 6) score++;
    if (v.length >= 10) score++;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
    if (/\d/.test(v)) score++;
    if (/[^A-Za-z0-9]/.test(v)) score++;
    meter.className = 'pwd-meter ' + (['','weak','weak','medium','strong','excellent'][score] || '');
    if (!hint) return;
    if (!v) hint.textContent = 'Use pelo menos 6 caracteres. Quanto mais longa, melhor.';
    else if (v.length < 6) hint.textContent = 'Faltam ' + (6 - v.length) + ' caracteres.';
    else if (score <= 2) hint.textContent = 'Senha fraca. Tente 10 ou mais caracteres, com letras e números.';
    else if (score === 3) hint.textContent = 'Senha razoável. Misture maiúsculas, números ou símbolos para ficar mais forte.';
    else if (score === 4) hint.textContent = 'Senha forte.';
    else hint.textContent = 'Senha muito forte.';
  }

export function switchTab(tab) {
    if (tab === 'register' && !inviteCode) return showGate();
    const login = tab === 'login';
    document.getElementById('tab-login').classList.toggle('hidden', !login);
    document.getElementById('tab-register').classList.toggle('hidden', login);
    document.getElementById('tab-btn-login').classList.toggle('active', login);
    document.getElementById('tab-btn-register').classList.toggle('active', !login);
    document.getElementById('tab-btn-login').setAttribute('aria-selected', String(login));
    document.getElementById('tab-btn-register').setAttribute('aria-selected', String(!login));
    document.getElementById('login-subtitle').textContent = login ? SUBTITLES.login : SUBTITLES.register;
    clearAuthError();
    const first = document.getElementById(login ? 'login-email' : 'reg-name');
    if (first && document.activeElement && document.activeElement.closest && document.activeElement.closest('#login-screen')) first.focus();
  }
