import { SUPABASE_URL } from './supabaseClient.js';

export function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// Aviso curto no rodapé da tela. type: 'success' | 'error' | 'info'.
// Erros ficam mais tempo na tela e são lidos na hora por leitores de tela.
let toastTimer = null;
export function showToast(msg, type = 'info') {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show' + (type === 'error' ? ' is-error' : type === 'success' ? ' is-success' : '');
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.onclick = () => t.classList.remove('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), type === 'error' ? 8000 : 4500);
  }

// Transforma qualquer erro técnico (Supabase, rede, upload) em uma frase simples
// que diz o que aconteceu e o que a pessoa pode fazer. O erro original vai para o console.
export function friendlyError(error, action = 'concluir a ação') {
    console.error('[erro] ao ' + action, error);
    const raw = String((error && (error.message || error.error_description)) || error || '');
    const m = raw.toLowerCase();
    const code = error && error.code;
    if (!navigator.onLine || m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) {
      return `Não foi possível ${action}: parece que você está sem internet. Confira a conexão e tente de novo.`;
    }
    if (m.includes('jwt') || m.includes('not authenticated') || m.includes('token') && m.includes('expired')) {
      return 'Sua sessão expirou. Entre de novo e repita a ação.';
    }
    // Limite de escritas do servidor (migração 0004): o gatilho avisa com "rate_limit".
    if (m.includes('rate_limit') || m.includes('too many requests') || (error && (error.status === 429 || error.statusCode === 429 || error.statusCode === '429'))) {
      return 'Muitas ações seguidas. Espere alguns segundos e tente de novo.';
    }
    if (code === '42501' || m.includes('row-level security') || m.includes('permission') || m.includes('not allowed') || m.includes('policy')) {
      // No envio de arquivo, a cota da conta (200 MB ou 30 envios em 10 minutos) também aparece assim.
      if (/^enviar/.test(action)) return `Não foi possível ${action}. Você pode ter chegado ao limite de envios da conta (200 MB no total ou 30 arquivos em 10 minutos). Espere um pouco ou apague arquivos antigos.`;
      return `Você não tem permissão para ${action}.`;
    }
    if (code === '23505' || m.includes('duplicate')) return 'Esse valor já está em uso. Tente outro.';
    if (m.includes('too large') || m.includes('exceeded') || m.includes('payload')) return 'O arquivo é grande demais. Escolha um menor.';
    if (m.includes('mime') || m.includes('invalid file')) return 'Esse tipo de arquivo não é aceito.';
    return `Não foi possível ${action}. Tente de novo em instantes. Se o problema continuar, avise o Guardião.`;
  }

// Bloco padrão para listas vazias: diz o que aconteceu e o que fazer em seguida.
export function emptyState(title, hint = '', actionHtml = '') {
    return `<div class="empty-state"><strong>${escapeHtml(title)}</strong>${hint ? escapeHtml(hint) : ''}${actionHtml ? '<div>' + actionHtml + '</div>' : ''}</div>`;
  }

export function defaultAvatarSvg() {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#d4c7a8"/><text x="50" y="65" font-size="46" text-anchor="middle">🦑</text></svg>';
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }

export const esc = escapeHtml;

// Só aceita imagens/arquivos do Storage DESTE projeto do Supabase ou data:image gerado pelo app.
// Qualquer outra coisa (javascript:, aspas, parênteses, o Storage de outro projeto) vira string vazia.
// (Antes valia qualquer *.supabase.co: bastava gravar um endereço de fora no banco para o navegador
// de quem abrisse a ficha buscar uma imagem num servidor escolhido por outra pessoa.)
const STORAGE_PREFIX = SUPABASE_URL.replace(/\/+$/, '') + '/storage/v1/object/public/';
const STORAGE_PATH = /^[\w\-./%?=&]+$/;
export function safeUrl(u) {
  if (!u) return '';
  const s = String(u);
  if (s.length <= 600 && s.startsWith(STORAGE_PREFIX) && STORAGE_PATH.test(s.slice(STORAGE_PREFIX.length))) return s;
  if (/^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
  return '';
}

// Extensão segura para o nome do arquivo no Storage: só letras e números, até 5 caracteres.
// (O nome vem do computador de quem envia; nunca vai para o caminho do arquivo sem passar por aqui.)
export function safeFileExt(file, fallback = 'jpg') {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec((file && file.name) || '');
  return m ? m[1].toLowerCase() : fallback;
}

// Valor seguro para usar como argumento dentro de onclick="fn(...)".
export function jsArg(v) { return escapeHtml(JSON.stringify(v ?? '')); }

// Confere tipo e tamanho de um arquivo ANTES de enviar. Devolve uma frase de erro, ou '' se estiver ok.
export function checkFile(file, { kind, maxMB }) {
  if (!file) return 'Nenhum arquivo escolhido.';
  if (kind === 'image' && !/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return 'Escolha uma imagem JPG, PNG, WebP ou GIF.';
  if (kind === 'pdf' && file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return 'Escolha um arquivo PDF.';
  if (file.size > maxMB * 1024 * 1024) return `O arquivo tem ${(file.size / 1048576).toFixed(1).replace('.', ',')} MB. O máximo é ${maxMB} MB.`;
  return '';
}
