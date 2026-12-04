// ============================================================
//  Ficha em PDF, com ar de dossiê de Cthulhu: capa ilustrada, faixa escura com o nome,
//  molduras, selo marcado na página, ondas e tentáculos. Todo texto é texto de verdade.
//  Recebe o objeto de exportModel.js e as imagens (JPEG) já lidas.
// ============================================================
import { Pdf, clean, textWidth } from './pdfWriter.js';

const PW = 595.28, PH = 841.89, M = 36, CW = PW - 2 * M;
const BOTTOM = PH - 49;
const C = {
  paper: '#efe6cc', panel: '#f8f2e0', panel2: '#e9dfc2', ink: '#16201f', ink2: '#47564f', abyss: '#06161a',
  tealD: '#0e3b42', teal: '#1d6f6a', tealL: '#58b9ab', bronze: '#a8843f', bronzeL: '#d9b970', line: '#b9a674',
  blood: '#a3262e', sanity: '#2f6f8f', magic: '#6a4fa0', cream: '#f4ecd6',
};

// ---------- Texto ----------
function wrap(text, maxW, font, size) {
  const out = [];
  String(text ?? '').replace(/\r\n?/g, '\n').split('\n').forEach((para) => {
    const p = clean(para).trim();
    if (!p) { out.push(''); return; }
    let line = '';
    for (let word of p.split(/ +/)) {
      while (textWidth(word, font, size) > maxW && word.length > 1) {
        let n = word.length;
        while (n > 1 && textWidth(word.slice(0, n), font, size) > maxW) n--;
        if (line) { out.push(line); line = ''; }
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      const test = line ? line + ' ' + word : word;
      if (textWidth(test, font, size) <= maxW) line = test;
      else { if (line) out.push(line); line = word; }
    }
    out.push(line);
  });
  return out;
}
// Cabe numa largura: diminui um pouco a letra e, se ainda não couber, corta com reticências
function fit(text, maxW, font, size, minSize = size * 0.78) {
  let s = clean(text), sz = size;
  while (textWidth(s, font, sz) > maxW && sz > minSize) sz -= 0.2;
  if (textWidth(s, font, sz) > maxW) {
    while (s.length > 1 && textWidth(s + '…', font, sz) > maxW) s = s.slice(0, -1);
    s = s.trimEnd() + '…';
  }
  return { s, sz };
}
// Nome que pode ocupar até duas linhas: tenta numa linha, depois numa linha menor, depois em duas linhas pequenas
function nameLines(text, maxW, font, big, mid, small) {
  const s = clean(text);
  if (textWidth(s, font, big) <= maxW) return { lines: [s], size: big };
  if (textWidth(s, font, mid) <= maxW) return { lines: [s], size: mid };
  const two = wrap(s, maxW, font, small);
  if (two.length <= 2) return { lines: two, size: small };
  return { lines: [two[0], fit(two.slice(1).join(' '), maxW, font, small, small).s], size: small };
}

// ---------- Desenhos ----------
function chamfer(pg, x, y, w, h, c, o) {
  pg.poly([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]], o);
}
function diamond(pg, cx, cy, r, o) { pg.poly([[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]], o); }
function waveLine(pg, x0, x1, yc, amp, len, o) {
  let d = `M${x0} ${yc}`;
  for (let x = x0; x + len <= x1 + 0.1; x += len) d += `C${x + len * 0.32} ${yc - amp * 1.5} ${x + len * 0.68} ${yc + amp * 1.5} ${x + len} ${yc}`;
  pg.path(d, o);
}
// Selo marcado na página: círculo duplo, estrela de cinco pontas e um olho no centro
function seal(pg, cx, cy, r, alpha) {
  pg.save();
  pg.circle(cx, cy, r, { stroke: C.tealD, lw: 5, alpha });
  pg.circle(cx, cy, r * 0.93, { stroke: C.tealD, lw: 1, alpha });
  const pts = [0, 1, 2, 3, 4].map((k) => { const a = (-90 + k * 72) * Math.PI / 180; return [cx + r * 0.8 * Math.cos(a), cy + r * 0.8 * Math.sin(a)]; });
  pg.poly([pts[0], pts[2], pts[4], pts[1], pts[3]], { stroke: C.tealD, lw: 4.5, alpha, join: 0 });
  pg.ellipse(cx, cy, r * 0.27, r * 0.14, { stroke: C.tealD, lw: 3, alpha });
  pg.circle(cx, cy, r * 0.07, { fill: C.tealD, alpha });
  pg.restore();
}

