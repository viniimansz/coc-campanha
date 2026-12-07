import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { showToast, defaultAvatarSvg, esc, safeUrl, jsArg, friendlyError, emptyState, checkFile, safeFileExt } from '../lib/utils.js';
import { runBusy, setFieldError, clearFieldError, registerDirtyCheck } from '../lib/ux.js';
import { loadMyCharacters } from '../characters/characters.js';

// Alterações no perfil ainda não salvas
let profileDirty = false;
registerDirtyCheck(() => profileDirty && !document.getElementById('profile-edit-card').classList.contains('hidden'));
document.getElementById('profile-edit-card').addEventListener('input', () => { profileDirty = true; });

// { cached: true }: a entrada no site acabou de ler o perfil (store.profileData), então não pede de novo ao banco.
// Sem argumento (clicar em "Cancelar", abrir a página Perfil) lê do banco, como sempre.
export async function loadProfile(opts) {
    if (opts && opts.cached === true) {
      store.profileData = store.profileData || {};
    } else {
      const { data } = await sb.from('profiles').select('*').eq('user_id', store.currentUser.id).maybeSingle();
      store.profileData = data || {};
    }
    store.profileAvatarFile = null;
    store.profileCoverFile = null;
    profileDirty = false;

    const avatarUrl = store.profileData.avatar_url || defaultAvatarSvg();
    document.getElementById('nav-profile-avatar').src = avatarUrl;
    document.getElementById('mnav-profile-avatar').src = avatarUrl;
    document.getElementById('profile-avatar-big').src = avatarUrl;

    document.getElementById('profile-display-name').value = store.profileData.display_name || '';
    document.getElementById('profile-nickname').value = store.profileData.nickname || '';
    document.getElementById('profile-bio').value = store.profileData.bio || '';
    clearFieldError(document.getElementById('profile-display-name'));
    clearFieldError(document.getElementById('profile-nickname'));

    document.getElementById('profile-display-name-view').textContent = store.profileData.display_name || store.currentUser.email.split('@')[0];
    document.getElementById('profile-nickname-view').textContent = store.profileData.nickname ? '@' + store.profileData.nickname.replace(/^@/, '') : '';
    document.getElementById('profile-bio-view').textContent = store.profileData.bio || '';

    const coverContainer = document.getElementById('profile-cover-container');
    if (store.profileData.cover_url) {
      coverContainer.innerHTML = `<img class="profile-cover" src="${esc(safeUrl(store.profileData.cover_url))}" alt="Capa do perfil" />`;
    } else {
      coverContainer.innerHTML = `<div class="profile-cover-placeholder">Sem capa definida</div>`;
    }

    // Na entrada ({ cached: true }) a página Perfil nem está aberta, e os investigadores já estão sendo pedidos: sem pedir de novo.
    // (Abrir a página Perfil chama loadProfile() sem argumento e monta a lista nessa hora.)
    if (!(opts && opts.cached === true)) loadProfileCharGrid();
    setProfileEditMode(false);
  }

export function setProfileEditMode(editing) {
    document.getElementById('profile-edit-card').classList.toggle('hidden', !editing);
    document.getElementById('profile-cover-edit-btn').classList.toggle('hidden', !editing);
    document.getElementById('profile-avatar-edit-btn').classList.toggle('hidden', !editing);
    const toggle = document.getElementById('profile-edit-toggle-btn');
    toggle.textContent = editing ? 'Cancelar' : 'Editar perfil';
    toggle.setAttribute('onclick', editing ? 'loadProfile()' : 'toggleProfileEditMode()');
    if (editing) document.getElementById('profile-display-name').focus({ preventScroll: true });
  }

export function toggleProfileEditMode() {
    setProfileEditMode(true);
  }

