// ============================================================
// Ilustrações das armas da Tabela XVII: silhuetas em SVG feitas para este site.
// Não são fotos (sem direitos autorais, sem arquivos para baixar) e usam a cor do tema (currentColor).
// Cada arma aponta para um desenho; modelos parecidos dividem o mesmo desenho com pequenas variações.
// Quadro de 200 x 80, arma sempre de lado, boca do cano ou ponta para a direita.
// Classes no CSS (.weapon-art): .s = só traço, .d = detalhe médio, .x = detalhe leve.
// ============================================================
import { WEAPONS } from './weapons.js';

const n = (v) => Math.round(v * 10) / 10;
const cl = (c) => (c ? ` class="${c}"` : '');
const R = (x, y, w, h, r = 0, c = '') => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${r}"` : ''}${cl(c)}/>`;
const P = (pts, c = '') => `<polygon points="${pts}"${cl(c)}/>`;
const C = (cx, cy, r, c = '') => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"${cl(c)}/>`;
const E = (cx, cy, rx, ry, c = '') => `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"${cl(c)}/>`;
const F = (d, c = '') => `<path d="${d}"${cl(c)}/>`;
const S = (d, w = 2.5, c = '', x = '') => `<path d="${d}" class="s${c ? ' ' + c : ''}" stroke-width="${w}"${x ? ' ' + x : ''}/>`;
const G = (cx, cy, r, w = 3, c = '') => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" class="s${c ? ' ' + c : ''}" stroke-width="${w}"/>`;

// Centraliza o desenho no quadro e o escala para a largura w (sem passar de 66 de altura)
function fit(art) {
  const [x0, y0, x1, y1] = art.box;
  const k = Math.min(Math.min(190, art.w * 1.22) / (x1 - x0), 68 / (y1 - y0));
  const tx = 100 - ((x0 + x1) / 2) * k;
  const ty = 40 - ((y0 + y1) / 2) * k;
  return `<g transform="translate(${n(tx)} ${n(ty)}) scale(${n(k)})">${art.s}</g>`;
}

// ---------- Armas de mão (pistolas) ----------
function pistol({ slide = 98, h = 14, hammer = false, cut = false, rail = false, flat = false, w = 112 } = {}) {
  const L = 52 + slide;
  let s = '';
  s += R(52, 24, slide, h, flat ? 2 : 3);                       // corrediça
  s += R(L, 24 + (h - 7) / 2, 6, 7, 1);                         // boca do cano
  if (rail) s += R(60, 20, slide - 20, 3, 1, 'd');
  s += R(57, 20.5, 5, 3.5) + R(L - 9, 20.5, 4, 3.5);            // miras
  if (hammer) s += P('52,26 44,21 52,19 57,26');
  s += R(58, 24 + h, slide - 38, 6, 2);                         // armação
  s += P(`60,${24 + h + 2} 92,${24 + h + 2} 83,72 52,72`);      // empunhadura
  s += S(`M94 ${24 + h + 6} V${24 + h + 14} Q94 ${24 + h + 19} 99 ${24 + h + 19} H112 Q117 ${24 + h + 19} 117 ${24 + h + 14} V${24 + h + 6}`, 2.5); // guarda-mato
  s += S(`M104 ${24 + h + 6} V${24 + h + 12}`, 2.5);            // gatilho
  s += S(`M${L - 30} 27 v${h - 6} M${L - 25} 27 v${h - 6} M${L - 20} 27 v${h - 6}`, 1.6, 'd'); // serrilha
  if (cut) s += R(L - 50, 26, 22, 7, 1, 'x');
  s += S('M62 52 L58 66 M70 52 L66 66 M78 52 L74 66', 1.4, 'x');
  s += R(50, 72, 36, 3, 1, 'd');
  return { s, box: [44, 19, L + 6, 76], w };
}

function derringer() {
  let s = '';
  s += R(72, 22, 80, 9, 2) + R(72, 32, 80, 9, 2);                // dois canos sobrepostos
  s += R(148, 19.5, 4, 3);                                       // massa de mira
  s += R(52, 24, 26, 18, 3);                                     // bloco da culatra
  s += P('58,26 48,22 50,14 62,19');                             // cão
  s += P('54,40 78,40 74,52 68,72 46,72 42,62 46,50');           // empunhadura "cabeça de pássaro"
  s += S('M80 42 Q82 52 92 50', 2.2);                            // guarda-mato
  s += S('M52 56 L50 66 M60 56 L58 68', 1.4, 'x');
  return { s, box: [42, 14, 154, 72], w: 96 };
}

function luger() {
  let s = '';
  s += R(52, 25, 106, 6, 2);                                     // cano longo
  s += R(54, 22, 40, 17, 3);                                     // ferrolho e receptor
  s += C(59, 26, 5, 'x');                                        // articulação (joelho)
  s += R(154, 20, 4, 6);
  s += P('78,39 98,39 84,72 62,72');                             // empunhadura inclinada
  s += S('M100 41 Q102 52 92 52 H88', 2.2);
  s += S('M82 44 L74 66 M89 44 L81 66', 1.4, 'x');
  s += R(60, 72, 24, 3, 1, 'd');
  return { s, box: [52, 20, 160, 76], w: 112 };
}

function flintlock() {
  let s = '';
  s += R(84, 26, 88, 7, 1.5);                                    // cano
  s += R(168, 23.5, 8, 12, 2);                                   // boca alargada
  s += R(100, 34, 62, 3, 1.5, 'd');                              // vareta
  s += R(68, 29, 38, 12, 3);                                     // fecho (placa)
  s += P('72,29 80,29 84,21 76,19');                             // cão com a pederneira
  s += R(96, 24, 8, 3);                                          // caçoleta
  s += F('M66 40 L100 40 Q98 52 88 62 Q82 72 68 72 Q54 70 54 60 Q60 50 66 40 Z'); // coronha curva
  s += S('M94 42 Q94 54 84 54', 2.2);
  return { s, box: [54, 19, 176, 72], w: 120 };
}