export async function buildPdf(doc, art = {}) {
  const pdf = new Pdf({
    title: `Ficha de ${doc.name}`, author: 'O Arquivo de Londres', subject: 'Ficha de investigador',
    keywords: [doc.name, doc.occupation, 'ficha', 'investigador'].filter(Boolean).join(', '),
  });
  const cover = art.cover ? pdf.addJpeg(art.cover) : null;
  const strip = art.strip ? pdf.addJpeg(art.strip) : null;
  let pg = null;
  let y = 0;

  // ---------- Página ----------
  function pageBase() {
    pg = pdf.addPage(PW, PH);
    pg.rect(0, 0, PW, PH, { fill: C.paper });
    seal(pg, PW / 2, PH * 0.57, 165, 0.055);
    // moldura dupla com losangos nos cantos
    pg.rect(12, 12, PW - 24, PH - 24, { stroke: C.tealD, lw: 1.1 });
    pg.rect(16, 16, PW - 32, PH - 32, { stroke: C.bronze, lw: 0.4 });
    [[12, 12], [PW - 12, 12], [12, PH - 12], [PW - 12, PH - 12]].forEach(([cx, cy]) => diamond(pg, cx, cy, 5, { fill: C.tealD }));
  }
  function newPage() {
    pageBase();
    if (strip) pg.image(strip, 0, 0, PW, PW * strip.h / strip.w);
    else pg.rect(0, 0, PW, 46, { fill: C.abyss });
    const sh = strip ? PW * strip.h / strip.w : 46;
    pg.rect(0, sh, PW, 1.2, { fill: C.bronze });
    pg.text('FICHA DE INVESTIGADOR', M, sh + 15, { font: 'Times-Bold', size: 7.4, color: C.teal, tracking: 2.4 });
    pg.text(doc.name, PW - M, sh + 15, { font: 'Times-Italic', size: 9.2, color: C.ink2, align: 'right' });
    y = sh + 34;
  }
  const ensure = (h) => { if (y + h > BOTTOM) newPage(); };

  // ---------- Capa e faixa com o nome ----------
  function firstPage() {
    pageBase();
    const H1 = cover ? PW * cover.h / cover.w : 140;
    if (cover) pg.image(cover, 0, 0, PW, H1); else pg.rect(0, 0, PW, H1, { fill: C.abyss });
    // quantas linhas os dados pessoais pedem (no máximo 2 por campo)
    // cada campo ganha largura conforme o tamanho do que está escrito (idade é estreita, residência é larga)
    const want = doc.facts.map(([label, v]) => Math.min(CW * 0.42, Math.max(textWidth(label, 'Times-Bold', 6.6, 1.6), textWidth(v || '—', 'Times-Roman', 9.6)) + 18));
    const wantSum = want.reduce((s, n) => s + n, 0);
    const widths = want.map((n) => (n * CW) / wantSum);
    const cells = doc.facts.map(([label, v], i) => {
      const all = wrap(v || '—', widths[i] - 14, 'Times-Roman', 9.6);
      return { label, w: widths[i], lines: all.length > 2 ? [all[0], fit(all.slice(1).join(' '), widths[i] - 14, 'Times-Roman', 9.6, 9.6).s] : all };
    });
    const bandH = 132;
    pg.rect(0, H1 - 0.6, PW, bandH + 0.6, { fill: C.abyss });
    pg.rect(M, H1 + 2.2, CW, 0.7, { fill: C.bronze });
    pg.text('FICHA DE INVESTIGADOR  ·  O ARQUIVO DE LONDRES', PW / 2, H1 + 21, { font: 'Times-Bold', size: 7.8, color: C.bronzeL, tracking: 3, align: 'center' });
    const nm = fit(doc.name, CW - 30, 'Times-Bold', 32, 16);
    pg.text(nm.s, PW / 2, H1 + 54, { font: 'Times-Bold', size: nm.sz, color: C.cream, align: 'center' });
    pg.line(PW / 2 - 90, H1 + 65, PW / 2 - 9, H1 + 65, { color: C.bronze, lw: 0.6 });
    pg.line(PW / 2 + 9, H1 + 65, PW / 2 + 90, H1 + 65, { color: C.bronze, lw: 0.6 });
    diamond(pg, PW / 2, H1 + 65, 3.2, { fill: C.bronzeL });
    const sub = [doc.occupation, doc.era].filter(Boolean).join('  ·  ') || 'Investigador';
    const sb = fit(sub, CW - 30, 'Times-Italic', 13.5, 9);
    pg.text(sb.s, PW / 2, H1 + 83, { font: 'Times-Italic', size: sb.sz, color: '#93d9cd', align: 'center' });
    let cx = M;
    cells.forEach((c, i) => {
      const x = cx;
      cx += c.w;
      if (i) pg.line(x, H1 + 96, x, H1 + 124, { color: C.teal, lw: 0.5, alpha: 0.8 });
      pg.text(c.label, x + c.w / 2, H1 + 103, { font: 'Times-Bold', size: 6.6, color: C.bronzeL, tracking: 1.6, align: 'center', upper: true });
      c.lines.forEach((ln, k) => pg.text(ln, x + c.w / 2, H1 + 114 + k * 10.4, { font: 'Times-Roman', size: 9.6, color: '#e9e2cb', align: 'center' }));
    });
    // borda de ondas (os tentáculos da faixa se despedem em ventosas)
    const yb = H1 + bandH;
    for (let x = -4; x < PW + 14; x += 14.4) pg.circle(x, yb, 7.4, { fill: C.abyss });
    for (let x = 3; x < PW; x += 14.4) pg.circle(x, yb + 1.5, 1.5, { fill: C.tealL, alpha: 0.55 });
    y = yb + 24;
  }

  // ---------- Título de seção ----------
  function heading(title, note, need = 52) {
    ensure(17 + 7 + need);
    pg.rect(M, y, CW, 17, { fill: C.tealD });
    diamond(pg, M + 12, y + 8.5, 4, { fill: C.bronzeL });
    pg.text(title, M + 23, y + 12, { font: 'Times-Bold', size: 9.4, color: '#eadfbd', tracking: 1.8, upper: true });
    if (note) pg.text(note, M + CW - 9, y + 11.6, { font: 'Times-Italic', size: 8, color: '#9fd6cc', align: 'right' });
    else waveLine(pg, M + CW - 74, M + CW - 10, y + 8.5, 1.5, 12, { stroke: '#7fc9bd', lw: 0.8, alpha: 0.7 });
    y += 17 + 8;
  }

  // ---------- Características ----------
  function attributes() {
    heading('Características');
    const gap = 6, w = (CW - 7 * gap) / 8, h = 68;
    doc.attrs.forEach((a, i) => {
      const x = M + i * (w + gap), c = 5;
      chamfer(pg, x, y, w, h, c, { fill: C.panel, stroke: C.tealD, lw: 0.9 });
      pg.poly([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + 19], [x, y + 19], [x, y + c]], { fill: C.tealD });
      pg.text(a.abbr, x + w / 2, y + 13, { font: 'Times-Bold', size: 10.6, color: '#eadfbd', tracking: 1.6, align: 'center' });
      pg.text(String(a.value), x + w / 2, y + 43, { font: 'Times-Bold', size: 25, color: C.ink, align: 'center' });
      pg.line(x + 4, y + 49, x + w - 4, y + 49, { color: C.line, lw: 0.5 });
      pg.line(x + w / 2, y + 49, x + w / 2, y + h - 4, { color: C.line, lw: 0.5 });
      [['1/2', a.half, 0.25], ['1/5', a.fifth, 0.75]].forEach(([cap, v, f]) => {
        pg.text(cap, x + w * f, y + 57, { font: 'Times-Italic', size: 6.6, color: C.ink2, align: 'center' });
        pg.text(String(v), x + w * f, y + 65.5, { font: 'Times-Bold', size: 9.4, color: C.ink, align: 'center' });
      });
    });
    y += h + 14;
  }

  // ---------- Estado do investigador ----------
  function vitals() {
    heading('Estado do investigador');
    const gap = 8, w = (CW - 3 * gap) / 4, h = 58;
    const colors = [C.blood, C.sanity, C.magic];
    const panels = doc.vitals.map((v, i) => ({ ...v, color: colors[i] }));
    panels.push({ label: 'Sorte', cur: doc.luck, max: null, color: C.bronze });
    panels.forEach((v, i) => {
      const x = M + i * (w + gap);
      chamfer(pg, x, y, w, h, 5, { fill: C.panel, stroke: C.tealD, lw: 0.9 });
      pg.rect(x + 5, y + 5, 2.2, 14, { fill: v.color });
      pg.text(v.label, x + 11, y + 15, { font: 'Times-Bold', size: 7.4, color: C.tealD, tracking: 1.3, upper: true });
      if (v.max === null) {
        pg.text(String(v.cur), x + w / 2, y + 45, { font: 'Times-Bold', size: 28, color: C.ink, align: 'center' });
        return;
      }
      const big = String(v.cur);
      const bw = pg.text(big, x + 11, y + 38, { font: 'Times-Bold', size: 21, color: C.ink });
      pg.text('/ ' + v.max, x + 11 + bw + 4, y + 38, { font: 'Times-Roman', size: 11, color: C.ink2 });
      // barra: quadradinhos quando são poucos pontos, barra contínua quando são muitos
      const bx = x + 9, by = y + h - 13, bwid = w - 18, n = v.max;
      if (n > 0 && n <= 24) {
        const g = 1.6, cw = (bwid - g * (n - 1)) / n;
        for (let k = 0; k < n; k++) {
          const filled = k < Math.max(0, Math.min(n, v.cur));
          pg.rect(bx + k * (cw + g), by, cw, 7, filled ? { fill: v.color, stroke: C.ink, lw: 0.3 } : { fill: '#e2d8bb', stroke: C.line, lw: 0.4 });
        }
      } else if (n > 0) {
        pg.rect(bx, by, bwid, 7, { fill: '#e2d8bb', stroke: C.line, lw: 0.4 });
        const frac = Math.max(0, Math.min(1, v.cur / n));
        if (frac > 0) pg.rect(bx, by, bwid * frac, 7, { fill: v.color });
        for (let t = 10; t < n; t += 10) pg.line(bx + (bwid * t) / n, by + 4.5, bx + (bwid * t) / n, by + 7, { color: C.ink, lw: 0.3, alpha: 0.5 });
        pg.rect(bx, by, bwid, 7, { stroke: C.ink, lw: 0.4, alpha: 0.7 });
      }
    });
    y += h + 14;
  }

  function derived() {
    heading('Valores derivados', null, 40);
    const gap = 8, n = doc.derived.length, w = (CW - (n - 1) * gap) / n, h = 40;
    doc.derived.forEach(([label, value], i) => {
      const x = M + i * (w + gap);
      chamfer(pg, x, y, w, h, 5, { fill: C.panel, stroke: C.tealD, lw: 0.9 });
      pg.text(label, x + w / 2, y + 12.5, { font: 'Times-Bold', size: 7, color: C.tealD, tracking: 1.2, align: 'center', upper: true });
      const f = fit(value, w - 12, 'Times-Bold', 18, 9);
      pg.text(f.s, x + w / 2, y + 31, { font: 'Times-Bold', size: f.sz, color: C.ink, align: 'center' });
    });
    y += h + 16;
  }

  // ---------- Perícias (3 colunas, em ordem alfabética de cima para baixo) ----------
  function checkBox(x, yy, on) {
    pg.rect(x, yy, 7, 7, { fill: on ? '#dcead9' : C.panel, stroke: on ? C.teal : C.ink2, lw: 0.6 });
    if (on) pg.path(`M${x + 1.4} ${yy + 3.8}L${x + 3} ${yy + 5.6}L${x + 6.2} ${yy + 1.2}`, { stroke: C.teal, lw: 1.3 });
  }
  function skills() {
    heading('Perícias do investigador', 'quadradinho marcado = usada com sucesso');
    const gap = 10, colW = (CW - 2 * gap) / 3, rowH = 14.4;
    const list = doc.skills;
    let i = 0;
    const drawHead = (x) => {
      pg.text('PERÍCIA', x + 13, y + 8, { font: 'Times-Bold', size: 6.2, color: C.ink2, tracking: 1.2 });
      pg.text('%', x + colW - 44.5, y + 8, { font: 'Times-Bold', size: 6.2, color: C.ink2, align: 'right' });
      pg.text('1/2', x + colW - 25, y + 8, { font: 'Times-Bold', size: 6.2, color: C.ink2, align: 'right' });
      pg.text('1/5', x + colW - 3, y + 8, { font: 'Times-Bold', size: 6.2, color: C.ink2, align: 'right' });
    };
    while (i < list.length) {
      let rows = Math.floor((BOTTOM - y - 12) / rowH);
      if (rows < 5) { newPage(); continue; }
      const take = Math.min(list.length - i, rows * 3);
      const perCol = Math.ceil(take / 3);
      const chunk = list.slice(i, i + take);
      for (let c = 0; c < 3; c++) drawHead(M + c * (colW + gap));
      pg.line(M, y + 11, M + CW, y + 11, { color: C.line, lw: 0.5 });
      const top = y + 12;
      for (let c = 0; c < 3; c++) {
        const x = M + c * (colW + gap);
        for (let r = 0; r < perCol; r++) {
          const s = chunk[c * perCol + r];
          if (!s) continue;
          const ry = top + r * rowH;
          if (r % 2 === 0) pg.rect(x, ry, colW, rowH, { fill: C.panel2, alpha: 0.55 });
          checkBox(x + 3, ry + 3.6, s.used);
          const nf = s.used ? 'Times-Bold' : 'Times-Roman';
          const nm = nameLines(s.name, colW - 13 - 68, nf, 9, 8.2, 6.9);
          if (nm.lines.length === 1) pg.text(nm.lines[0], x + 14, ry + 10.2, { font: nf, size: nm.size, color: C.ink });
          else nm.lines.forEach((ln, k) => pg.text(ln, x + 14, ry + 6.2 + k * 6.5, { font: nf, size: nm.size, color: C.ink }));
          pg.text(String(s.total), x + colW - 44.5, ry + 10.4, { font: 'Times-Bold', size: 9.4, color: C.ink, align: 'right' });
          pg.text(String(s.half), x + colW - 25, ry + 10.2, { font: 'Times-Roman', size: 8, color: C.ink2, align: 'right' });
          pg.text(String(s.fifth), x + colW - 3, ry + 10.2, { font: 'Times-Roman', size: 8, color: C.ink2, align: 'right' });
        }
        if (c) pg.line(x - gap / 2, top, x - gap / 2, top + perCol * rowH, { color: C.line, lw: 0.4 });
      }
      y = top + perCol * rowH + 12;
      i += take;
      if (i < list.length) newPage();
    }
    y += 4;
  }

  // ---------- Combate ----------
  function combat() {
    heading('Combate');
    const cols = [['Arma', 146, 'left'], ['Regular', 50, 'center'], ['Difícil', 46, 'center'], ['Extremo', 52, 'center'], ['Dano', 82, 'center'], ['Alcance', 90, 'center'], ['Ataques', CW - 466, 'center']];
    const header = () => {
      pg.rect(M, y, CW, 14, { fill: C.teal });
      let x = M;
      cols.forEach(([t, w, al]) => { pg.text(t, al === 'center' ? x + w / 2 : x + 8, y + 10, { font: 'Times-Bold', size: 7, color: '#f1e8cc', tracking: 0.7, align: al === 'center' ? 'center' : 'left', upper: true }); x += w; });
      y += 14;
    };
    ensure(14 + 17 * 2);
    header();
    doc.weapons.forEach((w, r) => {
      const vals = [w.name, w.regular, w.dificil, w.extremo, w.dano, w.alcance, w.ataques];
      const nm = nameLines(String(w.name), cols[0][1] - 12, 'Times-Bold', 10, 9, 7.8);
      const rowH = nm.lines.length > 1 ? 25 : 17;
      if (y + rowH > BOTTOM) { newPage(); header(); }
      if (r % 2 === 0) pg.rect(M, y, CW, rowH, { fill: C.panel2, alpha: 0.6 });
      let x = M;
      cols.forEach(([, cw, al], k) => {
        const mid = y + rowH / 2;
        if (k === 0) {
          if (nm.lines.length === 1) pg.text(nm.lines[0], x + 8, mid + 3.6, { font: 'Times-Bold', size: nm.size, color: C.ink });
          else nm.lines.forEach((ln, i) => pg.text(ln, x + 8, mid - 1 + i * 8.4, { font: 'Times-Bold', size: nm.size, color: C.ink }));
        } else {
          const f = fit(String(vals[k]), cw - 8, 'Times-Roman', 9.4, 6.8);
          pg.text(f.s, x + cw / 2, mid + 3.4, { font: k <= 3 ? 'Times-Bold' : 'Times-Roman', size: f.sz, color: C.ink, align: 'center' });
        }
        x += cw;
      });
      y += rowH;
    });
    pg.line(M, y, M + CW, y, { color: C.tealD, lw: 0.8 });
    y += 16;
  }

  // ---------- Blocos de texto (rolam de uma página para outra) ----------
  const LH = 12.8;
  function textBlock(label, text, o = {}) {
    const size = o.size || 10, lh = o.lh || LH;
    const lines = wrap(text || '—', CW - 16, 'Times-Roman', size);
    ensure(20 + lh * Math.min(lines.length, 3));
    let top = y;
    const rail = () => { pg.rect(M, top, 2.6, y - top - 1, { fill: C.bronze }); };
    pg.text(label, M + 11, y + 8.5, { font: 'Times-Bold', size: 8.2, color: C.tealD, tracking: 1.4, upper: true });
    if (o.note) pg.text(o.note, M + CW, y + 8.5, { font: 'Times-Italic', size: 7.6, color: C.ink2, align: 'right' });
    y += 15;
    lines.forEach((ln) => {
      if (y + lh > BOTTOM) { rail(); newPage(); top = y; }
      pg.text(ln, M + 11, y + 9, { font: 'Times-Roman', size, color: text ? C.ink : C.ink2 });
      y += lh;
    });
    rail();
    y += 11;
  }

  function story() {
    heading('Antecedentes');
    doc.story.forEach(([label, v]) => textBlock(label, v));
  }

  function money() {
    heading('Dinheiro e recursos');
    const gap = 8, w = (CW - 2 * gap) / 3;
    const boxes = doc.money.map(([label, v]) => ({ label, lines: wrap(v || '—', w - 16, 'Times-Roman', 10.5).slice(0, 4) }));
    const h = 22 + Math.max(...boxes.map((b) => b.lines.length)) * 13 + 4;
    ensure(h);
    boxes.forEach((b, i) => {
      const x = M + i * (w + gap);
      chamfer(pg, x, y, w, h, 5, { fill: C.panel, stroke: C.tealD, lw: 0.9 });
      pg.text(b.label, x + 8, y + 13, { font: 'Times-Bold', size: 7.4, color: C.tealD, tracking: 1.3, upper: true });
      b.lines.forEach((ln, k) => pg.text(ln, x + 8, y + 27 + k * 13, { font: 'Times-Bold', size: 10.5, color: C.ink }));
    });
    y += h + 14;
  }

  // ---------- Montagem ----------
  firstPage();
  attributes();
  vitals();
  derived();
  skills();
  combat();
  story();
  textBlock('Equipamento e pertences', doc.equipment);
  money();
  textBlock('Histórico', doc.backstory);
  if (doc.companions.length) textBlock('Companheiros investigadores', doc.companions.join('  ·  '));

  // fecho em todas as páginas: ondas, nome e número da página
  const total = pdf.pages.length;
  pdf.pages.forEach((p, i) => {
    pg = p;
    waveLine(pg, M, PW - M, PH - 40, 1.6, 14, { stroke: C.teal, lw: 0.6, alpha: 0.55 });
    pg.text('O Arquivo de Londres  ·  ' + doc.name, M, PH - 26, { font: 'Times-Italic', size: 8, color: C.ink2 });
    pg.text(`Página ${i + 1} de ${total}`, PW - M, PH - 26, { font: 'Times-Italic', size: 8, color: C.ink2, align: 'right' });
  });
  return pdf.finish();
}
