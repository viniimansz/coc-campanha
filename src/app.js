import { sb, GUARDIAN_EMAIL } from './lib/supabaseClient.js';
import { store } from './lib/store.js';
import { defaultAvatarSvg, esc, showToast, friendlyError, checkFile, safeFileExt } from './lib/utils.js';
import { clearFieldError, runBusy } from './lib/ux.js';
import { loadCampaigns } from './campaigns/campaigns.js';
import { loadMyCharacters } from './characters/characters.js';
import { loadProfile } from './profile/profile.js';
import { showRecoveryForm, routeLoginScreen } from './auth/auth.js';
import { prefetchLazy } from './lib/lazy.js';

// O link do email de recuperação volta com "type=recovery" na URL. Nesse caso
// a pessoa já chega logada, mas precisa definir a senha antes de entrar.
let recuperandoSenha = /type=recovery/.test(window.location.hash + window.location.search);

// O Supabase avisa do mesmo login várias vezes (INITIAL_SESSION ao assinar, SIGNED_IN quando a aba volta ao foco,
// TOKEN_REFRESHED...). Antes cada aviso refazia a entrada inteira: 14 consultas ao banco só para abrir o site, em vez de 4.
// Agora a entrada roda uma vez por conta; sair do site limpa a marca.
let enteredUserId = null;

// Quem já tinha o perfil completo na última visita vê o app na hora (com "Carregando…" no lugar das listas), em vez de
// uma tela vazia até o banco responder. Quem ainda vai preencher o perfil não usa o atalho. Guarda só o id da conta.
const PROFILE_READY_KEY = 'arquivo.perfilPronto';
const profileReadyFor = (id) => { try { return localStorage.getItem(PROFILE_READY_KEY) === id; } catch { return false; } };
const markProfileReady = (id) => { try { localStorage.setItem(PROFILE_READY_KEY, id); } catch { /* sem armazenamento: só perde o atalho */ } };
const clearProfileReady = () => { try { localStorage.removeItem(PROFILE_READY_KEY); } catch { /* idem */ } };

export async function init() {
    window.addEventListener('senha-redefinida', () => {
      recuperandoSenha = false;
      if (store.currentUser) enterApp();
    });
    const { data: { session } } = await sb.auth.getSession();
    if (session) { store.currentUser = session.user; if (recuperandoSenha) showRecoveryForm(); else enterApp(); }
    else routeLoginScreen();
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') recuperandoSenha = true;
      if (session) {
        store.currentUser = session.user;
        if (recuperandoSenha) showRecoveryForm();
        else if (enteredUserId !== session.user.id) enterApp();   // o mesmo login de novo (aba que volta, token renovado) não refaz a entrada
      }
      else { enteredUserId = null; clearProfileReady(); store.currentUser = null; showLogin(); }
    });
  }

// Os botões só do Guardião já aparecem na entrada (não dependem do banco), para o menu não "crescer" depois que o perfil chega
function showGuardianTools() {
    if (!store.isGuardian) return;
    document.getElementById('guardian-nav-btn').classList.remove('hidden');
    document.getElementById('guardian-badge-char').classList.remove('hidden');
    document.getElementById('notes-guardian-form').classList.remove('hidden');
    document.getElementById('mnav-guardian').classList.remove('hidden');
  }

export function enterApp() {
    enteredUserId = store.currentUser.id;
    store.isGuardian = store.currentUser.email === GUARDIAN_EMAIL;
    document.getElementById('login-screen').style.display = 'none';
    showGuardianTools();
    checkProfileSetup();
  }

// Campanhas e investigadores não dependem do perfil: as consultas saem juntas, e só o desenho da lista de investigadores
// espera as campanhas (os cartões mostram o nome da campanha). Antes era perfil → campanhas → investigadores, um de cada vez.
function startLoadingLists() {
    const campaigns = loadCampaigns();
    return { campaigns, characters: loadMyCharacters(campaigns) };
  }

function showAppShell() {
    document.getElementById('setup-screen').style.display = 'none';
    document.getElementById('app').style.display = 'block';
  }

export async function checkProfileSetup() {
    const uid = store.currentUser.id;
    const lists = startLoadingLists();
    if (profileReadyFor(uid)) showAppShell();
    const { data, error } = await sb.from('profiles').select('*').eq('user_id', uid).maybeSingle();
    if (!store.currentUser || store.currentUser.id !== uid) return;   // saiu do site enquanto o banco respondia

    // Falha de rede não é "perfil vazio": não manda quem já tem conta para a tela de cadastro do perfil.
    // O app abre e o perfil é pedido de novo logo em seguida (finishEnteringApp → loadProfile).
    if (error) showToast(friendlyError(error, 'carregar o seu perfil'), 'error');
    store.profileData = data || {};

    if (!error && (!store.profileData.display_name || !store.profileData.nickname)) {
      clearProfileReady();
      document.getElementById('app').style.display = 'none';
      document.getElementById('setup-screen').style.display = 'flex';
      document.getElementById('setup-avatar-preview').src = store.profileData.avatar_url || defaultAvatarSvg();
      return;
    }

    if (!error) markProfileReady(uid);
    showAppShell();
    finishEnteringApp({ lists, profileLoaded: !error });
  }

