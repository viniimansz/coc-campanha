import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { showToast, esc, jsArg, friendlyError, emptyState } from '../lib/utils.js';
import { runBusy, setFieldError, clearFieldError, confirmDialog } from '../lib/ux.js';

let noteTitles = {}; // id da nota -> título, para a confirmação de exclusão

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

    noteTitles = {};
    data.forEach(n => { noteTitles[n.id] = n.title; });
    list.innerHTML = data.map(n => {
      const date = `<div class="note-date">${new Date(n.created_at).toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' })}</div>`;
      // O Guardião ganha o botão de excluir ao lado da data; para os outros o cartão fica como era
      const foot = store.isGuardian
        ? `<div class="note-foot">
            <button type="button" class="btn-small btn-danger" onclick="deleteNote(${jsArg(n.id)})" aria-label="Excluir a nota ${esc(n.title)}">Excluir nota</button>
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
    const title = noteTitles[id] || 'esta nota';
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
