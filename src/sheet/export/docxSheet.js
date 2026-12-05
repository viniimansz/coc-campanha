// Ficha em Word (.docx): o mesmo conteúdo do PDF, com a ilustração de Cthulhu na capa e uma faixa nas páginas seguintes.
// O .docx é um zip de arquivos XML; aqui o XML é montado "na mão" para o site não depender de nenhuma biblioteca.
import { zip } from './zip.js';
import { jpegInfo } from './pdfWriter.js';

const PAGE_W = 11906, PAGE_H = 16838;          // A4 em twips (1/20 de ponto)
const MARGIN = 850;                            // 1,5 cm
const TW = PAGE_W - MARGIN * 2;                // largura útil do texto
const EMU_W = 7560000;                         // 21 cm em EMU (largura da página, para as imagens de topo)

const P = {
  paper: 'EFE6CC', panel: 'F8F2E0', panel2: 'E9DFC2', ink: '16201F', ink2: '47564F', abyss: '06161A',
  tealD: '0E3B42', teal: '1D6F6A', tealL: '58B9AB', bronze: 'A8843F', bronzeL: 'D9B970', line: 'B9A674',
  blood: 'A3262E', sanity: '2F6F8F', magic: '6A4FA0', cream: 'F4ECD6',
};
const SYM = 'Segoe UI Symbol';

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
  + 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
  + 'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// ---------- texto ----------
const BAD_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
// Metades soltas de emoji (pares quebrados) deixam o XML inválido; sem "lookbehind" para funcionar em navegadores mais antigos
function dropLoneSurrogates(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF) {
      const n = s.charCodeAt(i + 1);
      if (n >= 0xDC00 && n <= 0xDFFF) { out += s[i] + s[i + 1]; i++; }
    } else if (c < 0xDC00 || c > 0xDFFF) out += s[i];
  }
  return out;
}
function esc(s) {
  return dropLoneSurrogates(String(s ?? '').replace(BAD_CHARS, ''))
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---------- trechos de texto (w:r) ----------
function rpr(o = {}) {
  let s = '';
  if (o.font) s += `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:eastAsia="${o.font}" w:cs="${o.font}"/>`;
  if (o.b) s += '<w:b/><w:bCs/>';
  if (o.i) s += '<w:i/><w:iCs/>';
  if (o.caps) s += '<w:caps/>';
  if (o.color) s += `<w:color w:val="${o.color}"/>`;
  if (o.spacing) s += `<w:spacing w:val="${o.spacing}"/>`;
  if (o.sz) s += `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>`;
  return s ? `<w:rPr>${s}</w:rPr>` : '';
}
function run(text, o = {}) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const inner = lines.map((l, i) => (i ? '<w:br/>' : '') + (l ? `<w:t xml:space="preserve">${esc(l)}</w:t>` : '')).join('');
  return `<w:r>${rpr(o)}${inner}</w:r>`;
}
const tabRun = (o) => `<w:r>${rpr(o)}<w:tab/></w:r>`;
const field = (instr, shown, o) => `<w:fldSimple w:instr=" ${instr} "><w:r>${rpr(o)}<w:t>${shown}</w:t></w:r></w:fldSimple>`;

// ---------- parágrafos (w:p) — os filhos de w:pPr seguem a ordem exigida pelo esquema ----------
const side = (name, o = {}) => `<w:${name} w:val="${o.val || 'single'}" w:sz="${o.sz ?? 4}" w:space="${o.space ?? 0}" w:color="${o.color || 'auto'}"/>`;
const box = (color, sz = 8) => side('top', { sz, color }) + side('left', { sz, color }) + side('bottom', { sz, color }) + side('right', { sz, color });

