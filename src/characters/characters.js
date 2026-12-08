import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { MAX_CHARACTERS } from '../lib/supabaseClient.js';
import { showToast, esc, safeUrl, jsArg, friendlyError, emptyState, checkFile, safeFileExt } from '../lib/utils.js';
import { confirmDialog, runBusy, setFieldError, clearFieldError, registerDirtyCheck } from '../lib/ux.js';
import { cropPhoto } from '../lib/photoCrop.js';

let avatarFile = null;       // a foto já ajustada (JPEG), esperando ser enviada ao salvar
let avatarOriginal = null;   // o arquivo que a pessoa escolheu, antes do ajuste: permite ajustar de novo sem escolher outra vez

// A foto passa pelo ajuste (lib/photoCrop.js) e sai pequena (até 640 px de largura), então aceitamos arquivos grandes de câmera
const AVATAR_MAX_MB = 20;

let fichaFile = null;

let currentFichaUrl = null;

let charPendingDelete = null;

// Há alterações no editor que ainda não foram salvas?
let charDirty = false;
registerDirtyCheck(() => charDirty && document.getElementById('char-editor').classList.contains('open'));
['input', 'change'].forEach(evt => document.getElementById('char-editor').addEventListener(evt, (e) => {
    if (e.target.matches('input, select, textarea')) charDirty = true;
  }));

// "after" (opcional): uma promessa que precisa terminar antes de desenhar a lista, no caso as campanhas, cujo nome aparece
// nos cartões. A consulta sai agora, em paralelo; só o desenho espera.
export async function loadMyCharacters(after) {
    const query = sb.from('characters').select('*').eq('user_id', store.currentUser.id).order('created_at', { ascending: true });
    const [{ data, error }] = await Promise.all([query, after && after.catch ? after.catch(() => {}) : after]);
    if (error) {
      // Tira o "Carregando…" do contador: senão ele ficaria na tela ao lado da mensagem de erro
      document.getElementById('char-count-note').textContent = '';
      document.getElementById('char-list-grid').innerHTML = emptyState('Não foi possível carregar seus investigadores', friendlyError(error, 'carregar os investigadores'),
        '<button class="btn-small primary-small" onclick="loadMyCharacters()">Tentar de novo</button>');
      return;
    }
    store.myCharacters = data || [];
    renderCharList();
  }

export function renderCharList() {
    const grid = document.getElementById('char-list-grid');
    const note = document.getElementById('char-count-note');
    const total = store.myCharacters.length;
    note.textContent = total >= MAX_CHARACTERS
      ? `Você chegou ao limite de ${MAX_CHARACTERS} investigadores. Exclua um para criar outro.`
      : `${total} de ${MAX_CHARACTERS} investigadores criados.`;

    let html = '';
    if (total === 0) {
      html += emptyState('Você ainda não tem nenhum investigador', 'Clique em “Novo investigador” para criar o primeiro.');
    }
    html += store.myCharacters.map(c => {
      const campaign = store.allCampaigns.find(camp => camp.id === c.campaign_id);
      return `
        <div class="char-list-card" onclick="openCharEditor(${jsArg(c.id)})" aria-label="Abrir ${esc(c.name || 'investigador sem nome')}">
          ${c.avatar_url ? `<img class="char-list-card-img" src="${esc(safeUrl(c.avatar_url))}" alt="" />` : `<div class="char-list-card-img-placeholder" aria-hidden="true">👤</div>`}
          <div class="char-list-card-body">
            <div class="char-list-card-name">${esc(c.name || '(sem nome)')}</div>
            <div class="char-list-card-camp ${campaign ? '' : 'none'}">${esc(campaign ? campaign.name : 'Sem campanha')}</div>
          </div>
        </div>
      `;
    }).join('');

    if (total < MAX_CHARACTERS) {
      html += `
        <div class="char-list-card-new" onclick="openCharEditor(null)" aria-label="Criar novo investigador">
          <span class="icon" aria-hidden="true">+</span>
          <span class="label">Novo investigador</span>
        </div>
      `;
    }

    grid.innerHTML = html;
  }

