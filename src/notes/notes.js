import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { showToast, esc, jsArg, friendlyError, emptyState } from '../lib/utils.js';
import { runBusy, setFieldError, clearFieldError, confirmDialog, registerDirtyCheck } from '../lib/ux.js';

let notesById = {}; // id da nota -> linha mostrada na lista, para editar e para a confirmação de exclusão
let editing = null; // { id, original } enquanto a janela "Editar nota" está aberta

export async function loadNotes() {
    const campaignId = store.currentCampaignId;
    const list = document.getElementById('notes-list');

    if (!campaignId) {
      list.innerHTML = emptyState('Nenhuma campanha selecionada', 'Volte e escolha uma campanha.');
      return;
    }

    const { data, error } = await sb.from('notes').select('*').eq('campaign_id', campaignId).order('created_at', { ascending: false });
    if (error) {
      list.innerHTML = emptyState('Não foi possível carregar as notas', friendlyError(error, 'carregar as notas'),
        '<button class="btn-small primary-small" onclick="loadNotes()">Tentar de novo</button>');
      return;
    }

    if (!data || data.length === 0) {
      list.innerHTML = emptyState('Ainda não há notas nesta campanha', store.isGuardian ? 'Use o formulário acima para publicar a primeira.' : 'O Guardião publica aqui o resumo de cada sessão.');
      return;
    }

    notesById = {};
    data.forEach(n => { notesById[n.id] = n; });
    list.innerHTML = data.map(n => {
      const date = `<div class="note-date">${new Date(n.created_at).toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' })}</div>`;
      // O Guardião ganha os botões de editar e excluir ao lado da data; para os outros o cartão fica como era
      const foot = store.isGuardian
        ? `<div class="note-foot">
            <div class="note-actions">
              <button type="button" class="btn-small" data-edit-note="${esc(n.id)}" onclick="openEditNote(${jsArg(n.id)})" aria-label="Editar a nota ${esc(n.title)}">Editar nota</button>
              <button type="button" class="btn-small btn-danger" onclick="deleteNote(${jsArg(n.id)})" aria-label="Excluir a nota ${esc(n.title)}">Excluir nota</button>
            </div>
            ${date}
          </div>`
        : date;
      return `
      <article class="note-card">
        <div class="note-session">${esc(n.session || 'Nota geral')}</div>
        <h4 class="note-title">${esc(n.title)}</h4>
        <div class="note-content">${esc(n.content)}</div>
        ${foot}
      </article>
    `;
    }).join('');
  }

export async function deleteNote(id) {
    if (!store.isGuardian) return;
    const title = (notesById[id] && notesById[id].title) || 'esta nota';
    const ok = await confirmDialog({
      title: `Excluir a nota “${title}”?`,
      text: 'A nota some da campanha para todos os jogadores e não dá para desfazer.',
      confirmLabel: 'Sim, excluir a nota',
      cancelLabel: 'Não, voltar',
      danger: true,
    });
    if (!ok) return;
    // .select('id') confirma que a nota foi mesmo apagada (sem permissão, o Supabase devolve "sucesso" com 0 linhas)
    const { data, error } = await sb.from('notes').delete().eq('id', id).select('id');
    if (error) { showToast(friendlyError(error, 'excluir a nota'), 'error'); return; }
    if (!data || !data.length) { showToast('A nota não foi excluída: ela já não existe ou o banco não permitiu.', 'error'); }
    else showToast('Nota excluída.', 'success');
    loadNotes();
  }

// ---------- Editar uma nota já publicada (janela #edit-note-modal) ----------

const editField = (name) => document.getElementById('edit-note-' + name);
const readEditFields = () => ({ session: editField('session').value.trim(), title: editField('title').value.trim(), content: editField('content').value.trim() });
const sameFields = (a, b) => Object.keys(a).every(k => a[k] === b[k]);
const isSavingEdit = () => !!editField('save-btn').dataset.busy;

// Há texto mudado na janela que ainda não foi gravado?
const editIsDirty = () => !!editing && !sameFields(readEditFields(), editing.original);
registerDirtyCheck(editIsDirty);

export function openEditNote(id) {
    if (!store.isGuardian) return;
    const note = notesById[id];
    if (!note) { showToast('Essa nota não está mais na lista.', 'error'); return; }
    editField('session').value = note.session || '';
    editField('title').value = note.title || '';
    editField('content').value = note.content || '';
    clearFieldError(editField('title')); clearFieldError(editField('content'));
    // A comparação é com o que os campos mostram (o navegador normaliza as quebras de linha)
    editing = { id: note.id, original: readEditFields() };
    document.getElementById('edit-note-modal').classList.add('open');
    editField('content').scrollTop = 0;
  }

