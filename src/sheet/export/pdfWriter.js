// ============================================================
//  Escritor de PDF mínimo, sem bibliotecas.
//  • texto de verdade (dá para selecionar e copiar), com as fontes padrão do PDF (Times, Helvetica, Courier)
//  • desenhos vetoriais (retângulos, linhas, curvas) e imagens JPEG
//  • coordenadas com a origem no canto de CIMA à esquerda, em pontos (1 pt = 1/72 polegada)
// ============================================================

// ---------- Texto: só o que a codificação WinAnsi (Windows-1252) consegue escrever ----------
const HIGH = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
const HIGH_BACK = Object.fromEntries(Object.entries(HIGH).map(([u, b]) => [b, Number(u)]));
const REPLACE = { 0x0142: 'l', 0x0141: 'L', 0x0111: 'd', 0x0110: 'D', 0x0131: 'i', 0x2011: '-', 0x2010: '-', 0x2212: '-', 0x2215: '/', 0x2044: '/', 0x2155: '1/5', 0x2154: '2/3', 0x2153: '1/3', 0x00AD: '-', 0x200B: '', 0x200C: '', 0x200D: '', 0xFEFF: '', 0x2192: '->', 0x2190: '<-', 0x2713: 'v', 0x2714: 'v', 0x2605: '*', 0x2606: '*', 0x25CF: '•', 0x25CB: 'o', 0x2007: ' ', 0x2009: ' ', 0x202F: ' ', 0x2003: ' ', 0x2002: ' ' };

const okCode = (c) => (c >= 32 && c <= 126) || (c >= 0xA0 && c <= 0xFF) || HIGH[c] !== undefined;

// Devolve um texto em que todo caractere pode ser escrito no PDF (o que não dá vira o mais parecido, ou "?")
export function clean(str) {
  let out = '';
  for (const ch of String(str ?? '').normalize('NFC')) {
    const c = ch.codePointAt(0);
    if (c === 9) { out += '    '; continue; }
    if (c === 10 || c === 13) { out += ' '; continue; }
    if (c < 32 || c === 127) continue;
    if (okCode(c)) { out += ch; continue; }
    if (REPLACE[c] !== undefined) { out += REPLACE[c]; continue; }
    const base = ch.normalize('NFD')[0];
    if (base && okCode(base.codePointAt(0)) && base !== ch) { out += base; continue; }
    // emojis e símbolos desenhados (as fontes padrão do PDF não têm) somem em vez de virar "?"
    if (c >= 0x1F000 || (c >= 0x2600 && c <= 0x27BF) || (c >= 0xFE00 && c <= 0xFE0F) || (c >= 0x2B00 && c <= 0x2BFF)) continue;
    out += '?';
  }
  return out;
}

// Texto limpo -> literal de string do PDF, com os bytes altos em octal para o arquivo continuar em ASCII
function literal(str) {
  let s = '(';
  for (const ch of str) {
    const c = ch.codePointAt(0);
    const b = c <= 0xFF && !(c >= 0x80 && c <= 0x9F) ? c : (HIGH[c] ?? 63);
    if (b === 40 || b === 41 || b === 92) s += '\\' + String.fromCharCode(b);
    else if (b < 32 || b > 126) s += '\\' + b.toString(8).padStart(3, '0');
    else s += String.fromCharCode(b);
  }
  return s + ')';
}

// ---------- Fontes padrão do PDF ----------
const FONTS = {
  'Times-Roman': { alias: 'F1', css: '"Times New Roman", Times, "Liberation Serif", serif', style: '' },
  'Times-Bold': { alias: 'F2', css: '"Times New Roman", Times, "Liberation Serif", serif', style: 'bold ' },
  'Times-Italic': { alias: 'F3', css: '"Times New Roman", Times, "Liberation Serif", serif', style: 'italic ' },
  'Times-BoldItalic': { alias: 'F4', css: '"Times New Roman", Times, "Liberation Serif", serif', style: 'bold italic ' },
  'Helvetica': { alias: 'F5', css: 'Arial, Helvetica, "Liberation Sans", sans-serif', style: '' },
  'Helvetica-Bold': { alias: 'F6', css: 'Arial, Helvetica, "Liberation Sans", sans-serif', style: 'bold ' },
  'Courier': { alias: 'F7', css: '"Courier New", Courier, "Liberation Mono", monospace', style: '' },
  'Courier-Bold': { alias: 'F8', css: '"Courier New", Courier, "Liberation Mono", monospace', style: 'bold ' },
};