// ---------- Revólveres ----------
function revolver({ barrel = 40, rib = false, w = 112 } = {}) {
  const bx = 114, tip = bx + barrel;
  let s = '';
  s += R(58, 24, 34, 18, 3);                                     // armação
  s += R(60, 20, bx - 60 + barrel, 5, 1.5);                      // ponte superior até a boca
  s += R(88, 23, 28, 21, 4);                                     // tambor
  s += S('M95 25 V42 M102 25 V42 M109 25 V42', 1.5, 'x');        // estrias do tambor
  s += R(bx, 25, barrel, 8, 1.5);                                // cano
  s += R(bx, 33, barrel * 0.5, 5, 1);                            // capa do extrator
  s += R(tip - 5, 16.5, 3.5, 4);                                 // massa de mira
  if (rib) s += R(bx + 2, 25, barrel - 4, 2.4, 1, 'x');
  s += F('M62 24 Q50 24 48 13 L58 11 Q62 18 70 22 Z');           // cão
  s += P('60,40 80,40 76,52 68,74 44,74 41,66 52,52');           // empunhadura
  s += S('M86 42 Q88 56 72 56 H64', 2.4);                        // guarda-mato
  s += S('M76 42 V50', 2.2);                                     // gatilho
  s += S('M50 60 L48 70 M58 58 L56 70', 1.4, 'x');
  return { s, box: [41, 11, tip + 2, 74], w };
}

// ---------- Armas longas: montador por peças ----------
function gun(o = {}) {
  const {
    stock = 'wood', sl = 56, rl = 34, barrel = 80, bt = 5, fore = 'wood', fl = 40, mag = null,
    scope = false, bolt = false, lever = false, pump = false, tube = false, double = false, pgrip = false,
    bipod = false, brake = false, handle = false, hammer = false, bands = false, bulb = false, gas = false,
    w = 184, magx = 0,
  } = o;
  const sx = 8, rx = sx + sl, ex = rx + rl, mx = ex + barrel;
  const by = 33 - bt / 2;
  let s = '';
  // coronha
  if (stock === 'wood') s += F(`M${sx} 31 Q${sx} 28 ${sx + 4} 29 L${rx + 6} 28 V44 L${rx - 6} 45 Q${rx - 16} 47 ${sx + 20} 53 L${sx + 4} 60 Q${sx} 60 ${sx} 56 Z`);
  else if (stock === 'tac') s += P(`${sx},29 ${sx + 28},31 ${sx + 28},43 ${sx},50`) + R(sx + 28, 33, rx - sx - 22, 6, 1);
  else if (stock === 'skeleton') s += S(`M${sx} 31 L${rx + 4} 30 M${sx} 31 V52 M${sx} 52 L${rx - 8} 44`, 3.2);
  else if (stock === 'wire') s += S(`M${rx} 34 L${sx + 6} 34 V48 L${rx - 2} 44`, 2.4);
  // cano e receptor
  s += R(rx + 6, by, mx - rx - 6, bt, 1.5);
  if (double) s += R(rx + 6, by + bt + 1, mx - rx - 6, bt, 1.5);
  s += R(rx, 28, rl, 14, 2);
  s += R(rx + 8, 30, 12, 4, 1, 'x');
  // guarda-mão
  const fy = double ? by + bt * 2 + 2 : 36;
  if (fore === 'wood' && fl) s += R(ex - 2, fy, fl, 8, 2);
  if (fore === 'rail' && fl) { s += R(ex, 27.5, fl, 13, 2); s += S(`M${ex + 8} 34 h${fl - 16}`, 1.4, 'x'); }
  if (gas) s += R(ex - 4, by - 6, Math.min(barrel, fl + 20), 4, 1.5);
  if (tube) s += R(ex, 38, barrel * 0.8, 4, 2);
  if (pump) { s += R(ex + 10, 37, 38, 9, 2); s += S(`M${ex + 18} 38 v7 M${ex + 24} 38 v7 M${ex + 30} 38 v7 M${ex + 36} 38 v7`, 1.4, 'x'); }
  if (bands) s += R(ex + 6, by - 2, 3, 15, 1) + R(ex + 30, by - 2, 3, 15, 1) + R(ex + 54, by - 2, 3, 15, 1);
  if (bulb) s += C(ex - 6, 46, 13);
  if (brake) s += R(mx, 28.5, 8, 9, 1) + S(`M${mx + 3} 30 v6`, 1.2, 'x');
  if (hammer) s += P(`${rx + 2},28 ${rx - 6},22 ${rx},19 ${rx + 8},26`);
  // empunhadura e guarda-mato
  const gx = pgrip ? rx + 14 : rx + 2;
  if (pgrip) s += P(`${rx + 1},42 ${rx + 14},42 ${rx + 10},62 ${rx - 4},62`);
  if (lever) s += S(`M${gx} 42 V50 Q${gx} 58 ${gx + 8} 58 H${gx + 30} Q${gx + 38} 58 ${gx + 38} 50 V44`, 2.4);
  else s += S(`M${gx} 42 V46 Q${gx} 50 ${gx + 4} 50 H${gx + 14} Q${gx + 18} 50 ${gx + 18} 46 V42`, 2.2);
  // carregador
  const a = gx + 22 + magx;
  if (mag === 'box') s += R(a, 42, 11, 17, 1);
  else if (mag === 'long') s += R(a, 42, 10, 27, 1);
  else if (mag === 'curve') s += F(`M${a} 42 H${a + 12} Q${a + 24} 52 ${a + 26} 66 H${a + 13} Q${a + 9} 52 ${a} 42 Z`);
  else if (mag === 'curveback') s += F(`M${a} 42 H${a + 11} Q${a + 6} 54 ${a - 2} 66 H${a - 13} Q${a - 4} 54 ${a} 42 Z`);
  else if (mag === 'drum') s += R(a, 40, 8, 6, 1) + C(a + 5, 56, 14) + C(a + 5, 56, 5, 'x');
  else if (mag === 'pan') s += R(rx + 10, 20, 10, 8, 1) + C(rx + 15, 14, 13) + C(rx + 15, 14, 4, 'x');
  else if (mag === 'top') s += F(`M${rx + 8} 28 V18 Q${rx + 16} 10 ${rx + 24} 18 V28 Z`);
  else if (mag === 'small') s += R(a, 42, 9, 9, 1);
  // acessórios
  if (scope) { s += R(rx + 4, 18, 46, 6, 3) + R(rx + 10, 24, 3, 5) + R(rx + 40, 24, 3, 5) + R(rx + 46, 16, 8, 10, 2); }
  else if (handle) s += S(`M${rx + 4} 28 V22 H${rx + 28} V28`, 2.6);
  else s += R(rx + 6, 24, 4, 4) + R(mx - 8, 26, 3, 5);
  if (bolt) s += S(`M${ex - 10} 37 l9 8`, 2.4) + C(ex - 0.5, 45.5, 2.8);
  if (bipod) s += S(`M${mx - 26} 36 L${mx - 38} 58 M${mx - 26} 36 L${mx - 14} 58`, 2.4);
  const top = scope ? 14 : (handle || mag === 'top' || mag === 'pan' ? 4 : 20);
  const bot = mag === 'long' ? 70 : (mag === 'drum' ? 71 : (mag ? 67 : 62));
  return { s, box: [sx, top, mx + (brake ? 8 : 3), bot], w };
}