// A caixa da foto no editor: a foto (ou o espaço para adicionar uma), o campo de arquivo escondido e, havendo foto, o botão de ajustar.
// `src` já vem seguro (safeUrl) ou como data: da foto recém-ajustada.
function avatarBoxHtml(src, alt) {
    const photo = src
      ? `<img src="${src}" class="char-avatar" alt="${alt}" role="button" tabindex="0" onclick="document.getElementById('avatar-input').click()" />`
      : `<div class="char-avatar-placeholder" role="button" tabindex="0" onclick="document.getElementById('avatar-input').click()">
        <span class="icon" aria-hidden="true">🖼</span><span>Clique para<br>adicionar foto</span>
      </div>`;
    return `
      ${photo}
      <input type="file" id="avatar-input" accept="image/*" class="hidden" onchange="handleAvatarChange(event)" />
      ${src ? '<button type="button" class="btn-small char-avatar-adjust" onclick="adjustCharPhoto()">Ajustar foto</button>' : ''}
    `;
  }

export function openCharEditor(id) {
    store.editingCharId = id;
    avatarFile = null;
    avatarOriginal = null;
    fichaFile = null;
    currentFichaUrl = null;

    document.getElementById('char-list-view').classList.add('hidden');
    document.getElementById('char-editor').classList.add('open');

    // reset campos
    ['char-name', 'char-occupation', 'char-age', 'char-gender', 'char-birthplace', 'char-residence'].forEach(fid => {
      const el = document.getElementById(fid);
      el.value = '';
      clearFieldError(el);
    });
    document.getElementById('avatar-container').innerHTML = avatarBoxHtml('', '');
    document.getElementById('ficha-upload-area').classList.remove('hidden');
    document.getElementById('ficha-uploaded').classList.add('hidden');
    document.getElementById('btn-delete-char').classList.add('hidden');

    populateCharCampaignSelect(null);

    const sheetBtn = document.getElementById('btn-open-sheet');
    sheetBtn.disabled = false;
    sheetBtn.textContent = 'Criar ficha digital';
    sheetBtn.setAttribute('onclick', 'openSheetWizard()');
    sheetBtn.title = '';

    if (id) {
      const c = store.myCharacters.find(ch => ch.id === id);
      if (c) {
        document.getElementById('char-name').value = c.name || '';
        document.getElementById('char-occupation').value = c.occupation || '';
        document.getElementById('char-age').value = c.age || '';
        document.getElementById('char-gender').value = c.gender || '';
        document.getElementById('char-birthplace').value = c.birthplace || '';
        document.getElementById('char-residence').value = c.residence || '';
        populateCharCampaignSelect(c.campaign_id);

        if (c.avatar_url) {
          document.getElementById('avatar-container').innerHTML = avatarBoxHtml(esc(safeUrl(c.avatar_url)), 'Foto do investigador. Clique para trocar');
        }
        if (c.ficha_url) {
          currentFichaUrl = c.ficha_url;
          document.getElementById('ficha-upload-area').classList.add('hidden');
          document.getElementById('ficha-uploaded').classList.remove('hidden');
          document.getElementById('ficha-name').textContent = c.ficha_name || 'ficha.pdf';
        }
        document.getElementById('btn-delete-char').classList.remove('hidden');

        checkExistingSheet(id);
      }
    } else {
      // Evita erro: a ficha digital precisa de um investigador já salvo
      sheetBtn.disabled = true;
      sheetBtn.textContent = 'Salve o investigador para criar a ficha';
      sheetBtn.title = 'Escreva o nome e clique em “Salvar investigador” primeiro.';
    }

    charDirty = false;
    document.getElementById('char-name').focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }

export async function checkExistingSheet(charId) {
    const { data } = await sb.from('coc_sheets').select('id').eq('character_id', charId).maybeSingle();
    const sheetBtn = document.getElementById('btn-open-sheet');
    sheetBtn.disabled = false;
    sheetBtn.title = '';
    if (data) {
      sheetBtn.textContent = 'Ver ficha digital';
      sheetBtn.setAttribute('onclick', `openSheetViewer('${charId}')`);
    } else {
      sheetBtn.textContent = 'Criar ficha digital';
      sheetBtn.setAttribute('onclick', 'openSheetWizard()');
    }
  }

export function closeCharEditor() {
    store.editingCharId = null;
    charDirty = false;
    document.getElementById('char-editor').classList.remove('open');
    document.getElementById('char-list-view').classList.remove('hidden');
  }

// "Voltar à lista" pergunta antes de descartar o que foi digitado
export async function requestCloseCharEditor() {
    if (charDirty) {
      const leave = await confirmDialog({
        title: 'Sair sem salvar?',
        text: 'Você mudou alguns campos e ainda não salvou. Se sair agora, essas mudanças serão perdidas.',
        confirmLabel: 'Sair sem salvar',
        cancelLabel: 'Continuar editando',
        danger: true,
      });
      if (!leave) return;
    }
    closeCharEditor();
  }

// Escolheu um arquivo: abre o ajuste (arrastar e aumentar/diminuir até a foto encaixar) antes de guardar a foto
export async function handleAvatarChange(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    // O ouvinte do editor marca "alterado" a cada change, até quando a pessoa cancela o ajuste: guarda o estado de antes para devolver
    const wasDirty = charDirty;
    const problem = checkFile(file, { kind: 'image', maxMB: AVATAR_MAX_MB });
    if (problem) { input.value = ''; showToast(problem, 'error'); charDirty = wasDirty; return; }
    const adjusted = await cropPhoto(file);
    input.value = '';   // deixa escolher o mesmo arquivo de novo depois de cancelar
    if (!adjusted) { charDirty = wasDirty; return; }   // cancelou (ou a foto não abriu): fica a foto que já estava
    avatarOriginal = file;
    applyAdjustedAvatar(adjusted);
  }

// Guarda a foto ajustada (vai para o Storage ao salvar) e mostra como ficou
function applyAdjustedAvatar(adjusted) {
    avatarFile = adjusted;
    charDirty = true;
    const reader = new FileReader();
    reader.onload = (ev) => {
      document.getElementById('avatar-container').innerHTML = avatarBoxHtml(ev.target.result, 'Foto escolhida. Clique para trocar');
    };
    reader.readAsDataURL(adjusted);
  }

// Botão "Ajustar foto": reabre o ajuste. Na foto que acabou de ser escolhida, parte do arquivo original (dá para diminuir e
// reenquadrar à vontade); na foto já salva, parte da própria foto salva (só dá para aproximar e mover o que já está nela).
export async function adjustCharPhoto() {
    let source = avatarOriginal;
    if (!source) {
      const img = document.querySelector('#avatar-container .char-avatar');
      source = img && img.getAttribute('src');
    }
    if (!source) return;
    const adjusted = await cropPhoto(source);
    if (adjusted) applyAdjustedAvatar(adjusted);
  }

export function handleFichaChange(event) {
    const file = event.target.files[0];
    if (!file) return;
    const problem = checkFile(file, { kind: 'pdf', maxMB: 10 });
    if (problem) { event.target.value = ''; showToast(problem, 'error'); return; }
    fichaFile = file;
    charDirty = true;
    document.getElementById('ficha-upload-area').classList.add('hidden');
    document.getElementById('ficha-uploaded').classList.remove('hidden');
    document.getElementById('ficha-name').textContent = file.name;
  }

export function openFicha() { const url = safeUrl(currentFichaUrl); if (url) window.open(url, '_blank', 'noopener'); }

