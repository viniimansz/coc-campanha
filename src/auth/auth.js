import { sb } from '../lib/supabaseClient.js';
import { escapeHtml, showToast } from '../lib/utils.js';
import { setFieldError, clearFieldError, focusFirstInvalid, runBusy } from '../lib/ux.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SUBTITLES = {
  login: 'Entre para ver seus investigadores e as notas da campanha.',
  register: 'Crie sua conta. Leva menos de um minuto.',
  recovery: 'Crie uma senha nova para a sua conta.',
};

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
    if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes')) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    if (m.includes('password')) return 'A senha não foi aceita. Use pelo menos 6 caracteres.';
    if (m.includes('network') || m.includes('fetch') || !navigator.onLine) return 'Não conseguimos falar com o servidor. Confira sua internet e tente de novo.';
    console.error('[auth]', ctx, msg);
    return 'Algo deu errado do nosso lado. Tente de novo em instantes.';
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

    const btn = document.querySelector('#tab-login .btn-primary');
    await runBusy(btn, 'Entrando…', async () => {
      const { error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) showError('Não foi possível entrar', humanizeAuthError(error.message, 'login'));
    });
  }

export async function doRegister() {
    clearAuthError();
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

    const btn = document.querySelector('#tab-register .btn-primary');
    await runBusy(btn, 'Criando conta…', async () => {
      const { error } = await sb.auth.signUp({ email, password: pass, options: { data: { display_name: name } } });
      if (error) return showError('Não foi possível criar a conta', humanizeAuthError(error.message, 'register'));
      switchTab('login');
      document.getElementById('login-email').value = email;
      document.getElementById('login-password').value = '';
      showSuccess('Conta criada!', 'Enviamos uma mensagem para ' + email + '. Clique no link dela para confirmar e depois entre aqui. Se não chegar, olhe o spam.');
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
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    if (error) return showError('Não foi possível enviar o link', humanizeAuthError(error.message, 'reset'));
    showSuccess('Link enviado', 'Se existir uma conta com ' + email + ', você vai receber um link para criar uma nova senha. Olhe também a caixa de spam.');
  }

// Chamado quando a pessoa volta pelo link do e-mail de recuperação.
export function showRecoveryForm() {
    document.getElementById('login-screen').style.display = 'flex';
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