let measureCtx = null;
const widthCache = new Map();
// Largura de um texto em pontos. Arial = Helvetica e Times New Roman = Times têm as mesmas medidas, então o canvas serve de régua.
export function textWidth(text, font, size, tracking = 0) {
  const str = clean(text);
  const key = font + '|' + str;
  let unit = widthCache.get(key);
  if (unit === undefined) {
    if (!measureCtx) {
      const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      measureCtx = cv ? cv.getContext('2d') : null;
    }
    const f = FONTS[font];
    if (measureCtx) {
      measureCtx.font = `${f.style}100px ${f.css}`;
      unit = measureCtx.measureText(str).width / 100;
    } else {
      unit = str.length * 0.5;
    }
    widthCache.set(key, unit);
  }
  return unit * size + tracking * Math.max(0, [...str].length - 1);
}

// ---------- Cores ----------
function rgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map((v) => +v.toFixed(3));
}
const num = (n) => (+n).toFixed(2).replace(/\.?0+$/, '') || '0';

// ---------- JPEG ----------
export function jpegInfo(bytes) {
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xFF) { i++; continue; }
    const m = bytes[i + 1];
    if (m === 0xFF) { i++; continue; }
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) {
      return { h: (bytes[i + 5] << 8) | bytes[i + 6], w: (bytes[i + 7] << 8) | bytes[i + 8], comps: bytes[i + 9] };
    }
    i += 2 + ((bytes[i + 2] << 8) | bytes[i + 3]);
  }
  throw new Error('Imagem JPEG inválida.');
}

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch { return null; }
}

const latin1 = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };

