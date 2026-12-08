// Ajuste de foto: abre uma janela com a foto dentro de uma moldura (a mesma proporção da foto do investigador no editor),
// onde a pessoa arrasta para posicionar e aumenta ou diminui até a foto "encaixar". Devolve um JPEG já recortado e reduzido.
//
//   const arquivo = await cropPhoto(fileOuUrl);   // File (image/jpeg) ou null se a pessoa cancelou ou a foto não abriu
//
// A foto é desenhada num <canvas> (sem <img> nem URL temporária: a CSP do site não libera blob:). O que se vê na moldura é
// exatamente o que sai. Se a foto for menor que a moldura em algum lado, o resto fica numa faixa escura (a pessoa pode
// diminuir a foto até ela caber inteira). Para uma foto que já está no site (URL), o servidor tem de mandar o cabeçalho CORS;
// se não mandar, o canvas fica "contaminado", o recorte falha e a pessoa é avisada.
import { showToast } from './utils.js';

// A moldura tem a proporção da foto do investigador no editor (116 x 148, style.css: .char-avatar e .photo-crop-frame).
const OUT_MAX_W = 640;                    // largura máxima da foto que sai (nunca amplia além da resolução da original)
const OUT_QUALITY = 0.9;
const ZOOM_MAX = 4;                       // até 4x o tamanho em que a foto preenche a moldura
const BG = '#0c1519';                     // faixa que aparece quando a foto não preenche a moldura

let state = null;      // foto aberta agora; null com a janela fechada
let wired = false;
let drag = null;

const $ = (id) => document.getElementById(id);

// ---------- carregar a foto ----------

function loadFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve({ img, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('A foto não abriu.'));
    img.src = url;
  });
}

async function loadFromFile(file) {
  // createImageBitmap já respeita a rotação gravada pela câmera (EXIF) e não precisa de URL temporária
  if (typeof createImageBitmap === 'function') {
    try { const bmp = await createImageBitmap(file); return { img: bmp, w: bmp.width, h: bmp.height, bitmap: bmp }; }
    catch { /* formato que o createImageBitmap não lê: tenta pelo jeito antigo, abaixo */ }
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('A foto não abriu.'));
    r.readAsDataURL(file);
  });
  const img = new Image();
  await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => reject(new Error('A foto não abriu.')); img.src = dataUrl; });
  return { img, w: img.naturalWidth, h: img.naturalHeight };
}

// ---------- geometria ----------
// A foto é desenhada com o canto de cima à esquerda em (ox, oy), medidos em pixels da moldura, na escala s (pixels da moldura por pixel da foto).
// "cover" é a escala em que a foto preenche a moldura toda; "contain", a em que ela cabe inteira (pode ser a mesma ou menor).

const coverScale = () => Math.max(state.fw / state.w, state.fh / state.h);
const containScale = () => Math.min(state.fw / state.w, state.fh / state.h);

function clampOffsets() {
  const s = state.s;
  const iw = state.w * s, ih = state.h * s;
  // foto maior que a moldura: não deixa aparecer vazio; menor: fica centralizada
  state.ox = iw >= state.fw ? Math.min(0, Math.max(state.fw - iw, state.ox)) : (state.fw - iw) / 2;
  state.oy = ih >= state.fh ? Math.min(0, Math.max(state.fh - ih, state.oy)) : (state.fh - ih) / 2;
}

function setScale(next) {
  const s = Math.min(coverScale() * ZOOM_MAX, Math.max(containScale(), next));   // do "cabe inteira" até 4x o "preenche"
  // mantém o ponto que está no meio da moldura no meio
  const cx = (state.fw / 2 - state.ox) / state.s, cy = (state.fh / 2 - state.oy) / state.s;
  state.s = s;
  state.ox = state.fw / 2 - cx * s;
  state.oy = state.fh / 2 - cy * s;
  clampOffsets();
  syncRange();
  draw();
}

function syncRange() {
  const r = $('photo-crop-range');
  r.value = String(state.s / coverScale());
}

// ---------- desenho ----------

function paint(ctx, k) {
  // k: pixels do canvas por pixel da moldura
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, state.fw * k, state.fh * k);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(state.img, state.ox * k, state.oy * k, state.w * state.s * k, state.h * state.s * k);
}

function draw() {
  if (!state) return;
  paint(state.ctx, state.dpr);
}