export async function saveCharacter() {
    if (!store.editingCharId && store.myCharacters.length >= MAX_CHARACTERS) {
      showToast(`Você já tem ${MAX_CHARACTERS} investigadores, que é o limite. Exclua um para criar outro.`, 'error');
      return;
    }

    const nameEl = document.getElementById('char-name');
    clearFieldError(nameEl);
    if (!nameEl.value.trim()) {
      setFieldError(nameEl, 'Dê um nome ao investigador para poder salvar.');
      nameEl.focus();
      return;
    }

    const btn = document.getElementById('btn-save-char');
    await runBusy(btn, 'Salvando…', async () => {
      const charId = store.editingCharId || crypto.randomUUID();
      let avatarUrl = null, fichaUrl = null, fichaName = null;

      if (avatarFile) {
        const ext = safeFileExt(avatarFile);
        const path = `${store.currentUser.id}/${charId}/avatar.${ext}`;
        const { error: upErr } = await sb.storage.from('characters').upload(path, avatarFile, { upsert: true });
        if (upErr) { showToast(friendlyError(upErr, 'enviar a foto'), 'error'); return; }
        const { data: urlData } = sb.storage.from('characters').getPublicUrl(path);
        avatarUrl = urlData.publicUrl + '?t=' + Date.now();
      }

      if (fichaFile) {
        const path = `${store.currentUser.id}/${charId}/ficha.pdf`;
        const { error: upErr } = await sb.storage.from('characters').upload(path, fichaFile, { upsert: true, contentType: 'application/pdf' });
        if (upErr) { showToast(friendlyError(upErr, 'enviar o PDF'), 'error'); return; }
        const { data: urlData } = sb.storage.from('characters').getPublicUrl(path);
        fichaUrl = urlData.publicUrl;
        fichaName = fichaFile.name;
        currentFichaUrl = fichaUrl;
      }

      const campaignVal = document.getElementById('char-campaign').value;

      const payload = {
        id: charId,
        user_id: store.currentUser.id,
        user_email: store.currentUser.email,
        campaign_id: campaignVal || null,
        name: nameEl.value.trim(),
        occupation: document.getElementById('char-occupation').value.trim(),
        age: document.getElementById('char-age').value.trim(),
        gender: document.getElementById('char-gender').value.trim(),
        birthplace: document.getElementById('char-birthplace').value.trim(),
        residence: document.getElementById('char-residence').value.trim(),
        updated_at: new Date().toISOString(),
      };

      if (avatarUrl) payload.avatar_url = avatarUrl;
      if (fichaUrl) { payload.ficha_url = fichaUrl; payload.ficha_name = fichaName; }

      const { error } = await sb.from('characters').upsert(payload, { onConflict: 'id' });
      if (error) { showToast(friendlyError(error, 'salvar o investigador'), 'error'); return; }

      const wasNew = !store.editingCharId;
      store.editingCharId = charId;
      charDirty = false;
      avatarFile = null;
      fichaFile = null;
      document.getElementById('btn-delete-char').classList.remove('hidden');
      await loadMyCharacters();
      // Primeiro salvamento: libera o botão da ficha e mostra o próximo passo
      checkExistingSheet(charId);
      showToast(wasNew ? `“${payload.name}” foi salvo. Agora você pode criar a ficha digital.` : `“${payload.name}” foi salvo.`, 'success');
    });
  }

export function confirmDeleteCharacter() {
    charPendingDelete = store.editingCharId;
    const c = store.myCharacters.find(ch => ch.id === charPendingDelete);
    document.getElementById('confirm-modal-title').textContent = `Excluir ${c && c.name ? '“' + c.name + '”' : 'este investigador'}?`;
    document.getElementById('confirm-modal').classList.add('open');
    document.getElementById('confirm-modal-cancel').focus();
  }

export function closeConfirmModal() {
    document.getElementById('confirm-modal').classList.remove('open');
    charPendingDelete = null;
  }

export async function deleteCharacter() {
    if (!charPendingDelete) return;
    const id = charPendingDelete;
    const { error } = await sb.from('characters').delete().eq('id', id);
    closeConfirmModal();
    if (error) { showToast(friendlyError(error, 'excluir o investigador'), 'error'); return; }
    showToast('Investigador excluído.', 'success');
    closeCharEditor();
    await loadMyCharacters();
  }