function bullpup() {
  let s = '';
  s += P('8,30 30,26 126,26 126,46 30,50 8,48');                 // corpo
  s += R(122, 31, 62, 5, 1.5) + R(176, 28.5, 8, 10, 1);          // cano e quebra-chamas
  s += R(30, 16, 64, 8, 3) + R(40, 24, 3, 3) + R(80, 24, 3, 3);   // mira embutida
  s += P('86,46 98,46 94,62 84,62');                             // empunhadura
  s += S('M100 46 V51 Q100 54 96 54 H80', 2.2);
  s += R(52, 46, 11, 20, 1);                                     // carregador (atrás do gatilho)
  s += R(118, 36, 8, 12, 2, 'd');
  s += P('126,38 152,38 152,44 126,44', 'd');                    // empunhadura frontal
  return { s, box: [8, 16, 186, 66], w: 180 };
}

function machinePistol({ stock = 'wire', barrel = 22, w = 124 } = {}) {
  let s = '';
  s += R(56, 26, 64, 16, 2);                                     // corpo
  s += R(120, 29, barrel, 7, 1.5) + R(120 + barrel - 2, 28, 8, 9, 1);
  s += P('96,42 110,42 106,62 92,62');                           // empunhadura
  s += R(94, 42, 14, 28, 1);                                     // carregador pela empunhadura
  s += S('M92 42 V47 Q92 50 88 50 H80 Q76 50 76 46 V42', 2.2);
  s += R(60, 22, 10, 4, 1) + R(112, 22, 4, 4);
  if (stock === 'wire') s += S('M56 30 H22 V46 L56 40', 2.4);
  if (stock === 'fold') s += S('M56 29 L22 31 L20 42 L56 38', 2.4);
  return { s, box: [20, 22, 120 + barrel + 6, 70], w };
}

function thompson() {
  let s = '';
  s += P('8,33 56,28 56,44 44,46 10,58 8,58');                   // coronha
  s += R(54, 26, 40, 17, 2);                                     // receptor
  s += R(94, 28.5, 46, 10, 2);                                   // camisa do cano
  s += S('M102 28 v10 M108 28 v10 M114 28 v10 M120 28 v10 M126 28 v10', 1.3, 'x');
  s += R(138, 27, 12, 12, 1);                                    // compensador
  s += R(94, 38, 38, 7, 2);                                      // guarda-mão
  s += P('108,45 120,45 118,62 106,62');                         // empunhadura frontal
  s += P('54,42 66,42 62,64 50,64');                             // empunhadura traseira
  s += S('M68 42 V48 Q68 52 72 52 H78 Q82 52 82 48 V43', 2.2);
  s += R(80, 42, 12, 4, 1) + C(86, 57, 12) + C(86, 57, 4, 'x');  // tambor de 50
  s += R(58, 23, 4, 4);
  return { s, box: [8, 23, 150, 73], w: 164 };
}

function gatling() {
  let s = '';
  s += R(58, 22, 118, 4, 1.5) + R(58, 30, 118, 4, 1.5) + R(58, 38, 118, 4, 1.5);   // feixe de canos
  s += R(54, 18, 8, 28, 2) + R(112, 18, 6, 28, 2);                                  // anéis
  s += P('72,18 100,18 96,4 76,4');                                                 // alimentador (funil)
  s += R(40, 22, 20, 22, 3);                                                        // caixa
  s += S('M40 33 H24 M24 33 l-6 -8 M24 33 l-6 8', 3);                               // manivela
  s += G(86, 62, 14, 3) + S('M86 48 V76 M72 62 H100 M76 52 L96 72 M96 52 L76 72', 1.4, 'x');  // roda
  s += S('M60 46 L86 62 M110 46 L86 62', 3);
  s += S('M86 62 L30 66', 3);
  return { s, box: [18, 4, 178, 76], w: 176 };
}

