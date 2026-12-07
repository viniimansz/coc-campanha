// Dados 3D do rolador de dados.
//
// Os dados são poliedros desenhados em código num <canvas> (sem imagens e sem bibliotecas): d4, d6, d8, d10, d12 e d20.
// O d100 vira o par de d10 das dezenas e das unidades, como na mesa. Corpo escuro e números verdes.
// O resultado já foi sorteado antes (lib/dice.js); aqui só se "joga" o dado: ele gira e quica e para com a face
// sorteada virada para quem olha. A animação usa Math.random porque é só efeito visual; o número que vale é o do sorteio.
//
// Como desenha: cada face visível é um polígono projetado com perspectiva leve (poliedros convexos: basta esconder
// as faces de costas, sem ordenar), pintado com luz simples, e o número é escrito no plano da face com uma
// transformação afim (ctx.transform), por isso acompanha a rotação.

const TAU = Math.PI * 2;
const PHI = (1 + Math.sqrt(5)) / 2;
const CAMERA = 5;            // distância da câmera, em raios do dado
const MAX_DICE = 10;         // quantos dados cabem desenhados de uma vez
const FONT = '700 24px Inter, system-ui, sans-serif';

// ---------- álgebra mínima: vetores e matrizes 3x3 (guardadas por linhas) ----------