function measureFrame() {
  const c = $('photo-crop-canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const fw = c.clientWidth, fh = c.clientHeight;
  c.width = Math.max(1, Math.round(fw * dpr));
  c.height = Math.max(1, Math.round(fh * dpr));
  return { fw, fh, dpr, ctx: c.getContext('2d') };
}

// ---------- janela ----------

function wire() {
  if (wired) return;
  wired = true;
  const c = $('photo-crop-canvas');
  c.addEventListener('pointerdown', (e) => {
    if (!state || e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: state.ox, oy: state.oy };
    c.setPointerCapture(e.pointerId);
    c.classList.add('dragging');
  });
  c.addEventListener('pointermove', (e) => {
    if (!state || !drag || e.pointerId !== drag.id) return;
    state.ox = drag.ox + (e.clientX - drag.x);
    state.oy = drag.oy + (e.clientY - drag.y);
    clampOffsets();
    draw();
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) { drag = null; c.classList.remove('dragging'); } };
  c.addEventListener('pointerup', endDrag);
  c.addEventListener('pointercancel', endDrag);
  c.addEventListener('wheel', (e) => {
    if (!state) return;
    e.preventDefault();
    setScale(state.s * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
  }, { passive: false });
  c.addEventListener('keydown', (e) => {
    if (!state) return;
    const step = e.shiftKey ? 36 : 12;
    let handled = true;
    if (e.key === 'ArrowLeft') state.ox += step;
    else if (e.key === 'ArrowRight') state.ox -= step;
    else if (e.key === 'ArrowUp') state.oy += step;
    else if (e.key === 'ArrowDown') state.oy -= step;
    else if (e.key === '+' || e.key === '=') { setScale(state.s * 1.1); e.stopPropagation(); e.preventDefault(); return; }
    else if (e.key === '-' || e.key === '_') { setScale(state.s / 1.1); e.stopPropagation(); e.preventDefault(); return; }
    else handled = false;
    if (!handled) return;
    e.preventDefault(); e.stopPropagation();
    clampOffsets();
    draw();
  });
  $('photo-crop-range').addEventListener('input', (e) => { if (state) setScale(coverScale() * parseFloat(e.target.value)); });
  $('photo-crop-minus').addEventListener('click', () => { if (state) setScale(state.s / 1.15); });
  $('photo-crop-plus').addEventListener('click', () => { if (state) setScale(state.s * 1.15); });
  $('photo-crop-ok').addEventListener('click', () => confirmPhotoCrop());
  $('photo-crop-cancel').addEventListener('click', () => cancelPhotoCrop());
  // Girar o celular ou redimensionar a janela muda o tamanho da moldura: refaz as medidas sem perder o enquadramento
  window.addEventListener('resize', () => {
    if (!state) return;
    const rel = { cx: (state.fw / 2 - state.ox) / state.s, cy: (state.fh / 2 - state.oy) / state.s, z: state.s / coverScale() };
    Object.assign(state, measureFrame());
    state.s = coverScale() * rel.z;
    state.ox = state.fw / 2 - rel.cx * state.s;
    state.oy = state.fh / 2 - rel.cy * state.s;
    clampOffsets();
    setRangeLimits();
    syncRange();
    draw();
  });
}

function setRangeLimits() {
  const r = $('photo-crop-range');
  const zMin = Math.min(1, containScale() / coverScale());
  r.min = String(zMin);
  r.max = String(ZOOM_MAX);
  r.step = '0.01';
  r.disabled = false;
}

function close(result) {
  const s = state;
  state = null; drag = null;
  $('photo-crop-modal').classList.remove('open');
  if (s) {
    if (s.bitmap && s.bitmap.close) s.bitmap.close();
    s.resolve(result);
  }
}

export function cancelPhotoCrop() { if (state) close(null); }

export function confirmPhotoCrop() {
  if (!state) return;
  const { fw, fh } = state;
  // Resolução da saída: a da própria foto no enquadramento escolhido, sem passar de OUT_MAX_W (não amplia)
  const outW = Math.max(1, Math.min(OUT_MAX_W, Math.round(fw / state.s)));
  const k = outW / fw;
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = Math.max(1, Math.round(fh * k));
  try {
    paint(out.getContext('2d'), k);
    out.toBlob((blob) => {
      if (!blob) { showToast('Não foi possível preparar a foto. Tente de novo ou escolha outro arquivo.', 'error'); return; }
      close(new File([blob], 'foto.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg', OUT_QUALITY);
  } catch (err) {
    // Foto de outro endereço sem permissão de leitura (CORS): o navegador proíbe ler os pixels
    console.error('[erro] ao recortar a foto', err);
    showToast('Não foi possível ajustar esta foto. Clique nela para escolher o arquivo de novo.', 'error');
    close(null);
  }
}

// Abre a janela de ajuste. `source`: um File (foto escolhida no computador) ou o endereço (https) de uma foto já salva.
export async function cropPhoto(source) {
  if (state) return null;   // já tem um ajuste aberto
  let loaded;
  try {
    loaded = typeof source === 'string' ? await loadFromUrl(source) : await loadFromFile(source);
  } catch (err) {
    console.error('[erro] ao abrir a foto para ajustar', err);
    showToast(typeof source === 'string'
      ? 'Não foi possível abrir esta foto para ajustar. Clique nela para escolher o arquivo de novo.'
      : 'Não foi possível abrir esta foto. Tente outro arquivo (JPG, PNG, WebP ou GIF).', 'error');
    return null;
  }
  if (!loaded.w || !loaded.h) { showToast('Esta imagem está vazia. Tente outro arquivo.', 'error'); return null; }

  wire();
  return new Promise((resolve) => {
    const modal = $('photo-crop-modal');
    modal.classList.add('open');   // já visível para medir a moldura
    state = { ...loaded, ...measureFrame(), s: 1, ox: 0, oy: 0, resolve };
    state.s = coverScale();
    // posição inicial: centralizada nos lados e encostada no topo (é onde costuma estar o rosto, e as listas mostram o topo da foto)
    state.ox = (state.fw - state.w * state.s) / 2;
    state.oy = 0;
    clampOffsets();
    setRangeLimits();
    syncRange();
    draw();
  });
}