function minigun() {
  let s = '';
  s += R(60, 21, 112, 4, 1.5) + R(60, 28, 112, 4, 1.5) + R(60, 35, 112, 4, 1.5) + R(60, 42, 112, 4, 1.5);
  s += R(52, 18, 12, 32, 3) + R(120, 18, 7, 32, 2) + R(166, 18, 8, 32, 2);
  s += R(26, 22, 28, 24, 4);                                     // motor
  s += S('M32 46 Q24 62 44 66 H70', 5);                          // esteira de munição
  s += R(66, 60, 14, 12, 2);
  s += S('M40 22 V12 H56', 3);                                   // alça
  return { s, box: [26, 12, 174, 72], w: 176 };
}

function tripodMG({ jacket = 70, hose = false } = {}) {
  let s = '';
  s += R(30, 24, 40, 22, 3);                                     // caixa da culatra
  s += R(70, 24, jacket, 16, 6);                                 // camisa de água
  s += R(70 + jacket, 29, 14, 6, 1);                             // quebra-chamas
  s += G(22, 30, 9, 3) + S('M31 30 H34', 3);                     // empunhaduras traseiras
  s += R(36, 46, 26, 14, 2) + S('M62 53 Q80 56 84 70', 2, 'd');  // caixa de munição e fita
  s += S('M56 46 L36 74 M56 46 L88 74 M60 46 L62 74', 3);        // tripé
  if (hose) s += S(`M${70 + jacket * 0.5} 24 Q${70 + jacket * 0.5} 8 36 10 Q30 10 34 24`, 2.2, 'd');
  s += R(42, 20, 14, 4, 1);
  return { s, box: [13, 10, 70 + jacket + 14, 76], w: 182 };
}

// ---------- Armas brancas e comuns ----------
function knife({ blade = 100, thick = 16, handle = 46, w = 150, folding = false } = {}) {
  const gx = 10 + handle;
  let s = '';
  s += R(10, 33, handle, thick - 4, 5);                           // cabo
  if (!folding) s += R(gx - 2, 29, 5, thick + 4, 1);              // guarda
  s += F(`M${gx + 3} 33 L${gx + blade - 20} 33 Q${gx + blade} 36 ${gx + blade + 4} 41 Q${gx + blade * 0.5} ${33 + thick} ${gx + 3} ${33 + thick - 4} Z`);
  s += S(`M${gx + 8} 41 H${gx + blade - 26}`, 1.2, 'x');
  s += C(20, 39, 2, 'x');
  return { s, box: [10, 29, gx + blade + 4, 33 + thick + 2], w };
}

function sword({ kind = 'sabre' } = {}) {
  let s = '';
  if (kind === 'sabre') {
    s += R(8, 36, 36, 9, 4);
    s += S('M48 24 Q58 40 48 56', 4) + S('M48 28 Q22 18 8 40', 2.2);
    s += F('M50 34 Q124 6 194 30 Q122 26 50 45 Z');
  } else if (kind === 'rapier') {
    s += R(8, 37, 32, 7, 3) + C(8, 40.5, 5);
    s += S('M42 22 Q54 40 42 58', 3.4) + G(48, 40, 10, 2.2) + S('M44 34 Q32 32 20 38', 2);
    s += F('M56 37 L196 40 L56 44 Z');
  } else {
    s += R(8, 37, 28, 7, 3) + C(8, 40.5, 5);
    s += C(44, 40.5, 11) + C(44, 40.5, 5, 'x');
    s += F('M54 38 L196 40 L54 43 Z');
  }
  return { s, box: [6, 18, 194, 62], w: 184 };
}

function axe({ head = 30, len = 120, w = 140 } = {}) {
  let s = '';
  s += R(14, 37, len, 7, 3);                                      // cabo
  s += R(14, 36, 14, 9, 3, 'd');                                  // pegada
  const hx = 14 + len - 26, H = head * 0.9;
  s += F(`M${hx} 37 L${hx - 2} ${44 + H} Q${hx + 13} ${51 + H} ${hx + 28} ${44 + H} L${hx + 26} 37 Z`);   // lâmina com o fio curvo embaixo
  s += R(hx + 4, 30, 18, 9, 2);                                   // olho e talão do machado
  return { s, box: [14, 30, hx + 28, 48 + H], w };
}

function bow() {
  let s = '';
  s += S('M62 6 Q112 40 62 74', 5);                              // arco
  s += S('M62 6 L62 74', 1.2);                                    // corda
  s += S('M32 40 H156', 2.4);                                     // flecha
  s += P('156,40 142,34 142,46');
  s += P('32,40 24,33 38,36', 'd') + P('32,40 24,47 38,44', 'd');
  return { s, box: [24, 4, 158, 76], w: 150 };
}

function crossbow() {
  let s = '';
  s += P('12,32 36,34 36,38 118,38 118,46 36,46 34,52 14,56');   // coronha e caixa
  s += R(36, 33, 82, 5, 2);                                       // trilho
  s += S('M122 8 Q150 40 122 72', 5);                             // arco
  s += S('M122 8 L102 40 L122 72', 1.6);                          // corda
  s += R(62, 29, 62, 3.5, 1.5) + P('124,30.7 136,30.7 124,26 124,35.4');  // virote
  s += S('M70 46 V54 Q70 58 74 58 H78', 2.2);                     // gatilho
  s += S('M118 30 V54', 2.4);                                     // estribo
  return { s, box: [12, 8, 150, 72], w: 150 };
}

