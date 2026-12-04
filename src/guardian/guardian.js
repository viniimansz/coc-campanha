import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { loadCampaigns } from '../campaigns/campaigns.js';
import { showToast, esc, safeUrl, jsArg, friendlyError, emptyState } from '../lib/utils.js';
import { fetchCharIdsWithSheet } from '../sheet/sheetViewer.js';
import { confirmDialog, runBusy } from '../lib/ux.js';

let guardianProfilesById = {};
let guardianSheetCharIds = new Set(); // investigadores que já têm ficha digital
let guardianAccounts = [];            // contas cadastradas (função guardiao_listar_contas do banco)



export async function loadGuardianPanel() {
    loadGuardianAccounts(); // a lista de contas carrega ao lado, sem travar o resto do painel
    await loadCampaigns();
    loadGuardianRolls();    // o histórico de rolagens também (precisa das campanhas já carregadas, para o filtro)
    const { data: chars, error } = await sb.from('characters').select('*');
    const container = document.getElementById('guardian-campaigns');

    if (error) {
      container.innerHTML = emptyState('Não foi possível carregar o painel', friendlyError(error, 'carregar o painel'),
        '<button class="btn-small primary-small" onclick="loadGuardianPanel()">Tentar de novo</button>');
      return;
    }

    const userIds = [...new Set((chars || []).map(c => c.user_id).filter(Boolean))];
    guardianProfilesById = {};
    if (userIds.length) {
      const { data: profs } = await sb.from('profiles').select('user_id, nickname, display_name').in('user_id', userIds);
      (profs || []).forEach(p => { guardianProfilesById[p.user_id] = p; });
    }
    guardianSheetCharIds = await fetchCharIdsWithSheet((chars || []).map(c => c.id));

    if (!store.allCampaigns.length) {
      container.innerHTML = emptyState('Nenhuma campanha criada ainda', 'Use o formulário acima para criar a primeira.');
      return;
    }

    let html = '';
    store.allCampaigns.forEach(camp => {
      const campChars = (chars || []).filter(c => c.campaign_id === camp.id);
      html += `
        <div class="guardian-section-title guardian-section-row">
          <span>${esc(camp.name)} <span class="guardian-count">(${campChars.length} investigador${campChars.length === 1 ? '' : 'es'})</span></span>
          <button class="btn-small" onclick="openEditCampaignModal(${jsArg(camp.id)})">Editar campanha</button>
        </div>
        <div class="guardian-grid">
      `;
      if (campChars.length === 0) {
        html += emptyState('Nenhum investigador nesta campanha', 'Use o seletor de campanha em um investigador abaixo para trazê-lo para cá.');
      } else {
        html += campChars.map(c => playerCardHtml(c)).join('');
      }
      html += '</div>';
    });

    const unassigned = (chars || []).filter(c => !c.campaign_id);
    if (unassigned.length > 0) {
      html += `
        <div class="guardian-section-title">Sem campanha <span class="guardian-count">(${unassigned.length})</span></div>
        <div class="guardian-grid">
          ${unassigned.map(c => playerCardHtml(c)).join('')}
        </div>
      `;
    }

    container.innerHTML = html;
  }

// Botões de ficha de um investigador: a ficha digital (do próprio site) e/ou o PDF enviado pelo jogador
function guardianSheetActions(c) {
    const digital = guardianSheetCharIds.has(c.id);
    const parts = [];
    if (digital) parts.push(`<button class="btn-small primary-small" onclick="openSheetViewer(${jsArg(c.id)})" aria-label="Abrir a ficha digital de ${esc(c.name || 'investigador sem nome')}">Abrir ficha digital</button>`);
    if (c.ficha_url) parts.push(`<button class="btn-small ${digital ? '' : 'primary-small'}" onclick="window.open(${jsArg(safeUrl(c.ficha_url))}, '_blank', 'noopener')">Ver ficha em PDF</button>`);
    return parts.join('') || '<span class="guardian-nosheet">Sem ficha ainda</span>';
  }