function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale3(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function norm3(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function mid3(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
function mean3(list) { const s = list.reduce((acc, p) => add3(acc, p), [0, 0, 0]); return scale3(s, 1 / list.length); }
function mulV(m, v) { return [dot3(m[0], v), dot3(m[1], v), dot3(m[2], v)]; }
function mulM(a, b) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  return out;
}
// Rotação de "ang" radianos em volta de um eixo unitário (fórmula de Rodrigues)
function axisAngle(axis, ang) {
  const [x, y, z] = axis, c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
function randomAxis() {
  for (;;) {
    const v = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5];
    if (Math.hypot(v[0], v[1], v[2]) > 0.2) return norm3(v);
  }
}
const randomSign = () => (Math.random() < 0.5 ? -1 : 1);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Luz vinda de cima, da esquerda e da frente; "meio caminho" para o brilho
const LIGHT = norm3([-0.45, 0.6, 0.66]);
const HALF = norm3(add3(LIGHT, [0, 0, 1]));
// O dado para meio inclinado e meio de lado: dá para ver um pouco das faces vizinhas (o d4 precisa de mais, senão vira um triângulo chato)
// Inclinação e guinada de cada dado parado. No d12 e no d20 as faces vizinhas formam ângulos pequenos entre si,
// então a face sorteada precisa ficar quase de frente para ser sempre a mais de frente (a que a pessoa lê).
const TILT = { d4: 0.62, d12: 0.2, d20: 0.12 };
const TILT_DEFAULT = 0.4;
const YAW = { d12: [0.06, 0.14], d20: [0.06, 0.14] };   // [mínimo, máximo] em radianos
const YAW_DEFAULT = [0.18, 0.40];

// ---------- geometria dos poliedros ----------

const sg = [-1, 1];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const LABELS = {
  d4: range(1, 4), d6: range(1, 6), d8: range(1, 8), d10: range(1, 10), d12: range(1, 12), d20: range(1, 20),
  d10u: range(0, 9),                                                 // d10 das unidades do d100
  d10t: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'], // d10 das dezenas do d100
};
// Tamanho do desenho de cada dado e quanto do espaço da face o número ocupa
const KIND = {
  d4: { shape: 'd4', size: 1.0, text: 1.15 },
  d6: { shape: 'd6', size: 0.92, text: 1.0 },
  d8: { shape: 'd8', size: 1.0, text: 1.2 },
  d10: { shape: 'd10', size: 0.98, text: 1.0 },
  d10u: { shape: 'd10', size: 0.98, text: 1.0 },
  d10t: { shape: 'd10', size: 0.98, text: 1.0 },
  d12: { shape: 'd12', size: 0.92, text: 1.15 },
  d20: { shape: 'd20', size: 1.0, text: 1.2 },
};

function icosahedron() {
  const verts = [];
  for (const a of sg) for (const b of sg) verts.push([0, a, b * PHI], [a, b * PHI, 0], [b * PHI, 0, a]);
  let edge = Infinity;
  for (let i = 0; i < verts.length; i++) for (let j = i + 1; j < verts.length; j++) edge = Math.min(edge, Math.hypot(...sub3(verts[i], verts[j])));
  const near = (i, j) => Math.abs(Math.hypot(...sub3(verts[i], verts[j])) - edge) < 1e-6;
  const faces = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    if (near(i, j) && near(j, k) && near(i, k)) faces.push([i, j, k]);
  }
  return { verts, faces };
}

// Vértices e faces (listas de índices) de cada forma; "ordered" quer dizer que a lista já está em volta da face
function shapeOf(shape) {
  if (shape === 'd4') {
    const verts = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    return { verts, faces: verts.map((_, i) => ({ idx: [0, 1, 2, 3].filter((j) => j !== i) })), upMode: 'vertex' };
  }
  if (shape === 'd6') {
    const verts = [];
    for (const x of sg) for (const y of sg) for (const z of sg) verts.push([x, y, z]);
    const faces = [];
    for (let axis = 0; axis < 3; axis++) for (const s of sg) faces.push({ idx: verts.map((v, i) => (v[axis] === s ? i : -1)).filter((i) => i >= 0) });
    return { verts, faces, upMode: 'edge' };
  }
  if (shape === 'd8') {
    const verts = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const faces = [];
    for (const x of sg) for (const y of sg) for (const z of sg) faces.push({ idx: [x > 0 ? 0 : 1, y > 0 ? 2 : 3, z > 0 ? 4 : 5] });
    return { verts, faces, upMode: 'vertex' };
  }
  if (shape === 'd20') {
    const { verts, faces } = icosahedron();
    return { verts, faces: faces.map((idx) => ({ idx })), upMode: 'vertex' };
  }
  if (shape === 'd12') {
    // o dodecaedro é o "dual" do icosaedro: seus vértices são os centros das 20 faces do icosaedro
    const ico = icosahedron();
    const verts = ico.faces.map((f) => norm3(mean3(f.map((i) => ico.verts[i]))));
    const faces = ico.verts.map((_, v) => ({ idx: ico.faces.map((f, fi) => (f.includes(v) ? fi : -1)).filter((i) => i >= 0) }));
    return { verts, faces, upMode: 'vertex' };
  }
  // d10: trapezoedro pentagonal. Dois polos e um anel em zigue-zague de 10 vértices; 10 faces em forma de pipa.
  const c36 = Math.cos(Math.PI / 5), a = 0.12, h = a * (1 + c36) / (1 - c36);   // h faz as pipas ficarem planas
  const verts = [[0, 0, h], [0, 0, -h]];
  for (let k = 0; k < 10; k++) verts.push([Math.cos(k * Math.PI / 5), Math.sin(k * Math.PI / 5), k % 2 === 0 ? a : -a]);
  const ring = (k) => 2 + (((k % 10) + 10) % 10);
  const faces = [];
  for (let i = 0; i < 5; i++) {
    faces.push({ idx: [0, ring(2 * i), ring(2 * i + 1), ring(2 * i + 2)], ordered: true });   // pipa de cima: polo, U, L, U
    faces.push({ idx: [1, ring(2 * i + 1), ring(2 * i + 2), ring(2 * i + 3)], ordered: true }); // pipa de baixo: polo, L, U, L
  }
  return { verts, faces, upMode: 'vertex' };
}

function buildModel(name) {
  const info = KIND[name];
  const raw = shapeOf(info.shape);
  const radius = Math.max(...raw.verts.map((v) => Math.hypot(...v)));
  const verts = raw.verts.map((v) => scale3(v, 1 / radius));

  const faces = raw.faces.map((def) => {
    const center = mean3(def.idx.map((i) => verts[i]));
    let idx = def.idx;
    if (!def.ordered) {
      // põe os vértices em ordem em volta da face
      const n0 = norm3(center);
      const e1 = norm3(sub3(sub3(verts[idx[0]], center), scale3(n0, dot3(sub3(verts[idx[0]], center), n0))));
      const e2 = cross3(n0, e1);
      const ang = (i) => { const d = sub3(verts[i], center); return Math.atan2(dot3(d, e2), dot3(d, e1)); };
      idx = idx.slice().sort((p, q) => ang(p) - ang(q));
    }
    const pts = idx.map((i) => verts[i]);
    let normal = norm3(cross3(sub3(pts[1], pts[0]), sub3(pts[2], pts[0])));
    if (dot3(normal, center) < 0) normal = scale3(normal, -1);

    // onde o número fica: no meio da face; na pipa do d10, mais perto da parte larga (do lado do polo)
    const anchor = idx.length === 4 && raw.faces.length === 10 ? mean3([center, mid3(pts[1], pts[3])]) : center;
    const upTarget = raw.upMode === 'edge' ? mid3(pts[0], pts[1]) : pts[0];
    let up = sub3(upTarget, anchor);
    up = norm3(sub3(up, scale3(normal, dot3(up, normal))));
    const right = cross3(up, normal);
    let inradius = Infinity;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[(k + 1) % pts.length], e = sub3(q, p);
      inradius = Math.min(inradius, Math.hypot(...cross3(sub3(anchor, p), e)) / Math.hypot(...e));
    }
    return { idx, center, normal, anchor, up, right, inradius, label: '' };
  });

  // Números nas faces: faces opostas somam (faces + 1) quando o poliedro tem face oposta (como os dados de verdade)
  const labels = LABELS[name], N = faces.length;
  const used = new Array(N).fill(false);
  let lo = 0, hi = N - 1;
  for (let i = 0; i < N; i++) {
    if (used[i]) continue;
    let best = -1, bestDot = 1;
    for (let j = 0; j < N; j++) if (j !== i && !used[j]) { const d = dot3(faces[i].normal, faces[j].normal); if (d < bestDot) { bestDot = d; best = j; } }
    used[i] = true;
    faces[i].label = labels[lo++];
    if (best >= 0 && bestDot < -0.97) { used[best] = true; faces[best].label = labels[hi--]; }
  }
  faces.forEach((f) => { f.textSize = f.inradius * info.text * (f.label.length > 1 ? 0.82 : 1); });
  return { name, size: info.size, verts, faces };
}