// ---------- Outros ----------
const OTHER = {
  knuckles: () => ({ s: R(32, 20, 122, 8, 3) + G(50, 42, 12, 6) + G(80, 42, 12, 6) + G(110, 42, 12, 6) + G(140, 42, 12, 6), box: [30, 18, 154, 56], w: 112 }),
  whip: () => ({ s: R(14, 34, 44, 11, 5) + S('M58 39 Q86 6 118 36 T178 30', 3.4) + S('M178 30 L194 24', 1.4) + S('M20 34 v11 M28 34 v11 M36 34 v11', 1.4, 'x'), box: [14, 14, 194, 52], w: 172 }),
  torch: () => ({ s: R(14, 40, 118, 8, 2) + F('M132 44 C128 30 144 28 140 12 C158 20 168 36 160 48 C154 58 136 58 132 44 Z') + F('M142 46 C140 38 150 36 150 30 C158 36 158 44 152 50 C148 52 142 50 142 46 Z', 'x'), box: [14, 12, 168, 58], w: 150 }),
  chainsaw: () => ({ s: R(12, 22, 62, 34, 7) + S('M26 22 V8 H62 V22', 5) + R(30, 36, 26, 14, 3, 'x') + P('74,30 182,32 182,48 74,48') + S('M76 31 H180 Q188 40 180 49 H76', 2, 'd', 'stroke-dasharray="3 3"'), box: [12, 8, 188, 58], w: 176 }),
  baton: () => ({ s: R(14, 35, 154, 10, 5) + R(14, 35, 44, 10, 5, 'd') + S('M24 45 q-8 12 4 16', 1.6), box: [12, 33, 170, 62], w: 156 }),
  telebaton: () => ({ s: R(14, 34, 56, 12, 5) + R(70, 36.5, 46, 7, 3) + R(116, 38, 50, 4, 2) + R(166, 36.5, 6, 7, 3), box: [12, 33, 174, 47], w: 150 }),
  bat: () => ({ s: P('10,38 10,43 96,44 134,50 186,50 192,41 186,32 134,32 96,37') + C(10, 40.5, 4) + S('M16 38 H70', 1.2, 'x'), box: [6, 30, 194, 52], w: 182 }),
  garrote: () => ({ s: R(16, 28, 13, 26, 4) + R(171, 28, 13, 26, 4) + S('M29 41 Q100 78 171 41', 2.2), box: [14, 26, 186, 70], w: 160 }),
  cable: () => ({ s: R(10, 32, 18, 16, 3) + S('M28 40 Q50 8 78 40 T134 40 T186 36', 4) + S('M104 12 l9 -8 l-4 11 l10 -9', 2.2, 'd'), box: [10, 2, 188, 52], w: 168 }),
  spray: () => ({ s: R(62, 24, 34, 48, 6) + R(70, 12, 18, 12, 2) + R(76, 6, 8, 6, 1) + R(66, 40, 26, 18, 2, 'x') + S('M66 14 q-16 -2 -28 -10 M66 17 q-20 2 -32 2 M66 21 q-16 8 -28 18', 2, 'd'), box: [30, 2, 98, 72], w: 70 }),
  nunchaku: () => ({ s: R(14, 31, 68, 10, 5) + R(118, 40, 68, 10, 5) + S('M82 36 Q100 36 100 45 Q100 45 118 45', 2.2) + S('M30 31 v10 M38 31 v10', 1.3, 'x'), box: [14, 29, 186, 52], w: 170 }),
  rock: () => ({ s: P('58,62 40,44 52,26 80,18 112,24 140,40 146,58 120,68 84,70') + S('M52 26 L84 40 L120 68 M84 40 L112 24 M84 40 L58 62', 1.3, 'x'), box: [38, 16, 148, 70], w: 92 }),
  shuriken: () => ({ s: P('100,6 114,34 142,40 114,46 100,74 86,46 58,40 86,34') + G(100, 40, 5.5, 2.6, 'x'), box: [56, 4, 144, 76], w: 72 }),
  spear: ({ len = 172 } = {}) => ({ s: R(10, 38, len, 4, 2) + P(`${len + 8},40 ${len - 4},30 ${len + 28},40 ${len - 4},50`) + R(len - 12, 36, 5, 8, 1) + R(10, 37, 8, 6, 2, 'd'), box: [8, 29, len + 30, 51], w: 184 }),
  javelin: () => ({ s: R(10, 38, 150, 4, 2) + P('158,40 148,32 188,40 148,48') + R(50, 36, 34, 8, 2, 'd') + P('10,40 4,35 16,37', 'd') + P('10,40 4,45 16,43', 'd'), box: [4, 31, 190, 49], w: 176 }),
  taser: () => ({ s: R(30, 28, 90, 24, 7) + R(120, 31, 30, 4, 1) + R(120, 45, 30, 4, 1) + S('M132 36 l6 5 l-6 3 l6 5', 2, 'd') + R(46, 34, 30, 12, 3, 'x') + C(100, 40, 4, 'x'), box: [30, 28, 150, 52], w: 130 }),
  boomerang: () => ({ s: F('M22 18 Q100 76 178 18 L172 8 Q100 52 28 8 Z') + S('M46 14 Q100 42 154 14', 1.4, 'x'), box: [22, 8, 178, 47], w: 150 }),
  molotov: () => ({ s: R(88, 20, 16, 26, 3) + F('M88 44 L104 44 Q122 50 122 62 V70 Q122 76 116 76 H76 Q70 76 70 70 V62 Q70 50 88 44 Z') + S('M96 20 V10', 3) + F('M96 10 C88 2 98 -2 96 -10 C110 -2 112 8 104 14 C100 16 96 14 96 10 Z', 'd') + R(76, 58, 40, 12, 2, 'x'), box: [68, -10, 124, 78], w: 60 }),
  flaregun: () => ({ s: R(60, 22, 96, 16, 4) + R(150, 19, 10, 22, 2) + P('62,38 88,38 80,72 52,72') + S('M90 40 Q90 52 78 52 H72', 2.4) + P('60,22 52,18 54,12 64,16') + R(96, 26, 40, 5, 2, 'x'), box: [50, 12, 160, 74], w: 112 }),
  dynamite: () => ({ s: R(38, 22, 104, 12, 3) + R(38, 35, 104, 12, 3) + R(38, 48, 104, 12, 3) + R(84, 18, 9, 46, 2, 'd') + S('M142 28 q14 -4 24 -20', 2.2) + C(168, 6, 4, 'x'), box: [36, 2, 172, 64], w: 130 }),
  detonator: () => ({ s: R(40, 42, 86, 28, 4) + R(78, 14, 8, 28, 2) + R(64, 8, 36, 7, 3) + S('M126 56 Q156 44 186 60', 2.4) + R(50, 50, 20, 12, 2, 'x') + C(104, 56, 4, 'x'), box: [40, 8, 188, 70], w: 140 }),
  pipebomb: () => ({ s: R(32, 30, 108, 22, 4) + R(24, 26, 12, 30, 2) + R(134, 26, 12, 30, 2) + S('M146 34 q22 -4 32 -22', 2.2) + C(180, 10, 4, 'x') + S('M60 30 v22 M110 30 v22', 1.3, 'x'), box: [24, 8, 184, 56], w: 160 }),
  c4: () => ({ s: R(40, 30, 108, 32, 3) + S('M40 40 H148 M40 52 H148', 1.3, 'x') + R(148, 42, 12, 8, 2) + S('M160 46 H186', 2) + R(56, 36, 24, 6, 1, 'x'), box: [38, 28, 188, 64], w: 140 }),
  grenade: () => ({ s: E(100, 48, 24, 28) + R(93, 12, 14, 12, 2) + P('104,14 142,20 138,28 104,24') + G(124, 14, 6, 2.4) + S('M78 36 H122 M76 48 H124 M78 60 H122 M100 22 V74 M88 24 V72 M112 24 V72', 1.3, 'x'), box: [74, 8, 144, 78], w: 76 }),
  mortar: () => ({ s: `<g transform="rotate(-52 70 62)">` + R(50, 40, 90, 14, 3) + R(136, 37, 10, 20, 2) + R(40, 36, 14, 22, 2) + `</g>` + R(22, 68, 56, 6, 2) + S('M50 66 L74 38 M60 68 L96 52', 2.6), box: [20, 4, 130, 76], w: 100 }),
  cannon: () => ({ s: R(78, 28, 100, 11, 3) + R(172, 25, 10, 17, 2) + R(60, 24, 24, 20, 4) + R(96, 18, 5, 36, 2) + G(80, 58, 16, 3.4) + S('M80 42 V74 M64 58 H96 M68 46 L92 70 M92 46 L68 70', 1.4, 'x') + S('M66 44 L14 70 L20 74 L72 52', 3), box: [14, 18, 182, 76], w: 182 }),
  tankgun: () => ({ s: P('10,50 18,26 52,14 100,16 112,34 106,50') + R(110, 31, 78, 9, 2) + R(152, 28, 8, 15, 2) + R(184, 28, 6, 15, 2) + R(8, 52, 104, 12, 5) + S('M26 58 H98', 2, 'x') + R(70, 8, 18, 8, 2), box: [8, 8, 190, 64], w: 182 }),
  navalgun: () => ({ s: F('M12 56 V40 Q14 18 56 16 Q96 16 104 40 V56 Z') + R(100, 33, 86, 11, 2) + R(180, 30, 8, 17, 2) + R(8, 56, 100, 10, 3) + S('M30 38 Q56 30 82 38', 1.6, 'x') + R(60, 22, 22, 10, 2, 'x'), box: [8, 16, 188, 66], w: 182 }),
  mine: () => ({ s: E(100, 56, 48, 14) + F('M60 50 Q64 28 100 26 Q136 28 140 50 Z') + R(94, 12, 12, 16, 2) + S('M80 26 L72 12 M120 26 L128 12', 2.4) + S('M70 52 H130', 1.3, 'x'), box: [52, 10, 148, 70], w: 100 }),
  claymore: () => ({ s: F('M42 24 Q100 6 158 24 L152 56 Q100 44 48 56 Z') + S('M70 56 l-12 16 M130 56 l12 16', 3) + S('M158 38 Q184 38 192 62', 2.2) + S('M62 34 Q100 24 138 34', 1.4, 'x'), box: [42, 8, 194, 74], w: 150 }),
  flamethrower: () => ({ s: R(16, 18, 24, 56, 11) + R(44, 18, 24, 56, 11) + S('M56 20 Q96 -2 112 36', 3, 'd') + R(110, 34, 52, 7, 3) + R(158, 31, 8, 13, 2) + F('M166 38 C172 26 184 30 190 20 C198 30 196 44 186 48 C178 52 170 48 166 38 Z', 'd') + S('M30 30 H54', 1.3, 'x'), box: [16, 2, 198, 74], w: 182 }),
  law: () => ({ s: R(18, 28, 156, 18, 5) + P('18,24 6,18 6,56 18,50') + R(168, 26, 12, 22, 3) + P('96,46 112,46 108,62 94,62') + R(60, 22, 26, 6, 2, 'x') + R(18, 36, 24, 4, 1, 'x'), box: [6, 18, 180, 62], w: 182 }),
};