// ---------- Página ----------
class Page {
  constructor(pdf, w, h) { this.pdf = pdf; this.w = w; this.h = h; this.ops = []; }
  _y(y) { return num(this.h - y); }
  raw(op) { this.ops.push(op); return this; }
  save() { return this.raw('q'); }
  restore() { return this.raw('Q'); }
  alpha(a) { return this.raw(`/${this.pdf._gs(a)} gs`); }
  _paint(o = {}) {
    // fill / stroke / lw / dash / alpha -> operadores
    if (o.alpha !== undefined && o.alpha < 1) this.alpha(o.alpha);
    if (o.fill) this.raw(rgb(o.fill).join(' ') + ' rg');
    if (o.stroke) {
      this.raw(rgb(o.stroke).join(' ') + ' RG');
      this.raw(`${num(o.lw ?? 0.6)} w`);
      if (o.dash) this.raw(`[${o.dash.join(' ')}] 0 d`); else this.raw('[] 0 d');
      if (o.cap !== undefined) this.raw(`${o.cap} J`);
      if (o.join !== undefined) this.raw(`${o.join} j`);
    }
    return o.fill && o.stroke ? 'B' : (o.fill ? 'f' : (o.stroke ? 'S' : 'n'));
  }
  rect(x, y, w, h, o = {}) {
    this.save();
    const op = this._paint(o);
    this.raw(`${num(x)} ${this._y(y + h)} ${num(w)} ${num(h)} re ${op}`);
    return this.restore();
  }
  line(x1, y1, x2, y2, o = {}) {
    this.save();
    const op = this._paint({ stroke: o.color || '#000', lw: o.lw, dash: o.dash, alpha: o.alpha, cap: o.cap });
    this.raw(`${num(x1)} ${this._y(y1)} m ${num(x2)} ${this._y(y2)} l ${op}`);
    return this.restore();
  }
  // Polígono (lista de [x, y])
  poly(pts, o = {}) {
    this.save();
    const op = this._paint({ join: 0, ...o });
    this.raw(pts.map(([x, y], i) => `${num(x)} ${this._y(y)} ${i ? 'l' : 'm'}`).join(' ') + ' h ' + op);
    return this.restore();
  }
  // Caminho no estilo do SVG (M L C Q Z, coordenadas absolutas, y para baixo)
  path(d, o = {}) {
    this.save();
    const op = this._paint({ join: 1, cap: 1, ...o });
    const t = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) || [];
    let i = 0, cur = [0, 0], out = [];
    const nx = () => parseFloat(t[i++]);
    while (i < t.length) {
      const c = t[i++].toUpperCase();
      if (c === 'M') { cur = [nx(), nx()]; out.push(`${num(cur[0])} ${this._y(cur[1])} m`); }
      else if (c === 'L') { cur = [nx(), nx()]; out.push(`${num(cur[0])} ${this._y(cur[1])} l`); }
      else if (c === 'C') { const a = [nx(), nx(), nx(), nx(), nx(), nx()]; out.push(`${num(a[0])} ${this._y(a[1])} ${num(a[2])} ${this._y(a[3])} ${num(a[4])} ${this._y(a[5])} c`); cur = [a[4], a[5]]; }
      else if (c === 'Q') { // curva quadrática -> cúbica
        const q = [nx(), nx(), nx(), nx()];
        const c1 = [cur[0] + (2 / 3) * (q[0] - cur[0]), cur[1] + (2 / 3) * (q[1] - cur[1])];
        const c2 = [q[2] + (2 / 3) * (q[0] - q[2]), q[3] + (2 / 3) * (q[1] - q[3])];
        out.push(`${num(c1[0])} ${this._y(c1[1])} ${num(c2[0])} ${this._y(c2[1])} ${num(q[2])} ${this._y(q[3])} c`); cur = [q[2], q[3]];
      } else if (c === 'Z') out.push('h');
    }
    this.raw(out.join(' ') + ' ' + op);
    return this.restore();
  }
  circle(cx, cy, r, o = {}) { return this.ellipse(cx, cy, r, r, o); }
  ellipse(cx, cy, rx, ry, o = {}) {
    const k = 0.5523;
    const d = `M${cx + rx} ${cy}C${cx + rx} ${cy + k * ry} ${cx + k * rx} ${cy + ry} ${cx} ${cy + ry}C${cx - k * rx} ${cy + ry} ${cx - rx} ${cy + k * ry} ${cx - rx} ${cy}C${cx - rx} ${cy - k * ry} ${cx - k * rx} ${cy - ry} ${cx} ${cy - ry}C${cx + k * rx} ${cy - ry} ${cx + rx} ${cy - k * ry} ${cx + rx} ${cy}Z`;
    return this.path(d, o);
  }
  // Recorta o desenho seguinte a um retângulo (chame save() antes e restore() depois)
  clipRect(x, y, w, h) { return this.raw(`${num(x)} ${this._y(y + h)} ${num(w)} ${num(h)} re W n`); }
  image(img, x, y, w, h, o = {}) {
    this.save();
    if (o.alpha !== undefined && o.alpha < 1) this.alpha(o.alpha);
    this.raw(`${num(w)} 0 0 ${num(h)} ${num(x)} ${this._y(y + h)} cm /${img.alias} Do`);
    return this.restore();
  }
  // Texto. y é a linha de base. Devolve a largura usada.
  text(str, x, y, o = {}) {
    const font = o.font || 'Times-Roman', size = o.size || 10, tracking = o.tracking || 0;
    let s = clean(str);
    if (o.upper) s = s.toUpperCase();
    const w = textWidth(s, font, size, tracking);
    let px = x;
    if (o.align === 'center') px = x - w / 2; else if (o.align === 'right') px = x - w;
    this.save();
    if (o.alpha !== undefined && o.alpha < 1) this.alpha(o.alpha);
    this.raw(rgb(o.color || '#000').join(' ') + ' rg');
    this.raw('BT');
    this.raw(`/${FONTS[font].alias} ${num(size)} Tf`);
    if (tracking) this.raw(`${num(tracking)} Tc`);
    this.raw(`${num(px)} ${this._y(y)} Td`);
    this.raw(`${literal(s)} Tj`);
    this.raw('ET');
    this.restore();
    return w;
  }
}

// ---------- Documento ----------
export class Pdf {
  constructor({ title = '', author = '', subject = '', keywords = '' } = {}) {
    this.meta = { title, author, subject, keywords };
    this.pages = [];
    this.images = [];
    this.gs = new Map();
  }
  addPage(w = 595.28, h = 841.89) { const p = new Page(this, w, h); this.pages.push(p); return p; }
  addJpeg(bytes) {
    const info = jpegInfo(bytes);
    const img = { bytes, ...info, alias: 'Im' + (this.images.length + 1) };
    this.images.push(img);
    return img;
  }
  _gs(a) {
    const key = 'G' + Math.round(a * 100);
    this.gs.set(key, +a.toFixed(2));
    return key;
  }

