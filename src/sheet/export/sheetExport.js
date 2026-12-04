// Baixar a ficha aberta na tela como PDF ou Word, só para guardar uma cópia no computador.
// Tudo é montado aqui no navegador: nada é enviado para o servidor e o banco de dados não é tocado.
import { showToast, friendlyError } from '../../lib/utils.js';
import { sheetStore } from '../sheetStore.js';
import { buildSheetDoc, safeFileName } from './exportModel.js';

const KINDS = {
  pdf: { label: 'PDF', ext: 'pdf', mime: 'application/pdf', working: 'Montando o PDF…' },
  docx: { label: 'Word', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', working: 'Montando o arquivo do Word…' },
};

let busy = false;

const $ = (id) => document.getElementById(id);

function setStatus(text, isError = false) {
  const el = $('dl-status');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('error', !!isError);
}

function setBusy(on) {
  busy = on;
  ['dl-pdf-btn', 'dl-docx-btn'].forEach((id) => {
    const b = $(id);
    if (!b) return;
    b.disabled = on;
    if (on) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  });
}

export function openDownloadModal() {
  if (!sheetStore.svCurrentSheet) { showToast('Abra uma ficha primeiro para poder baixá-la.', 'info'); return; }
  setStatus('');
  setBusy(false);
  $('download-modal').classList.add('open');
}

export function closeDownloadModal() {
  if (busy) return;                        // não fecha no meio da montagem do arquivo
  $('download-modal').classList.remove('open');
}

// As duas ilustrações ficam em /art. Se alguma não carregar, o arquivo sai igual, só que sem ela.
async function fetchArt() {
  const get = async (name) => {
    try {
      const res = await fetch(new URL('art/' + name, document.baseURI).href);
      if (!res.ok) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      return bytes.length > 4 && bytes[0] === 0xFF && bytes[1] === 0xD8 ? bytes : null;   // tem que ser mesmo um JPEG
    } catch { return null; }
  };
  const [cover, strip] = await Promise.all([get('cthulhu-capa.jpg'), get('cthulhu-faixa.jpg')]);
  return { cover, strip };
}

// Os companheiros já estão desenhados na ficha aberta, então é só ler de lá
function companionNames() {
  return Array.from(document.querySelectorAll('#sv-companions-grid .nm'))
    .map((n) => n.textContent.trim())
    .filter((n) => n && n !== '(desconhecido)' && n !== '(sem nome)');
}

function saveBlob(bytes, mime, fileName) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function downloadSheetFile(kind) {
  const spec = KINDS[kind];
  if (!spec || busy) return;
  const sheet = sheetStore.svCurrentSheet;
  const char = sheetStore.svCurrentChar;
  if (!sheet) { showToast('Abra uma ficha primeiro para poder baixá-la.', 'info'); return; }

  setBusy(true);
  setStatus(spec.working);
  try {
    const doc = buildSheetDoc({ char, sheet, companions: companionNames() });
    const art = await fetchArt();
    const bytes = kind === 'pdf'
      ? await (await import('./pdfSheet.js')).buildPdf(doc, art)
      : await (await import('./docxSheet.js')).buildDocx(doc, art);
    const fileName = safeFileName(doc.name, spec.ext);
    saveBlob(bytes, spec.mime, fileName);
    setBusy(false);
    $('download-modal').classList.remove('open');
    showToast(`Ficha baixada: ${fileName}`, 'success');
  } catch (err) {
    setBusy(false);
    setStatus(friendlyError(err, `montar o arquivo ${spec.label}`) + ' Tente de novo ou escolha o outro formato.', true);
  }
}