// ---------- Tabela: arma -> desenho ----------
const BUILD = {
  ...Object.fromEntries(Object.entries(OTHER).map(([k, fn]) => [k, fn])),
  pistol, derringer, luger, flintlock, revolver, gun, bullpup, machinePistol, thompson, gatling, minigun, tripodMG,
  knife, sword, axe, bow, crossbow,
};

const OF = {
  arma_001: ['bow'], arma_002: ['knuckles'], arma_003: ['whip'], arma_004: ['torch'], arma_005: ['chainsaw'],
  arma_006: ['baton'], arma_007: ['bat'], arma_008: ['telebaton'], arma_009: ['crossbow'], arma_010: ['garrote'],
  arma_011: ['axe', { head: 20, len: 104, w: 118 }], arma_012: ['knife', { blade: 112, thick: 17, w: 168 }],
  arma_013: ['knife', { blade: 84, thick: 15, w: 140 }], arma_014: ['knife', { blade: 54, thick: 12, handle: 38, w: 100 }],
  arma_015: ['cable'], arma_016: ['spray'], arma_017: ['nunchaku'], arma_018: ['rock'], arma_019: ['shuriken'],
  arma_020: ['spear'], arma_021: ['javelin'], arma_022: ['sword', { kind: 'sabre' }], arma_023: ['sword', { kind: 'rapier' }],
  arma_024: ['sword', { kind: 'foil' }], arma_025: ['taser'],
  arma_026: ['pistol', { slide: 70, h: 16, flat: true, w: 94 }],
  arma_027: ['boomerang'], arma_028: ['axe', { head: 30, len: 128, w: 150 }],
  arma_029: ['flintlock'],
  arma_030: ['pistol', { slide: 78, h: 13, w: 96 }], arma_031: ['derringer'], arma_032: ['revolver', { barrel: 34, w: 106 }],
  arma_033: ['pistol', { slide: 86, h: 13, w: 104 }], arma_034: ['revolver', { barrel: 62, rib: true, w: 128 }],
  arma_035: ['revolver', { barrel: 40, w: 112 }], arma_036: ['pistol', { slide: 96, hammer: true, w: 110 }],
  arma_037: ['pistol', { slide: 104, cut: true, w: 114 }], arma_038: ['pistol', { slide: 100, h: 16, flat: true, w: 112 }],
  arma_039: ['luger'], arma_040: ['revolver', { barrel: 44, w: 116 }], arma_041: ['revolver', { barrel: 66, rib: true, w: 132 }],
  arma_042: ['revolver', { barrel: 42, w: 114 }], arma_043: ['pistol', { slide: 100, hammer: true, w: 114 }],
  arma_044: ['pistol', { slide: 114, h: 18, rail: true, w: 132 }],
  arma_045: ['gun', { stock: 'wood', sl: 60, rl: 22, barrel: 100, fore: 'wood', fl: 90, bands: true, hammer: true }],
  arma_046: ['gun', { sl: 52, rl: 30, barrel: 70, fl: 36, bolt: true, mag: 'small', w: 168 }],
  arma_047: ['gun', { sl: 50, rl: 30, barrel: 66, fl: 0, tube: true, lever: true, hammer: true, w: 172 }],
  arma_048: ['gun', { sl: 58, rl: 28, barrel: 98, fl: 70, lever: true, hammer: true }],
  arma_049: ['gun', { sl: 52, rl: 28, barrel: 62, fl: 30, bulb: true, w: 160 }],
  arma_050: ['gun', { sl: 58, rl: 34, barrel: 70, fore: 'wood', fl: 84, gas: true, mag: 'small' }],
  arma_051: ['gun', { sl: 56, rl: 30, barrel: 62, fore: 'wood', fl: 76, gas: true, mag: 'box', w: 176 }],
  arma_052: ['gun', { sl: 56, rl: 34, barrel: 88, fl: 74, bolt: true, mag: 'box' }],
  arma_053: ['gun', { sl: 56, rl: 34, barrel: 86, fl: 60, bolt: true, scope: true }],
  arma_054: ['gun', { sl: 56, rl: 34, barrel: 78, fl: 60, scope: true, mag: 'small' }],
  arma_055: ['gun', { sl: 50, rl: 30, barrel: 66, fl: 0, tube: true, lever: true, scope: true, w: 172 }],
  arma_056: ['gun', { sl: 54, rl: 26, barrel: 80, fl: 34, double: true, hammer: true }],
  arma_057: ['gun', { sl: 56, rl: 22, barrel: 92, fl: 28, double: true, w: 182 }],
  arma_058: ['gun', { sl: 56, rl: 22, barrel: 96, fl: 28, double: true, w: 184 }],
  arma_059: ['gun', { sl: 56, rl: 22, barrel: 100, fl: 30, double: true, w: 186 }],
  arma_060: ['gun', { sl: 52, rl: 32, barrel: 86, fl: 0, tube: true, pump: true }],
  arma_061: ['gun', { sl: 52, rl: 34, barrel: 82, fl: 46, tube: true }],
  arma_062: ['gun', { sl: 36, rl: 22, barrel: 36, fl: 0, double: true, w: 116 }],
  arma_063: ['gun', { sl: 56, rl: 22, barrel: 108, fl: 30, double: true, w: 190 }],
  arma_064: ['gun', { stock: 'skeleton', sl: 44, rl: 30, barrel: 70, fl: 0, tube: true, pgrip: true, pump: true, w: 176 }],
  arma_065: ['gun', { stock: 'skeleton', sl: 44, rl: 32, barrel: 66, fl: 40, tube: true, pgrip: true, handle: true, w: 176 }],
  arma_066: ['gun', { sl: 44, rl: 40, barrel: 60, fl: 34, gas: true, mag: 'curve', pgrip: true, brake: true }],
  arma_067: ['gun', { sl: 44, rl: 40, barrel: 62, fl: 34, gas: true, mag: 'curve', pgrip: true, brake: true }],
  arma_068: ['gun', { stock: 'skeleton', sl: 50, rl: 40, barrel: 90, fore: 'rail', fl: 50, scope: true, mag: 'box', bipod: true, brake: true, pgrip: true }],
  arma_069: ['gun', { sl: 46, rl: 38, barrel: 64, fore: 'rail', fl: 40, handle: true, mag: 'long', pgrip: true, brake: true }],
  arma_070: ['gun', { stock: 'skeleton', sl: 44, rl: 38, barrel: 56, fl: 30, gas: true, mag: 'curve', pgrip: true, brake: true, bipod: true }],
  arma_071: ['gun', { stock: 'tac', sl: 44, rl: 36, barrel: 66, fore: 'rail', fl: 58, handle: true, mag: 'box', pgrip: true, brake: true }],
  arma_072: ['gun', { stock: 'tac', sl: 40, rl: 36, barrel: 46, fore: 'rail', fl: 50, handle: true, mag: 'box', pgrip: true, brake: true, w: 168 }],
  arma_073: ['bullpup'],
  arma_074: ['gun', { stock: 'skeleton', sl: 46, rl: 36, barrel: 60, fore: 'rail', fl: 44, handle: true, mag: 'box', pgrip: true, brake: true }],
  arma_075: ['gun', { sl: 40, rl: 26, barrel: 62, fore: 'wood', fl: 44, mag: 'drum', gas: true, w: 160 }],
  arma_076: ['gun', { stock: 'skeleton', sl: 34, rl: 34, barrel: 34, fore: 'rail', fl: 44, mag: 'curve', pgrip: true, w: 158 }],
  arma_077: ['machinePistol', { stock: 'wire', barrel: 20, w: 118 }],
  arma_078: ['machinePistol', { stock: 'fold', barrel: 26, w: 124 }],
  arma_079: ['thompson'],
  arma_080: ['machinePistol', { stock: 'fold', barrel: 30, w: 140 }],
  arma_081: ['gatling'],
  arma_082: ['gun', { sl: 46, rl: 34, barrel: 76, fore: 'wood', fl: 44, mag: 'long', pgrip: false, bipod: true, brake: true, gas: true }],
  arma_083: ['tripodMG', { jacket: 70 }],
  arma_084: ['gun', { sl: 40, rl: 38, barrel: 70, fore: 'wood', fl: 40, mag: 'top', handle: false, bipod: true, brake: true, gas: true }],
  arma_085: ['gun', { sl: 40, rl: 34, barrel: 72, fore: 'wood', fl: 36, mag: 'pan', bipod: true, brake: true, gas: true }],
  arma_086: ['minigun'],
  arma_087: ['gun', { stock: 'tac', sl: 44, rl: 40, barrel: 62, fore: 'rail', fl: 36, handle: true, mag: 'box', pgrip: true, bipod: true, brake: true }],
  arma_088: ['tripodMG', { jacket: 62, hose: true }],
  arma_089: ['molotov'], arma_090: ['flaregun'],
  arma_091: ['gun', { sl: 40, rl: 22, barrel: 64, bt: 13, fl: 20, w: 170 }],
  arma_092: ['dynamite'], arma_093: ['detonator'], arma_094: ['pipebomb'], arma_095: ['c4'], arma_096: ['grenade'],
  arma_097: ['mortar'], arma_098: ['cannon'], arma_099: ['tankgun'], arma_100: ['navalgun'],
  arma_101: ['mine'], arma_102: ['claymore'], arma_103: ['flamethrower'], arma_104: ['law'],
};
// Os desenhos "gun" e os de OTHER aceitam opções; BUILD já tem todos os nomes usados em OF