function hideEditNote() {
    editing = null;
    document.getElementById('edit-note-modal').classList.remove('open');
  }

// Cancelar, ✕, Esc e clique fora: com alterações, pergunta antes de jogar o texto fora
export async function closeEditNoteModal() {
    if (!editing || isSavingEdit()) return;
    if (editIsDirty()) {
      const ok = await confirmDialog({
        title: 'Descartar as alterações?',
        text: 'O que você mudou nesta nota ainda não foi salvo.',
        confirmLabel: 'Sim, descartar',
        cancelLabel: 'Não, continuar editando',
        danger: true,
      });
      if (!ok) { editField('content').focus(); return; }
    }
    hideEditNote();
  }

export async function saveNoteEdit() {
    if (!store.isGuardian || !editing) return;
    const { id, original } = editing;
    const titleEl = editField('title');
    const contentEl = editField('content');
    const fields = readEditFields();
    titleEl.dataset.errorId = contentEl.dataset.errorId = 'edit-note-error';
    clearFieldError(titleEl); clearFieldError(contentEl);

    if (!fields.title || !fields.content) {
      const missing = !fields.title && !fields.content ? 'o título e o texto' : !fields.title ? 'o título' : 'o texto';
      const bad = !fields.title ? titleEl : contentEl;
      setFieldError(bad, `Preencha ${missing} da nota.`, 'edit-note-error');
      if (!fields.title) titleEl.classList.add('is-invalid');
      if (!fields.content) contentEl.classList.add('is-invalid');
      bad.focus();
      return;
    }
    if (sameFields(fields, original)) { hideEditNote(); return; } // nada mudou: só fecha

    let saved = false;
    await runBusy(editField('save-btn'), 'Salvando…', async () => {
      // .select('id') confirma que a nota mudou mesmo (sem permissão, o Supabase devolve "sucesso" com 0 linhas)
      const { data, error } = await sb.from('notes').update(fields).eq('id', id).select('id');
      // Em caso de falha a janela continua aberta, com o texto, para tentar de novo
      if (error) { showToast(friendlyError(error, 'salvar a nota'), 'error'); return; }
      if (!data || !data.length) { showToast('A nota não foi salva: ela já não existe ou o banco não permitiu.', 'error'); return; }
      saved = true;
    });
    if (!saved) return;
    hideEditNote();
    showToast('Nota atualizada.', 'success');
    await loadNotes();
    // A lista foi redesenhada: devolve o foco ao botão da mesma nota
    const btn = [...document.querySelectorAll('#notes-list [data-edit-note]')].find(b => b.dataset.editNote === String(id));
    if (btn) btn.focus({ preventScroll: true });
  }

export async function saveNote() {
    const campaignId = store.currentCampaignId;
    if (!campaignId) { showToast('Escolha uma campanha antes de publicar uma nota.', 'error'); return; }

    const titleEl = document.getElementById('note-title');
    const contentEl = document.getElementById('note-content');
    const session = document.getElementById('note-session').value.trim();
    const title = titleEl.value.trim();
    const content = contentEl.value.trim();
    titleEl.dataset.errorId = contentEl.dataset.errorId = 'note-error';
    clearFieldError(titleEl); clearFieldError(contentEl);

    if (!title || !content) {
      const missing = !title && !content ? 'o título e o texto' : !title ? 'o título' : 'o texto';
      const bad = !title ? titleEl : contentEl;
      setFieldError(bad, `Preencha ${missing} da nota.`, 'note-error');
      if (!title) titleEl.classList.add('is-invalid');
      if (!content) contentEl.classList.add('is-invalid');
      bad.focus();
      return;
    }

    await runBusy(document.getElementById('note-save-btn'), 'Publicando…', async () => {
      const { error } = await sb.from('notes').insert({ session, title, content, author_id: store.currentUser.id, campaign_id: campaignId });
      if (error) { showToast(friendlyError(error, 'publicar a nota'), 'error'); return; }
      showToast('Nota publicada.', 'success');
      document.getElementById('note-session').value = '';
      titleEl.value = '';
      contentEl.value = '';
      loadNotes();
    });
  }