  async finish() {
    const parts = [];
    let offset = 0;
    const offsets = [];
    const push = (u8) => { parts.push(u8); offset += u8.length; };
    const ascii = (s) => push(latin1(s));

    const fontNames = Object.keys(FONTS);
    // numeração: 1 catálogo, 2 páginas, 3 informações, 4 recursos, depois fontes, imagens, e por fim página + conteúdo
    const FONT0 = 5;
    const IMG0 = FONT0 + fontNames.length;
    const PAGE0 = IMG0 + this.images.length;
    const total = PAGE0 + this.pages.length * 2;

    const begin = (id) => { offsets[id] = offset; ascii(`${id} 0 obj\n`); };
    const end = () => ascii('endobj\n');
    const stream = (dict, data, compressed) => {
      ascii(`<< ${dict} /Length ${data.length}${compressed ? ' /Filter /FlateDecode' : ''} >>\nstream\n`);
      push(data);
      ascii('\nendstream\n');
    };

    ascii('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

    begin(1); ascii('<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>\n'); end();
    begin(2); ascii(`<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map((_, i) => `${PAGE0 + i * 2} 0 R`).join(' ')}] >>\n`); end();

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const date = `D:${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
    const hex16 = (s) => '<FEFF' + [...String(s)].map((ch) => { const c = ch.codePointAt(0); if (c > 0xFFFF) { const v = c - 0x10000; return ((0xD800 + (v >> 10)).toString(16).padStart(4, '0') + (0xDC00 + (v & 0x3FF)).toString(16).padStart(4, '0')); } return c.toString(16).padStart(4, '0'); }).join('') + '>';
    begin(3);
    ascii(`<< /Title ${hex16(this.meta.title)} /Author ${hex16(this.meta.author)} /Subject ${hex16(this.meta.subject)} /Keywords ${hex16(this.meta.keywords)} /Creator ${hex16('O Arquivo de Londres')} /Producer ${hex16('O Arquivo de Londres (gerador próprio)')} /CreationDate (${date}) /ModDate (${date}) >>\n`);
    end();

    begin(4);
    ascii('<< /ProcSet [/PDF /Text /ImageC] /Font << ' + fontNames.map((n, i) => `/${FONTS[n].alias} ${FONT0 + i} 0 R`).join(' ') + ' >>');
    if (this.images.length) ascii(' /XObject << ' + this.images.map((im, i) => `/${im.alias} ${IMG0 + i} 0 R`).join(' ') + ' >>');
    if (this.gs.size) ascii(' /ExtGState << ' + [...this.gs].map(([k, a]) => `/${k} << /Type /ExtGState /ca ${a} /CA ${a} >>`).join(' ') + ' >>');
    ascii(' >>\n');
    end();

    fontNames.forEach((n, i) => { begin(FONT0 + i); ascii(`<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>\n`); end(); });

    this.images.forEach((im, i) => {
      begin(IMG0 + i);
      const cs = im.comps === 1 ? '/DeviceGray' : (im.comps === 4 ? '/DeviceCMYK' : '/DeviceRGB');
      ascii(`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode${im.comps === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : ''} /Length ${im.bytes.length} >>\nstream\n`);
      push(im.bytes);
      ascii('\nendstream\n');
      end();
    });

    for (let i = 0; i < this.pages.length; i++) {
      const pg = this.pages[i];
      const pageId = PAGE0 + i * 2, contentId = pageId + 1;
      begin(pageId);
      ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pg.w)} ${num(pg.h)}] /Resources 4 0 R /Contents ${contentId} 0 R >>\n`);
      end();
      const raw = latin1(pg.ops.join('\n'));
      const packed = await deflate(raw);
      begin(contentId);
      stream('', packed || raw, !!packed);
      end();
    }

    const xref = offset;
    ascii(`xref\n0 ${total + 1}\n0000000000 65535 f \n`);
    for (let id = 1; id <= total; id++) ascii(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
    ascii(`trailer\n<< /Size ${total + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(offset);
    let p = 0;
    for (const part of parts) { out.set(part, p); p += part.length; }
    return out;
  }
}