export function playerCardHtml(c) {
    const prof = guardianProfilesById[c.user_id];
    const playerLabel = prof && prof.display_name
      ? (prof.nickname ? `${prof.display_name} (@${prof.nickname})` : prof.display_name)
      : (c.user_email ? c.user_email.split('@')[0] : 'jogador desconhecido');
    const campaignOptions = ['<option value="">Sem campanha</option>']
      .concat(store.allCampaigns.map(camp => `<option value="${esc(camp.id)}" ${camp.id === c.campaign_id ? 'selected' : ''}>${esc(camp.name)}</option>`))
      .join('');
    return `
      <div class="player-card" data-search="${esc((c.name || '') + ' ' + playerLabel + ' ' + (c.occupation || ''))}">
        <div onclick="openPlayerModal(${jsArg(c)})" aria-label="Ver os dados de ${esc(c.name || 'investigador sem nome')}">
          ${c.avatar_url ? `<img class="player-card-img" src="${esc(safeUrl(c.avatar_url))}" alt="" />` : `<div class="player-card-img-placeholder" aria-hidden="true">👤</div>`}
        </div>
        <div class="player-card-body">
          <div class="player-card-owner">Jogador: ${esc(playerLabel)}</div>
          <div class="player-card-name">${esc(c.name || '(sem nome)')}</div>
          <div class="player-card-occupation">${esc(c.occupation || '—')}</div>
          <label class="visually-hidden" for="assign-${esc(c.id)}">Campanha de ${esc(c.name || 'investigador')}</label>
          <select id="assign-${esc(c.id)}" class="player-card-campaign-select" onchange="assignToCampaign(${jsArg(c.id)}, this.value)">
            ${campaignOptions}
          </select>
          <div class="player-card-actions">
            ${guardianSheetActions(c)}
          </div>
        </div>
      </div>
    `;
  }

export async function assignToCampaign(charId, campaignId) {
    const camp = store.allCampaigns.find(c => c.id === campaignId);
    const { error } = await sb.from('characters').update({ campaign_id: campaignId || null }).eq('id', charId);
    if (error) { showToast(friendlyError(error, 'mover o investigador'), 'error'); loadGuardianPanel(); return; }
    showToast(camp ? `Investigador movido para “${camp.name}”.` : 'Investigador tirado da campanha.', 'success');
    loadGuardianPanel();
  }