// "ctx" só vem da entrada normal (checkProfileSetup): as listas já foram pedidas e o perfil já foi lido.
// Quem chama sem nada (o fim do cadastro do perfil) pede tudo de novo, porque o perfil acabou de mudar.
export function finishEnteringApp(ctx) {
    showGuardianTools();
    const lists = (ctx && ctx.lists) || startLoadingLists();
    loadProfile(ctx && ctx.profileLoaded ? { cached: true } : undefined);
    // Com as listas na tela, baixa em segundo plano a ficha digital (e o Painel, para o Guardião): o primeiro clique já a encontra pronta
    Promise.allSettled([lists.campaigns, lists.characters]).then(() => prefetchLazy('sheet', ...(store.isGuardian ? ['guardian'] : [])));
  }

export function handleSetupAvatarChange(event) {
    const file = event.target.files[0];
    if (!file) return;
    const problem = checkFile(file, { kind: 'image', maxMB: 5 });
    if (problem) { event.target.value = ''; showToast(problem, 'error'); return; }
    store.profileAvatarFile = file;
    const reader = new FileReader();
    reader.onload = (ev) => { document.getElementById('setup-avatar-preview').src = ev.target.result; };
    reader.readAsDataURL(file);
  }

export async function completeSetup() {
    const nameEl = document.getElementById('setup-display-name');
    const nickEl = document.getElementById('setup-nickname');
    const box = document.getElementById('setup-error');
    const name = nameEl.value.trim();
    const nickname = nickEl.value.trim().replace(/^@/, '');
    const bio = document.getElementById('setup-bio').value.trim();
    box.style.display = 'none';
    clearFieldError(nameEl); clearFieldError(nickEl);

    // Mensagens ao lado de cada campo; a caixa de baixo só resume o que falta
    let ok = true;
    if (!name) { nameEl.classList.add('is-invalid'); nameEl.setAttribute('aria-invalid', 'true'); ok = false; }
    if (!nickname) { nickEl.classList.add('is-invalid'); nickEl.setAttribute('aria-invalid', 'true'); ok = false; }
    else if (!/^[\p{L}\p{N}._-]{2,30}$/u.test(nickname)) {
      nickEl.classList.add('is-invalid'); nickEl.setAttribute('aria-invalid', 'true'); ok = false;
      box.innerHTML = '<strong>Apelido inválido</strong><span>Use de 2 a 30 letras, números, ponto, hífen ou _. Sem espaços.</span>';
      box.style.display = 'block';
      return nickEl.focus();
    }
    if (!ok) {
      box.innerHTML = '<strong>Faltam dados</strong><span>Preencha ' + (!name && !nickname ? 'o nome e o apelido' : !name ? 'o nome' : 'o apelido') + ' para continuar.</span>';
      box.style.display = 'block';
      return (!name ? nameEl : nickEl).focus();
    }

    const btn = document.querySelector('#setup-screen .btn-primary');
    await runBusy(btn, 'Salvando…', async () => {
      let avatarUrl = store.profileData.avatar_url || null;
      if (store.profileAvatarFile) {
        const ext = safeFileExt(store.profileAvatarFile);
        const path = `${store.currentUser.id}/profile-avatar.${ext}`;
        const { error: upError } = await sb.storage.from('characters').upload(path, store.profileAvatarFile, { upsert: true });
        if (upError) {
          box.innerHTML = '<strong>Não foi possível enviar a foto</strong><span>' + esc(friendlyError(upError, 'enviar a foto')) + '</span>';
          box.style.display = 'block';
          return;
        }
        const { data: urlData } = sb.storage.from('characters').getPublicUrl(path);
        avatarUrl = urlData.publicUrl + '?t=' + Date.now();
      }

      const { error } = await sb.from('profiles').upsert({
        user_id: store.currentUser.id,
        display_name: name,
        nickname: nickname,
        bio: bio,
        avatar_url: avatarUrl,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

      if (error) {
        box.innerHTML = '<strong>Não foi possível salvar</strong><span>' + esc(friendlyError(error, 'salvar o perfil')) + '</span>';
        box.style.display = 'block';
        return;
      }

      store.profileAvatarFile = null;
      markProfileReady(store.currentUser.id);
      document.getElementById('setup-screen').style.display = 'none';
      document.getElementById('app').style.display = 'block';
      finishEnteringApp();
    });
  }

export function showLogin() {
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('app').style.display = 'none';
    document.getElementById('setup-screen').style.display = 'none';
    const pass = document.getElementById('login-password');
    if (pass) pass.value = '';
    routeLoginScreen();
  }