export function handleProfileAvatarChange(event) {
    const file = event.target.files[0];
    if (!file) return;
    const problem = checkFile(file, { kind: 'image', maxMB: 5 });
    if (problem) { event.target.value = ''; showToast(problem, 'error'); return; }
    store.profileAvatarFile = file;
    profileDirty = true;
    const reader = new FileReader();
    reader.onload = (ev) => {
      document.getElementById('profile-avatar-big').src = ev.target.result;
      document.getElementById('nav-profile-avatar').src = ev.target.result;
      document.getElementById('mnav-profile-avatar').src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

export function handleCoverChange(event) {
    const file = event.target.files[0];
    if (!file) return;
    const problem = checkFile(file, { kind: 'image', maxMB: 8 });
    if (problem) { event.target.value = ''; showToast(problem, 'error'); return; }
    store.profileCoverFile = file;
    profileDirty = true;
    const reader = new FileReader();
    reader.onload = (ev) => {
      document.getElementById('profile-cover-container').innerHTML = `<img class="profile-cover" src="${ev.target.result}" alt="Nova capa (ainda não salva)" />`;
    };
    reader.readAsDataURL(file);
  }

export async function saveProfile() {
    const nameEl = document.getElementById('profile-display-name');
    const nickEl = document.getElementById('profile-nickname');
    const name = nameEl.value.trim();
    const nickname = nickEl.value.trim().replace(/^@/, '');
    clearFieldError(nameEl); clearFieldError(nickEl);

    let ok = true;
    if (!name) { setFieldError(nameEl, 'O nome não pode ficar vazio.', 'profile-error'); ok = false; }
    if (!nickname) { setFieldError(nickEl, 'O apelido não pode ficar vazio.', 'profile-error'); ok = false; }
    else if (!/^[\p{L}\p{N}._-]{2,30}$/u.test(nickname)) { setFieldError(nickEl, 'Use de 2 a 30 letras, números, ponto, hífen ou _. Sem espaços.', 'profile-error'); ok = false; }
    if (!ok) { (nameEl.getAttribute('aria-invalid') ? nameEl : nickEl).focus(); return; }

    await runBusy(document.getElementById('profile-save-btn'), 'Salvando…', async () => {
      let avatarUrl = store.profileData.avatar_url || null;
      let coverUrl = store.profileData.cover_url || null;

      if (store.profileAvatarFile) {
        const ext = safeFileExt(store.profileAvatarFile);
        const path = `${store.currentUser.id}/profile-avatar.${ext}`;
        const { error: upErr } = await sb.storage.from('characters').upload(path, store.profileAvatarFile, { upsert: true });
        if (upErr) { showToast(friendlyError(upErr, 'enviar a foto'), 'error'); return; }
        const { data: urlData } = sb.storage.from('characters').getPublicUrl(path);
        avatarUrl = urlData.publicUrl + '?t=' + Date.now();
      }

      if (store.profileCoverFile) {
        const ext = safeFileExt(store.profileCoverFile);
        const path = `${store.currentUser.id}/profile-cover.${ext}`;
        const { error: upErr } = await sb.storage.from('characters').upload(path, store.profileCoverFile, { upsert: true });
        if (upErr) { showToast(friendlyError(upErr, 'enviar a capa'), 'error'); return; }
        const { data: urlData } = sb.storage.from('characters').getPublicUrl(path);
        coverUrl = urlData.publicUrl + '?t=' + Date.now();
      }

      const payload = {
        user_id: store.currentUser.id,
        display_name: name,
        nickname: nickname,
        bio: document.getElementById('profile-bio').value.trim(),
        avatar_url: avatarUrl,
        cover_url: coverUrl,
        updated_at: new Date().toISOString(),
      };

      const { error } = await sb.from('profiles').upsert(payload, { onConflict: 'user_id' });

      if (error) { showToast(friendlyError(error, 'salvar o perfil'), 'error'); return; }
      showToast('Perfil salvo.', 'success');
      store.profileAvatarFile = null;
      store.profileCoverFile = null;
      profileDirty = false;
      await loadProfile();
    });
  }

export async function loadProfileCharGrid() {
    const grid = document.getElementById('profile-char-grid');
    if (!store.myCharacters || store.myCharacters.length === 0) {
      await loadMyCharacters();
    }
    if (!store.myCharacters || store.myCharacters.length === 0) {
      grid.innerHTML = emptyState('Você ainda não criou investigadores', 'Abra a página Investigadores para criar o primeiro.');
      return;
    }
    grid.innerHTML = store.myCharacters.map(c => {
      const campaign = store.allCampaigns.find(camp => camp.id === c.campaign_id);
      return `
        <div class="char-list-card" onclick="showPage('character'); openCharEditor(${jsArg(c.id)})" aria-label="Abrir ${esc(c.name || 'investigador sem nome')}">
          ${c.avatar_url ? `<img class="char-list-card-img" src="${esc(safeUrl(c.avatar_url))}" alt="" />` : `<div class="char-list-card-img-placeholder" aria-hidden="true">👤</div>`}
          <div class="char-list-card-body">
            <div class="char-list-card-name">${esc(c.name || '(sem nome)')}</div>
            <div class="char-list-card-camp ${campaign ? '' : 'none'}">${esc(campaign ? campaign.name : 'Sem campanha')}</div>
          </div>
        </div>
      `;
    }).join('');
  }