export function openPlayerModal(char) {
    document.querySelector('#player-modal .modal').classList.remove('modal--profile');
    document.getElementById('modal-player-name').textContent = char.name || 'Investigador';
    const rows = [
      ['E-mail', char.user_email], ['Ocupação', char.occupation], ['Idade', char.age],
      ['Gênero', char.gender], ['Naturalidade', char.birthplace], ['Residência', char.residence],
    ];
    document.getElementById('modal-content').innerHTML = `
      <dl class="detail-list">
        ${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`).join('')}
      </dl>
      ${guardianSheetCharIds.has(char.id) || char.ficha_url ? `<div class="detail-actions player-card-actions">
        ${guardianSheetCharIds.has(char.id) ? `<button class="btn-small primary-small" onclick="openSheetViewer(${jsArg(char.id)})">Abrir ficha digital</button>` : ''}
        ${char.ficha_url ? `<button class="btn-small ${guardianSheetCharIds.has(char.id) ? '' : 'primary-small'}" onclick="window.open(${jsArg(safeUrl(char.ficha_url))}, '_blank', 'noopener')">Abrir ficha em PDF</button>` : ''}
      </div>` : ''}
    `;
    document.getElementById('player-modal').classList.add('open');
  }

export function closeModal() { document.getElementById('player-modal').classList.remove('open'); }

// ---------- Histórico de rolagens (tabela public.rolagens, migração 0006; o banco só entrega tudo ao Guardião) ----------

const ROLLS_PAGE = 40;
const ROLL_KINDS = { dados: 'Dados livres', pericia: 'Teste de perícia', criacao: 'Criação de ficha' };
let guardianRolls = [];       // linhas já mostradas, da mais nova para a mais antiga
let guardianRollsTotal = 0;
let guardianRollsPeople = {}; // user_id -> nome para mostrar
let guardianRollsSeq = 0;     // descarta respostas antigas quando o filtro muda no meio do carregamento

const rollField = (id) => document.getElementById(id);

function personLabel(p) {
    if (!p) return '';
    if (p.display_name) return p.nickname ? `${p.display_name} (@${String(p.nickname).replace(/^@/, '')})` : p.display_name;
    return '';
  }

function rollWho(r) {
    return guardianRollsPeople[r.user_id] || (r.user_email ? r.user_email.split('@')[0] : 'jogador desconhecido');
  }

function rollWhen(iso, full) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return '—';
    return full
      ? d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
  }

// Refaz as opções de um filtro sem perder a escolha atual (se ela ainda existir)
function fillRollSelect(id, firstLabel, options, extra) {
    const sel = rollField(id);
    if (!sel) return;
    const keep = sel.value;
    sel.innerHTML = `<option value="">${esc(firstLabel)}</option>` + (extra || '')
      + options.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === keep) ? keep : '';
  }

async function loadRollFilters() {
    const { data: profs } = await sb.from('profiles').select('user_id, nickname, display_name').limit(1000);
    guardianRollsPeople = {};
    (profs || []).forEach(p => { const label = personLabel(p); if (label) guardianRollsPeople[p.user_id] = label; });
    const myId = store.currentUser && store.currentUser.id;
    const people = Object.entries(guardianRollsPeople)
      .map(([id, label]) => [id, id === myId ? `${label} (você)` : label])
      .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    fillRollSelect('guardian-rolls-player', 'Todos os jogadores', people);
    fillRollSelect('guardian-rolls-campaign', 'Todas as campanhas',
      store.allCampaigns.map(c => [c.id, c.name || 'Campanha sem nome']),
      '<option value="_none">Sem campanha</option>');
  }

function rollsQuery(from) {
    let q = sb.from('rolagens').select('*', { count: 'exact' })
      .order('created_at', { ascending: false }).range(from, from + ROLLS_PAGE - 1);
    const myId = store.currentUser && store.currentUser.id;
    const player = rollField('guardian-rolls-player').value;
    const camp = rollField('guardian-rolls-campaign').value;
    const kind = rollField('guardian-rolls-kind').value;
    if (player) q = q.eq('user_id', player);
    else if (!rollField('guardian-rolls-mine').checked && myId) q = q.neq('user_id', myId); // as rolagens do próprio Guardião ficam de fora, a menos que peça
    if (camp === '_none') q = q.is('campaign_id', null); else if (camp) q = q.eq('campaign_id', camp);
    if (kind) q = q.eq('origem', kind);
    return q;
  }

function rollRowHtml(r) {
    const camp = r.campaign_id ? store.allCampaigns.find(c => c.id === r.campaign_id) : null;
    const where = [rollWho(r), r.character_name, camp && camp.name].filter(Boolean).map(esc).join(' · ');
    const hasNum = r.resultado !== null && r.resultado !== undefined;
    const level = ['crit', 'good', 'fail'].includes(r.nivel) ? r.nivel : '';
    return `
      <div class="roll-row ${level}">
        <div class="roll-num" ${hasNum ? `aria-label="Resultado: ${esc(r.resultado)}"` : 'aria-hidden="true"'}>${hasNum ? esc(r.resultado) : '🎲'}</div>
        <div class="roll-main">
          <div class="roll-title">${esc(r.titulo)}${r.meta !== null && r.meta !== undefined ? ` <span class="roll-meta">(meta ${esc(r.meta)}%)</span>` : ''}</div>
          ${r.detalhe ? `<div class="roll-detail">${esc(r.detalhe)}</div>` : ''}
          <div class="roll-who">${where}</div>
        </div>
        <div class="roll-side">
          ${r.texto ? `<span class="roll-outcome">${esc(r.texto)}</span>` : ''}
          <span class="roll-kind">${esc(ROLL_KINDS[r.origem] || r.origem)}</span>
          <time datetime="${esc(r.created_at)}" title="${esc(rollWhen(r.created_at, true))}">${esc(rollWhen(r.created_at))}</time>
        </div>
      </div>`;
  }

function renderGuardianRolls() {
    const box = rollField('guardian-rolls');
    const count = rollField('guardian-rolls-count');
    const more = rollField('guardian-rolls-more');
    if (count) count.textContent = guardianRollsTotal ? `(${guardianRollsTotal})` : '';
    if (more) more.hidden = guardianRolls.length >= guardianRollsTotal;
    if (!guardianRolls.length) {
      const filtered = ['guardian-rolls-player', 'guardian-rolls-campaign', 'guardian-rolls-kind'].some(id => rollField(id).value)
        || rollField('guardian-rolls-mine').checked;
      box.innerHTML = filtered
        ? emptyState('Nenhuma rolagem com esses filtros', 'Mude o jogador, a campanha ou o tipo para ver mais.')
        : emptyState('Nenhuma rolagem registrada ainda', 'Quando um jogador rolar dados, fizer um teste de perícia ou rolar os atributos pelo site, aparece aqui.');
      return;
    }
    box.innerHTML = guardianRolls.map(rollRowHtml).join('');
  }

function showRollsError(error) {
    const box = rollField('guardian-rolls');
    rollField('guardian-rolls-count').textContent = '';
    rollField('guardian-rolls-more').hidden = true;
    // PGRST205 / 42P01: a tabela ainda não existe no banco (a migração 0006 não foi rodada)
    box.innerHTML = error.code === 'PGRST205' || error.code === '42P01'
      ? emptyState('O histórico de rolagens ainda não está ligado', 'Falta rodar a migração 0006 no SQL Editor do Supabase. Enquanto isso, as rolagens dos jogadores não ficam guardadas.')
      : emptyState('Não foi possível carregar as rolagens', friendlyError(error, 'carregar as rolagens'),
          '<button class="btn-small primary-small" onclick="loadGuardianRolls()">Tentar de novo</button>');
  }

// reloadFilters = false quando só um filtro mudou (a lista de jogadores e campanhas já está montada)
export async function loadGuardianRolls(reloadFilters = true) {
    if (!rollField('guardian-rolls')) return;
    const seq = ++guardianRollsSeq;
    const refresh = rollField('guardian-rolls-refresh');
    if (refresh) refresh.disabled = true;
    try {
      if (reloadFilters !== false) await loadRollFilters();
      const { data, error, count } = await rollsQuery(0);
      if (seq !== guardianRollsSeq) return;
      if (error) { guardianRolls = []; guardianRollsTotal = 0; showRollsError(error); return; }
      guardianRolls = data || [];
      guardianRollsTotal = count === null || count === undefined ? guardianRolls.length : count;
      renderGuardianRolls();
    } finally {
      if (refresh && seq === guardianRollsSeq) refresh.disabled = false;
    }
  }

export async function loadMoreGuardianRolls() {
    const btn = rollField('guardian-rolls-more');
    const seq = guardianRollsSeq;
    await runBusy(btn, 'Carregando…', async () => {
      const { data, error, count } = await rollsQuery(guardianRolls.length);
      if (seq !== guardianRollsSeq) return;
      if (error) { showToast(friendlyError(error, 'carregar mais rolagens'), 'error'); return; }
      guardianRolls = guardianRolls.concat(data || []);
      if (count !== null && count !== undefined) guardianRollsTotal = count;
      if (!(data || []).length) guardianRollsTotal = guardianRolls.length; // nada mais veio: some o botão
      renderGuardianRolls();
    });
  }

// ---------- Contas cadastradas (só o Guardião vê; o banco confere de novo) ----------

function accountLabel(a) {
    if (a.nome) return a.apelido ? `${a.nome} (@${String(a.apelido).replace(/^@/, '')})` : a.nome;
    return a.email || 'conta sem e-mail';
  }

function accountDate(iso) {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
  }

export async function loadGuardianAccounts() {
    const box = document.getElementById('guardian-accounts');
    if (!box) return;
    const count = document.getElementById('guardian-accounts-count');
    const { data, error } = await sb.rpc('guardiao_listar_contas');

    if (error) {
      if (count) count.textContent = '';
      // PGRST202: a função ainda não existe no banco (a migração 0005 não foi rodada)
      box.innerHTML = error.code === 'PGRST202'
        ? emptyState('A lista de contas ainda não está ligada', 'Falta rodar a migração 0005 no SQL Editor do Supabase.')
        : emptyState('Não foi possível carregar as contas', friendlyError(error, 'carregar as contas'),
            '<button class="btn-small primary-small" onclick="loadGuardianAccounts()">Tentar de novo</button>');
      return;
    }

    guardianAccounts = data || [];
    if (count) count.textContent = `(${guardianAccounts.length})`;
    if (!guardianAccounts.length) {
      box.innerHTML = emptyState('Nenhuma conta ainda', 'Quando alguém se cadastrar, aparece aqui.');
      return;
    }

    const myId = store.currentUser && store.currentUser.id;
    box.innerHTML = guardianAccounts.map(a => {
      const mine = a.conta_id === myId;
      const label = accountLabel(a);
      const chars = Number(a.investigadores) || 0;
      return `
        <div class="account-row" data-search="${esc((a.nome || '') + ' ' + (a.apelido || '') + ' ' + (a.email || ''))}">
          <div class="account-main">
            <div class="account-name">${esc(label)}${mine ? ' <span class="account-badge">Você</span>' : ''}</div>
            ${a.nome ? `<div class="account-email">${esc(a.email || '')}</div>` : '<div class="account-email account-email-empty">Perfil ainda não preenchido</div>'}
            <div class="account-meta">
              <span class="account-badge ${a.confirmada ? 'ok' : 'pending'}">${a.confirmada ? 'E-mail confirmado' : 'Aguardando confirmação'}</span>
              <span>Criada em ${accountDate(a.criada_em)}</span>
              <span>${chars} investigador${chars === 1 ? '' : 'es'}</span>
            </div>
          </div>
          ${mine ? '' : `<div class="account-actions">
            <button type="button" class="btn-small btn-danger" id="acc-del-${esc(a.conta_id)}" onclick="confirmDeleteAccount(${jsArg(a.conta_id)})" aria-label="Excluir a conta de ${esc(label)}">Excluir conta</button>
          </div>`}
        </div>`;
    }).join('');
  }

// Apaga os arquivos do bucket na pasta da pessoa (fotos e PDFs). A conta já foi excluída
// quando isto roda, então um erro aqui só deixa arquivos soltos: nunca bloqueia a exclusão.
async function removeAccountFiles(userId) {
    const bucket = sb.storage.from('characters');
    const paths = [];
    const walk = async (prefix, depth) => {
      const { data, error } = await bucket.list(prefix, { limit: 1000 });
      if (error) throw error;
      for (const entry of data || []) {
        const full = prefix + '/' + entry.name;
        if (entry.id === null || entry.id === undefined) { if (depth < 3) await walk(full, depth + 1); }
        else paths.push(full);
      }
    };
    await walk(userId, 0);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await bucket.remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
    return paths.length;
  }

export async function confirmDeleteAccount(userId) {
    const a = guardianAccounts.find(x => x.conta_id === userId);
    if (!a || !store.isGuardian || userId === (store.currentUser && store.currentUser.id)) return;
    const label = accountLabel(a);
    const chars = Number(a.investigadores) || 0;
    const ok = await confirmDialog({
      title: `Excluir a conta de ${label}?`,
      text: `Isso não pode ser desfeito. A conta, o perfil, ${chars ? `os ${chars} investigador${chars === 1 ? '' : 'es'}, ` : ''}as fichas e os arquivos enviados serão apagados para sempre. A pessoa poderá se cadastrar de novo com o mesmo e-mail.`,
      confirmLabel: 'Sim, excluir a conta',
      cancelLabel: 'Não, voltar',
      danger: true,
    });
    if (!ok) return;

    const btn = document.getElementById('acc-del-' + userId);
    await runBusy(btn, 'Excluindo…', async () => {
      const { error } = await sb.rpc('guardiao_excluir_conta', { alvo: userId });
      if (error) {
        // Recusas explicadas pela própria função (ex.: conta que criou campanhas) vêm em português
        const msg = error.code === 'P0001' && error.message ? error.message : friendlyError(error, 'excluir a conta');
        showToast(msg, 'error');
        return;
      }
      let filesOk = true;
      try { await removeAccountFiles(userId); } catch (e) { filesOk = false; console.error('[erro] ao limpar arquivos da conta', e); }
      showToast(filesOk ? `A conta de ${label} foi excluída.` : `A conta de ${label} foi excluída, mas alguns arquivos dela não puderam ser apagados.`, filesOk ? 'success' : 'info');
      await loadGuardianPanel();
    });
  }