function para(content = '', o = {}) {
  let p = '';
  if (o.style) p += `<w:pStyle w:val="${o.style}"/>`;
  if (o.keepNext) p += '<w:keepNext/>';
  if (o.keepLines) p += '<w:keepLines/>';
  if (o.bdr) p += `<w:pBdr>${o.bdr}</w:pBdr>`;
  if (o.fill) p += `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`;
  if (o.tabs) p += `<w:tabs>${o.tabs.map((t) => `<w:tab w:val="${t.val}" w:pos="${t.pos}"/>`).join('')}</w:tabs>`;
  if (o.sp) {
    const a = [];
    if (o.sp.before != null) a.push(`w:before="${o.sp.before}"`);
    if (o.sp.after != null) a.push(`w:after="${o.sp.after}"`);
    if (o.sp.line != null) a.push(`w:line="${o.sp.line}" w:lineRule="${o.sp.rule || 'auto'}"`);
    p += `<w:spacing ${a.join(' ')}/>`;
  }
  if (o.ind) {
    const a = [];
    if (o.ind.left != null) a.push(`w:left="${o.ind.left}"`);
    if (o.ind.right != null) a.push(`w:right="${o.ind.right}"`);
    p += `<w:ind ${a.join(' ')}/>`;
  }
  if (o.jc) p += `<w:jc w:val="${o.jc}"/>`;
  if (o.mark) p += `<w:rPr><w:sz w:val="${o.mark}"/><w:szCs w:val="${o.mark}"/></w:rPr>`;
  return `<w:p>${p ? `<w:pPr>${p}</w:pPr>` : ''}${content}</w:p>`;
}

// Parágrafo vazio de altura exata, para separar tabelas (duas tabelas coladas viram uma no Word)
const gap = (h, keepNext = false) => para('', { keepNext, sp: { before: 0, after: 0, line: h, rule: 'exact' }, mark: 2 });

// ---------- tabelas ----------
const margins = (m) => ['top', 'left', 'bottom', 'right'].filter((k) => m[k] != null).map((k) => `<w:${k} w:w="${m[k]}" w:type="dxa"/>`).join('');