const modelCache = new Map();
function getModel(name) {
  if (!modelCache.has(name)) modelCache.set(name, buildModel(name));
  return modelCache.get(name);
}

function yawFor(name) {
  const [lo, hi] = YAW[name] || YAW_DEFAULT;
  return lo + Math.random() * (hi - lo);
}

// Pose de repouso: a face sorteada de frente (com o número em pé), um pouco inclinada e virada de lado
function restMatrix(face, name, yaw) {
  const n = face.normal;
  const up = norm3(sub3(face.up, scale3(n, dot3(face.up, n))));
  const tilt = axisAngle([1, 0, 0], -(TILT[name] || TILT_DEFAULT));
  return mulM(tilt, mulM(axisAngle([0, 1, 0], yaw), [cross3(up, n), up, n]));
}

// ---------- desenho ----------

function drawDie(ctx, model, M, cx, cy, R) {
  const proj = (p) => { const s = CAMERA / (CAMERA - p[2]); return [cx + p[0] * R * s, cy - p[1] * R * s]; };
  const sv = model.verts.map((v) => proj(mulV(M, v)));
  ctx.lineJoin = 'round';

  for (const f of model.faces) {
    const n = mulV(M, f.normal), c = mulV(M, f.center);
    const facing = dot3(n, norm3([-c[0], -c[1], CAMERA - c[2]]));
    if (facing <= 0.02) continue;          // face de costas

    ctx.beginPath();
    f.idx.forEach((vi, k) => { const p = sv[vi]; if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath();

    // cor: preto esverdeado, mais claro onde a luz bate
    const lam = Math.max(0, dot3(n, LIGHT));
    const k = Math.pow(lam, 0.9);
    ctx.fillStyle = `rgb(${Math.round(5 + 17 * k)},${Math.round(11 + 32 * k)},${Math.round(10 + 28 * k)})`;
    ctx.fill();
    const spec = Math.pow(Math.max(0, dot3(n, HALF)), 26) * 0.42;
    if (spec > 0.02) { ctx.fillStyle = `rgba(200,255,238,${spec.toFixed(3)})`; ctx.fill(); }
    ctx.strokeStyle = 'rgba(111,196,178,0.55)';
    ctx.lineWidth = Math.max(1, R * 0.03);
    ctx.stroke();

    // aro fino dentro da face, como a borda gravada dos dados de resina
    const pc = proj(c);
    ctx.beginPath();
    f.idx.forEach((vi, j) => {
      const p = sv[vi], x = pc[0] + (p[0] - pc[0]) * 0.8, y = pc[1] + (p[1] - pc[1]) * 0.8;
      if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = `rgba(110,231,183,${(0.1 + 0.12 * facing).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.75, R * 0.016);
    ctx.stroke();

    // número no plano da face
    const alpha = clamp01((facing - 0.12) * 2.2);
    if (alpha > 0.03) {
      const kx = f.textSize / 24;
      const a0 = mulV(M, f.anchor);
      const P0 = proj(a0), Px = proj(mulV(M, add3(f.anchor, scale3(f.right, kx)))), Py = proj(mulV(M, sub3(f.anchor, scale3(f.up, kx))));
      ctx.save();
      ctx.transform(Px[0] - P0[0], Px[1] - P0[1], Py[0] - P0[0], Py[1] - P0[1], P0[0], P0[1]);
      ctx.globalAlpha = alpha;
      ctx.font = FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#6EE7B7';
      if (facing > 0.55) { ctx.shadowColor = 'rgba(52,211,153,0.55)'; ctx.shadowBlur = 7; }
      ctx.fillText(f.label, 0, 0);
      if (f.label === '6' || f.label === '9' || f.label === '60' || f.label === '90') {   // sublinhado: distingue 6 de 9
        const w = ctx.measureText(f.label).width;
        ctx.shadowBlur = 0;
        ctx.fillRect(-w / 2, 13.5, w, 2.6);
      }
      ctx.restore();
    }
  }
}

// Onde cada dado fica no palco: uma fileira até 4 dados, duas fileiras acima disso
function cellsFor(n, W, H) {
  const rows = n <= 4 ? 1 : 2, cols = Math.ceil(n / rows);
  const cw = W / cols, ch = H / rows;
  const R = Math.min(60, Math.min(cw, ch) * 0.46);
  const out = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
    out.push({ cx: (cols - inRow) * cw / 2 + (i - r * cols + 0.5) * cw, cy: (r + 0.5) * ch, R });
  }
  return out;
}

// Pose do dado em t (0 = acabou de ser jogado, 1 = parado): giros que vão acabando, uma quicada que vai diminuindo
function poseAt(it, t) {
  const e = 1 - t;
  const S = mulM(axisAngle(it.a1, it.p1 * Math.pow(e, 2)), axisAngle(it.a2, it.p2 * Math.pow(e, 2.6)));
  return { M: mulM(it.rest, S), X: it.dx * e * e, air: Math.pow(e, 1.6) * Math.abs(Math.cos(3 * Math.PI * t)) };
}

// ---------- palco ----------

const NOOP = { roll: () => Promise.resolve(true), show() {}, refresh() {}, finishNow() {}, stop() {} };

// Cria o palco num <canvas>. roll(specs) joga os dados e devolve uma promessa (true = acabou, false = foi interrompido);
// show(specs) só desenha os dados parados. Cada spec é { model: 'd20', value: '17' }.
export function createDiceStage(canvas) {
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return NOOP;
  let W = 0, H = 0, dpr = 1, items = [], extra = 0, anim = null, raf = 0;

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;               // painel fechado
    dpr = Math.min(3, window.devicePixelRatio || 1);
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    W = w; H = h;
    return true;
  }

  function setItems(specs) {
    items = specs.slice(0, MAX_DICE).map((spec, i) => {
      const model = getModel(spec.model);
      let face = model.faces.find((f) => f.label === spec.value);
      if (!face) { console.warn('dice3d: face não encontrada', spec); face = model.faces[0]; }
      return {
        model, rest: restMatrix(face, spec.model, randomSign() * yawFor(spec.model)),
        a1: randomAxis(), a2: randomAxis(),
        p1: randomSign() * (2.2 + Math.random() * 1.6) * TAU, p2: randomSign() * (1 + Math.random() * 1.2) * TAU,
        dx: (Math.random() - 0.5) * 1.1 * Math.max(60, W / Math.max(1, Math.min(4, specs.length))),
        delay: i * 85, dur: 1150 + Math.random() * 350,
      };
    });
  }

  function draw(now) {
    if (!W || !H) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cells = cellsFor(items.length, W, H);
    // Primeiro as poses de todos os dados, depois as sombras de todos e só então os dados: assim a sombra de um não suja o vizinho
    const live = [];
    items.forEach((it, i) => {
      const cell = cells[i];
      let t = 1;
      if (anim) {
        const el = now - anim.start - it.delay;
        if (el < 0 && it.delay > 0) return;                 // este dado ainda não foi jogado
        t = Math.min(1, Math.max(0, el) / it.dur);          // (o primeiro quadro pode vir um tico antes do início)
      }
      const { M, X, air } = poseAt(it, t);
      // a altura do arremesso é limitada para o dado não sair demais do palco
      const lift = Math.max(0, Math.min(H * 0.34, cell.cy - cell.R * it.model.size * 0.75));
      live.push({ it, cell, M, x: cell.cx + X, air, y: cell.cy - air * lift, R: cell.R * it.model.size * (1 + 0.1 * air) });
    });
    live.forEach(({ cell, x, air }) => {
      // sombra: some e fica mais fraca quando o dado está no ar
      ctx.save();
      ctx.translate(x, cell.cy + cell.R * 0.9);
      ctx.scale(1, 0.26);
      const rs = cell.R * (0.95 - 0.3 * air);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rs);
      g.addColorStop(0, `rgba(0,0,0,${(0.5 * (1 - 0.55 * air)).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, rs, 0, TAU); ctx.fill();
      ctx.restore();
    });
    live.forEach(({ it, M, x, y, R }) => drawDie(ctx, it.model, M, x, y, R));
    if (extra > 0) {
      ctx.font = '600 14px Inter, system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(200,222,215,0.9)';
      ctx.fillText(`+${extra} ${extra === 1 ? 'dado' : 'dados'}`, W - 6, H - 6);
    }
  }

  // Encerra a jogada em andamento e devolve a função que resolve a promessa dela (ou null se não há jogada)
  function endAnim() {
    if (!anim) return null;
    const done = anim.resolve;
    clearTimeout(anim.timer);
    anim = null;
    return done;
  }

  function tick(now) {
    raf = 0;
    if (!anim) return;
    draw(now);
    if (now >= anim.end) { const done = endAnim(); draw(now); done(true); return; }
    raf = requestAnimationFrame(tick);
  }

  function cancel(result) {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const done = endAnim();
    if (done) done(result);
  }

  function roll(specs, opts = {}) {
    cancel(false);                       // uma nova jogada interrompe a anterior
    extra = opts.extra || 0;
    if (!fit()) { items = []; return Promise.resolve(true); }   // painel fechado: não há o que animar
    setItems(specs);
    draw(0);
    return new Promise((resolve) => {
      const start = performance.now();
      const length = Math.max(...items.map((it) => it.delay + it.dur));
      // Se o navegador pausar a animação (aba em segundo plano), o resultado aparece mesmo assim, pelo relógio
      anim = { start, end: start + length, resolve, timer: setTimeout(finishNow, length + 600) };
      raf = requestAnimationFrame(tick);
    });
  }

  function show(specs, opts = {}) {
    cancel(false);
    extra = opts.extra || 0;
    if (!fit()) { items = []; return; }
    setItems(specs);
    draw(0);
  }

  // Termina agora (por exemplo, quando o painel fecha no meio da jogada): os dados ficam parados na face sorteada
  function finishNow() {
    if (!anim) return;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    const done = endAnim();
    draw(0);
    done(true);
  }

  // Redesenha (primeira abertura, mudança de tamanho). Sem nada jogado ainda, mostra um d20 parado no "20".
  function refresh() {
    if (!fit()) return;
    if (!items.length) setItems([{ model: 'd20', value: '20' }]);
    if (!anim) draw(0);
  }

  if (typeof ResizeObserver === 'function') new ResizeObserver(() => refresh()).observe(canvas);
  else window.addEventListener('resize', refresh);

  return { roll, show, refresh, finishNow, stop: () => cancel(false) };
}

// Quais dados desenhar para um resultado: o d100 vira dois d10 (dezenas e unidades; 100 = "00" e "0")
export function specsForRoll(sides, value) {
  if (sides === 100) {
    const tens = value >= 100 ? 0 : Math.floor(value / 10) * 10;
    return [{ model: 'd10t', value: tens === 0 ? '00' : String(tens) }, { model: 'd10u', value: String(value % 10) }];
  }
  return [{ model: 'd' + sides, value: String(value) }];
}

export const MAX_DICE_SHOWN = MAX_DICE;