const plain = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const ID_BY_NAME = new Map(WEAPONS.map((w) => [plain(w.name), w.id]));

// Punho fechado: ilustra o "Desarmado" (a linha fixa da tabela de armas da ficha)
export function unarmedArtSvg(cls = '') {
  const s = R(68, 28, 64, 36, 11) + C(80, 28, 8.5) + C(96, 25, 9) + C(112, 25, 9) + C(126, 29, 7.5)
    + R(52, 44, 38, 15, 7) + S('M88 30 V46 M104 28 V46 M120 31 V46', 1.5, 'x') + S('M60 60 L120 60', 1.5, 'x');
  return `<svg class="weapon-art${cls ? ' ' + cls : ''}" viewBox="0 0 200 80" aria-hidden="true" focusable="false">${fit({ s, box: [52, 16, 134, 64], w: 92 })}</svg>`;
}

// Descobre o desenho de uma arma da ficha (linha do assistente ou da ficha digital): pelo catId ou pelo nome do livro
export function weaponArtId(row) {
  if (!row) return null;
  if (row.catId && OF[row.catId]) return row.catId;
  const id = ID_BY_NAME.get(plain(row.name));
  return id && OF[id] ? id : null;
}

// SVG pronto (decorativo: o nome da arma já aparece ao lado, por isso aria-hidden)
export function weaponArtSvg(id, cls = '') {
  const def = OF[id];
  if (!def) return '';
  const art = BUILD[def[0]](def[1] || {});
  return `<svg class="weapon-art${cls ? ' ' + cls : ''}" viewBox="0 0 200 80" aria-hidden="true" focusable="false">${fit(art)}</svg>`;
}

export const WEAPON_ART_IDS = Object.keys(OF);