function cell(content, o) {
  let pr = `<w:tcW w:w="${o.w}" w:type="dxa"/>`;
  if (o.span > 1) pr += `<w:gridSpan w:val="${o.span}"/>`;
  if (o.borders) pr += `<w:tcBorders>${o.borders}</w:tcBorders>`;
  if (o.fill) pr += `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`;
  if (o.mar) pr += `<w:tcMar>${margins(o.mar)}</w:tcMar>`;
  if (o.vAlign) pr += `<w:vAlign w:val="${o.vAlign}"/>`;
  return `<w:tc><w:tcPr>${pr}</w:tcPr>${content || para('')}</w:tc>`;
}
function row(cells, o = {}) {
  let pr = '';
  if (o.cantSplit) pr += '<w:cantSplit/>';
  if (o.height) pr += `<w:trHeight w:val="${o.height}" w:hRule="${o.exact ? 'exact' : 'atLeast'}"/>`;
  if (o.header) pr += '<w:tblHeader/>';
  return `<w:tr>${pr ? `<w:trPr>${pr}</w:trPr>` : ''}${cells.join('')}</w:tr>`;
}
function table(rows, widths, o = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  let pr = `<w:tblW w:w="${total}" w:type="dxa"/>`;
  if (o.spacing) pr += `<w:tblCellSpacing w:w="${o.spacing}" w:type="dxa"/>`;
  if (o.ind != null) pr += `<w:tblInd w:w="${o.ind}" w:type="dxa"/>`;
  if (o.borders) pr += `<w:tblBorders>${o.borders}</w:tblBorders>`;
  pr += '<w:tblLayout w:type="fixed"/>';
  if (o.mar) pr += `<w:tblCellMar>${margins(o.mar)}</w:tblCellMar>`;
  return `<w:tbl><w:tblPr>${pr}</w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
}
// Larguras (em twips) que cabem na largura útil, já descontando o espaço entre as células
function spaced(parts, sp) {
  const sum = parts.reduce((a, b) => a + b, 0);
  const room = TW - sp * (parts.length + 1);
  const ws = parts.map((p) => Math.floor((room * p) / sum));
  ws[ws.length - 1] += room - ws.reduce((a, b) => a + b, 0);
  return ws;
}

// ---------- imagens ----------
function inlineImage(rId, id, name, descr, cx, cy) {
  return `<w:r><w:rPr><w:noProof/><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">`
    + `<wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="${esc(name)}" descr="${esc(descr)}"/>`
    + `<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>`
    + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>`
    + `<pic:nvPicPr><pic:cNvPr id="${id}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>`
    + `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}
// Imagem de largura de página inteira (passa por cima das margens) com o fundo escuro atrás
function bannerParagraph(rId, id, bytes, descr) {
  const info = jpegInfo(bytes);
  const cy = Math.round((EMU_W * info.h) / info.w);
  return para(inlineImage(rId, id, 'Ilustração', descr, EMU_W, cy), { fill: P.abyss, ind: { left: -MARGIN, right: -MARGIN }, sp: { before: 0, after: 0, line: 240 }, mark: 2 });
}

// ---------- blocos da ficha ----------
function heading(title) {
  const text = run('◆  ', { font: SYM, color: P.bronzeL, sz: 16 }) + run(title);
  const c = cell(para(text, { style: 'Heading1', keepNext: true, sp: { before: 50, after: 50 } }),
    { w: TW, fill: P.tealD, borders: side('bottom', { sz: 12, color: P.bronze }), mar: { top: 20, left: 160, bottom: 20, right: 160 }, vAlign: 'center' });
  return table([row([c], { cantSplit: true })], [TW]) + gap(70, true);
}

function titleBlock(d, hasCover) {
  const widths = [1250, 2700, 1650, 2450, 3856];             // soma = largura da página
  const len = d.name.length;
  const nameSz = len <= 20 ? 76 : len <= 30 ? 60 : len <= 44 ? 48 : 38;
  const sub = [d.occupation, d.era].filter(Boolean).join('  ·  ');
  const top = para(run('Ficha de Investigador  ·  O Arquivo de Londres', { b: true, caps: true, sz: 17, spacing: 70, color: P.bronzeL }), { jc: 'center', sp: { before: hasCover ? 120 : 360, after: 60 } })
    + para(run(d.name, { b: true, sz: nameSz, color: P.cream }), { jc: 'center', sp: { before: 0, after: 40 } })
    + para('', { jc: 'center', bdr: side('bottom', { sz: 6, color: P.bronze, space: 1 }), ind: { left: 3600, right: 3600 }, sp: { before: 0, after: 60, line: 60, rule: 'exact' }, mark: 2 })
    + para(run(sub || ' ', { i: true, sz: 28, color: P.tealL }), { jc: 'center', sp: { before: 40, after: 120 } });
  const rowA = row([cell(top, { w: PAGE_W, span: 5, fill: P.abyss, mar: { top: 0, left: 200, bottom: 0, right: 200 } })]);
  const facts = d.facts.map(([label, value], i) => {
    const v = value || '—';
    const content = para(run(label, { b: true, caps: true, sz: 14, spacing: 40, color: P.bronzeL }), { jc: 'center', sp: { before: 0, after: 30 } })
      + para(run(v, { sz: v.length > 40 ? 16 : 20, color: P.cream }), { jc: 'center', sp: { before: 0, after: 0 } });
    const borders = side('top', { sz: 4, color: P.bronze }) + (i > 0 ? side('left', { sz: 4, color: P.tealD }) : '');
    return cell(content, { w: widths[i], fill: P.abyss, borders, mar: { top: 110, left: 90, bottom: 220, right: 90 }, vAlign: 'center' });
  });
  return table([rowA, row(facts, { cantSplit: true })], widths, { ind: -MARGIN }) + gap(160);
}

function attributesBlock(d) {
  const sp = 50;
  const ws = spaced(Array(8).fill(1), sp);
  const cells = d.attrs.map((a, i) => cell(
    para(run(a.abbr, { b: true, caps: true, sz: 22, spacing: 40, color: P.cream }), { jc: 'center', fill: P.tealD, sp: { before: 40, after: 40 } })
    + para(run(String(a.value), { b: true, sz: 56 }), { jc: 'center', sp: { before: 30, after: 0 } })
    + para(run('1/2 ', { sz: 14, color: P.ink2 }) + run(String(a.half), { b: true, sz: 20 }) + run('     1/5 ', { sz: 14, color: P.ink2 }) + run(String(a.fifth), { b: true, sz: 20 }),
      { jc: 'center', bdr: side('top', { sz: 4, color: P.line, space: 2 }), sp: { before: 20, after: 60 } }),
    { w: ws[i], fill: P.panel, borders: box(P.tealD, 8), mar: { top: 0, left: 0, bottom: 0, right: 0 } }));
  return heading('Características') + table([row(cells, { cantSplit: true })], ws, { spacing: sp });
}

// Barra de vida / sanidade / magia: uma tabela pequena em que a parte colorida é proporcional ao valor atual
function bar(cur, max, color, inner) {
  const pct = max > 0 ? Math.min(1, Math.max(0, cur / max)) : 0;
  const wf = Math.round(inner * pct);
  const wr = inner - wf;
  const tiny = para('', { sp: { before: 0, after: 0, line: 40, rule: 'exact' }, mark: 2 });
  const cells = [];
  if (wf > 0) cells.push(cell(tiny, { w: wf, fill: color }));
  if (wr > 0) cells.push(cell(tiny, { w: wr, fill: P.panel2 }));
  return table([row(cells, { height: 110, exact: true })], [wf, wr].filter((x) => x > 0), { borders: side('top', { sz: 4, color: P.tealD }) + side('left', { sz: 4, color: P.tealD }) + side('bottom', { sz: 4, color: P.tealD }) + side('right', { sz: 4, color: P.tealD }), mar: { top: 0, left: 0, bottom: 0, right: 0 } })
    + gap(20);
}

function vitalsBlock(d) {
  const sp = 50;
  const ws = spaced([28, 28, 28, 18], sp);
  const cols = [P.blood, P.sanity, P.magic];
  const mar = { top: 90, left: 140, bottom: 90, right: 140 };
  const cells = d.vitals.map((v, i) => {
    const inner = ws[i] - mar.left - mar.right;
    return cell(
      para(run(v.label, { b: true, caps: true, sz: 16, spacing: 30, color: cols[i] }), { sp: { before: 0, after: 20 }, keepNext: true })
      + para(run(String(v.cur), { b: true, sz: 48 }) + run('  /  ' + v.max, { sz: 24, color: P.ink2 }), { sp: { before: 0, after: 50 }, keepNext: true })
      + bar(v.cur, v.max, cols[i], inner),
      { w: ws[i], fill: P.panel, borders: box(P.tealD, 8), mar });
  });
  cells.push(cell(
    para(run('Sorte', { b: true, caps: true, sz: 16, spacing: 30, color: P.bronze }), { sp: { before: 0, after: 20 } })
    + para(run(String(d.luck), { b: true, sz: 64 }), { jc: 'center', sp: { before: 0, after: 0 } }),
    { w: ws[3], fill: P.panel, borders: box(P.tealD, 8), mar }));
  return heading('Estado do Investigador') + table([row(cells, { cantSplit: true })], ws, { spacing: sp });
}

function derivedBlock(d) {
  const sp = 50;
  const ws = spaced(Array(d.derived.length).fill(1), sp);
  const cells = d.derived.map(([label, value], i) => cell(
    para(run(label, { b: true, caps: true, sz: 15, spacing: 30, color: P.tealD }), { jc: 'center', sp: { before: 0, after: 20 } })
    + para(run(value, { b: true, sz: 40 }), { jc: 'center', sp: { before: 0, after: 0 } }),
    { w: ws[i], fill: P.panel, borders: box(P.tealD, 8), mar: { top: 90, left: 60, bottom: 90, right: 60 } }));
  return heading('Valores Derivados') + table([row(cells, { cantSplit: true })], ws, { spacing: sp });
}

function skillsBlock(d) {
  if (!d.skills.length) return '';
  const cols = 3;
  const per = Math.ceil(d.skills.length / cols);              // preenche de cima para baixo, coluna a coluna, como na ficha
  const gw = [330, 1722, 450, 450, 450];                      // quadradinho, nome, %, 1/2, 1/5 (soma 3402 = um terço)
  const widths = [].concat(gw, gw, gw);
  const sep = (g, k) => (g > 0 && k === 0 ? side('left', { sz: 6, color: P.line }) : '');
  const hdrCell = (text, w, span, g, k, jc) => cell(para(run(text, { b: true, caps: true, sz: 14, spacing: 30, color: P.cream }), { jc }),
    { w, span, fill: P.teal, borders: sep(g, k), mar: { top: 30, left: 60, bottom: 30, right: 60 }, vAlign: 'center' });
  const head = [];
  for (let g = 0; g < cols; g++) {
    head.push(hdrCell('Perícia', gw[0] + gw[1], 2, g, 0, 'left'), hdrCell('%', gw[2], 1, g, 2, 'center'), hdrCell('1/2', gw[3], 1, g, 3, 'center'), hdrCell('1/5', gw[4], 1, g, 4, 'center'));
  }
  const rows = [row(head, { cantSplit: true, header: true })];
  for (let r = 0; r < per; r++) {
    const fill = r % 2 === 0 ? P.panel : null;
    const cells = [];
    for (let g = 0; g < cols; g++) {
      const s = d.skills[g * per + r];
      const mar = { top: 18, left: 50, bottom: 18, right: 50 };
      const mk = (content, k, jc) => cell(para(content, { jc: jc || 'left' }), { w: gw[k], fill, borders: sep(g, k), mar, vAlign: 'center' });
      if (!s) { for (let k = 0; k < 5; k++) cells.push(mk('', k)); continue; }
      const len = s.name.length;
      cells.push(
        mk(run(s.used ? '☒' : '☐', { font: SYM, sz: 20, color: s.used ? P.tealD : P.ink2 }), 0, 'center'),
        mk(run(s.name, { b: s.used, sz: len > 30 ? 15 : len > 22 ? 17 : 20 }), 1),
        mk(run(String(s.total), { b: true, sz: 20 }), 2, 'center'),
        mk(run(String(s.half), { sz: 17, color: P.ink2 }), 3, 'center'),
        mk(run(String(s.fifth), { sz: 17, color: P.ink2 }), 4, 'center'),
      );
    }
    rows.push(row(cells, { cantSplit: true }));
  }
  const note = para(run('☒ marcada = usada com sucesso (pode evoluir)', { i: true, sz: 16, color: P.ink2 }), { jc: 'right', sp: { before: 0, after: 60 }, keepNext: true });
  return heading('Perícias do Investigador') + note + table(rows, widths, {});
}

function combatBlock(d) {
  const widths = [2900, 1000, 1000, 1000, 1706, 1500, 1100];
  const labels = ['Arma', 'Regular', 'Difícil', 'Extremo', 'Dano', 'Alcance', 'Ataques'];
  const head = row(labels.map((l, i) => cell(para(run(l, { b: true, caps: true, sz: 15, spacing: 30, color: P.cream }), { jc: i ? 'center' : 'left' }),
    { w: widths[i], fill: P.teal, mar: { top: 40, left: 90, bottom: 40, right: 90 }, vAlign: 'center' })), { cantSplit: true, header: true });
  const rows = d.weapons.map((w, r) => {
    const fill = r % 2 === 0 ? P.panel : null;
    const vals = [w.name, w.regular, w.dificil, w.extremo, w.dano, w.alcance, w.ataques];
    return row(vals.map((v, i) => cell(para(run(String(v), { b: i < 4, sz: i === 0 && String(v).length > 34 ? 17 : 20 }), { jc: i ? 'center' : 'left' }),
      { w: widths[i], fill, mar: { top: 40, left: 90, bottom: 40, right: 90 }, vAlign: 'center' })), { cantSplit: true });
  });
  return heading('Combate') + table([head, ...rows], widths, { borders: side('bottom', { sz: 8, color: P.tealD }) });
}

// Um item de texto livre (antecedentes, equipamento, histórico...) com a barrinha de bronze ao lado
function textBlock(label, text) {
  const value = String(text || '').trim();
  if (!value) return '';
  const bdr = side('left', { sz: 24, space: 8, color: P.bronze });
  const lab = para(run(label, { b: true, caps: true, sz: 17, spacing: 50, color: P.tealD }), { keepNext: true, bdr, ind: { left: 240 }, sp: { before: 130, after: 20 } });
  const body = value.split(/\n\s*\n/).map((p, i, all) => para(run(p.trim(), { sz: 22 }), { bdr, ind: { left: 240 }, sp: { before: 0, after: i === all.length - 1 ? 40 : 100, line: 264 } })).join('');
  return lab + body;
}

function moneyBlock(d) {
  if (!d.money.some(([, v]) => v)) return '';
  const sp = 50;
  const ws = spaced([1, 1, 1], sp);
  const cells = d.money.map(([label, value], i) => cell(
    para(run(label, { b: true, caps: true, sz: 15, spacing: 30, color: P.tealD }), { sp: { before: 0, after: 20 } })
    + para(run(value || '—', { b: true, sz: 26 }), {}),
    { w: ws[i], fill: P.panel, borders: box(P.tealD, 8), mar: { top: 80, left: 140, bottom: 80, right: 140 } }));
  return gap(120) + heading('Dinheiro e Recursos') + table([row(cells, { cantSplit: true })], ws, { spacing: sp });
}

// ---------- cabeçalhos e rodapé ----------
function headerFirst(hasCover) {
  return `${XML_HEAD}<w:hdr ${NS}>${hasCover ? bannerParagraph('rId1', 1, hasCover, 'Ilustração de Cthulhu, gigante e sombrio, com o olho vermelho brilhando entre nuvens de tempestade') : para('', { sp: { before: 0, after: 0 }, mark: 2 })}</w:hdr>`;
}
function headerDefault(d, strip) {
  const line = para(run('Ficha de Investigador', { b: true, caps: true, sz: 16, spacing: 70, color: P.teal }) + tabRun() + run(d.name, { i: true, sz: 20, color: P.ink2 }),
    { tabs: [{ val: 'right', pos: TW }], sp: { before: 90, after: 0 } });
  return `${XML_HEAD}<w:hdr ${NS}>${strip ? bannerParagraph('rId1', 2, strip, 'Faixa com o olho vermelho de Cthulhu entre as nuvens') : ''}${line}</w:hdr>`;
}
function footer(d) {
  const o = { i: true, sz: 16, color: P.ink2 };
  const p = para(run('O Arquivo de Londres  ·  ' + d.name, o) + tabRun(o) + run('Página ', o) + field('PAGE', '1', o) + run(' de ', o) + field('NUMPAGES', '1', o),
    { bdr: side('top', { sz: 4, color: P.bronze, space: 4 }), tabs: [{ val: 'right', pos: TW }], sp: { before: 0, after: 0 } });
  return `${XML_HEAD}<w:ftr ${NS}>${p}</w:ftr>`;
}

// ---------- partes fixas do pacote ----------
const CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const contentTypes = `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
  + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
  + '<Default Extension="xml" ContentType="application/xml"/>'
  + '<Default Extension="jpg" ContentType="image/jpeg"/>'
  + `<Override PartName="/word/document.xml" ContentType="${CT}document.main+xml"/>`
  + `<Override PartName="/word/styles.xml" ContentType="${CT}styles+xml"/>`
  + `<Override PartName="/word/settings.xml" ContentType="${CT}settings+xml"/>`
  + `<Override PartName="/word/header1.xml" ContentType="${CT}header+xml"/>`
  + `<Override PartName="/word/header2.xml" ContentType="${CT}header+xml"/>`
  + `<Override PartName="/word/footer1.xml" ContentType="${CT}footer+xml"/>`
  + `<Override PartName="/word/footer2.xml" ContentType="${CT}footer+xml"/>`
  + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
  + '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>'
  + '</Types>';

const rootRels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
  + `<Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/>`
  + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
  + `<Relationship Id="rId3" Type="${REL}extended-properties" Target="docProps/app.xml"/>`
  + '</Relationships>';

const docRels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
  + `<Relationship Id="rId1" Type="${REL}styles" Target="styles.xml"/>`
  + `<Relationship Id="rId2" Type="${REL}settings" Target="settings.xml"/>`
  + `<Relationship Id="rId3" Type="${REL}header" Target="header1.xml"/>`
  + `<Relationship Id="rId4" Type="${REL}header" Target="header2.xml"/>`
  + `<Relationship Id="rId5" Type="${REL}footer" Target="footer1.xml"/>`
  + `<Relationship Id="rId6" Type="${REL}footer" Target="footer2.xml"/>`
  + '</Relationships>';

const imageRels = (file) => `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}image" Target="media/${file}"/></Relationships>`;
const emptyRels = `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;

const styles = `${XML_HEAD}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`
  + '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/>'
  + `<w:color w:val="${P.ink}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="pt-BR" w:eastAsia="pt-BR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>`
  + '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
  + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
  + '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>'
  + '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>'
  + '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>'
  + '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/>'
  + '<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="0" w:after="0"/><w:outlineLvl w:val="0"/></w:pPr>'
  + `<w:rPr><w:b/><w:bCs/><w:caps/><w:color w:val="${P.cream}"/><w:spacing w:val="60"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style>`
  + '</w:styles>';

const settings = `${XML_HEAD}<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">`
  + '<w:zoom w:percent="100"/><w:displayBackgroundShape/><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/>'
  + '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>'
  + '<w:themeFontLang w:val="pt-BR"/></w:settings>';

function coreProps(d) {
  const iso = (d.generatedAt instanceof Date ? d.generatedAt : new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
  return `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" `
    + 'xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:title>${esc('Ficha de Investigador — ' + d.name)}</dc:title><dc:creator>O Arquivo de Londres</dc:creator><cp:lastModifiedBy>O Arquivo de Londres</cp:lastModifiedBy>`
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${iso}</dcterms:modified></cp:coreProperties>`;
}
const appProps = `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>O Arquivo de Londres</Application></Properties>`;

// ---------- documento ----------
export async function buildDocx(d, art = {}) {
  const cover = art && art.cover ? art.cover : null;
  const strip = art && art.strip ? art.strip : null;

  const storyHas = d.story.some(([, v]) => v) || d.equipment;
  const body = [
    titleBlock(d, !!cover),
    attributesBlock(d), gap(160),
    vitalsBlock(d), gap(160),
    derivedBlock(d), gap(200),
    skillsBlock(d), gap(200),
    combatBlock(d), gap(200),
    storyHas ? heading('Antecedentes') : '',
    ...d.story.map(([label, v]) => textBlock(label, v)),
    textBlock('Equipamento e Pertences', d.equipment),
    moneyBlock(d),
    textBlock('Histórico', d.backstory),
    textBlock('Companheiros Investigadores', d.companions.join('  ·  ')),
  ].join('');

  const sect = '<w:sectPr>'
    + '<w:headerReference w:type="default" r:id="rId4"/><w:headerReference w:type="first" r:id="rId3"/>'
    + '<w:footerReference w:type="default" r:id="rId5"/><w:footerReference w:type="first" r:id="rId6"/>'
    + `<w:pgSz w:w="${PAGE_W}" w:h="${PAGE_H}"/>`
    + `<w:pgMar w:top="1500" w:right="${MARGIN}" w:bottom="1000" w:left="${MARGIN}" w:header="0" w:footer="420" w:gutter="0"/>`
    + '<w:cols w:space="708"/><w:titlePg/></w:sectPr>';

  const documentXml = `${XML_HEAD}<w:document ${NS}><w:background w:color="${P.paper}"/><w:body>${body}${gap(40)}${sect}</w:body></w:document>`;

  const files = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/settings.xml', data: settings },
    { name: 'word/header1.xml', data: headerFirst(cover) },
    { name: 'word/header2.xml', data: headerDefault(d, strip) },
    { name: 'word/footer1.xml', data: footer(d) },
    { name: 'word/footer2.xml', data: footer(d) },
    { name: 'word/_rels/header1.xml.rels', data: cover ? imageRels('capa.jpg') : emptyRels },
    { name: 'word/_rels/header2.xml.rels', data: strip ? imageRels('faixa.jpg') : emptyRels },
    { name: 'docProps/core.xml', data: coreProps(d) },
    { name: 'docProps/app.xml', data: appProps },
  ];
  if (cover) files.push({ name: 'word/media/capa.jpg', data: cover, store: true });
  if (strip) files.push({ name: 'word/media/faixa.jpg', data: strip, store: true });
  return zip(files);
}
