// ============================================================
// Armas x dinheiro. Lê o custo da Tabela XVII ("$25/$200" = década de 1920 / era moderna)
// e compara com o Dinheiro, o Patrimônio e o Nível de Gastos que vêm do Nível de Crédito (Tabela II).
// Só regras puras: nada aqui mexe na tela. O assistente de ficha (sheetWizard.js) mostra o resultado.
// ============================================================
import { formatMoney } from './coc7e.js';

const ERA_INDEX = { '1920s': 0, moderna: 1 };
const ND_TEXT = 'Não disponível para compra'; // "N/D" na legenda do livro

// Armas de guerra. A legenda do livro diz que armas automáticas em geral não estão à venda para civis
// (só no mercado negro); o site não proíbe nada, só avisa que o Guardião decide.
// A Thompson fica de fora: o livro lembra que nos EUA dos anos 20 ela era vendida em lojas.
const RESTRICTED_GROUPS = new Set(['Submetralhadoras', 'Metralhadoras', 'Fuzis de Assalto']);
const RESTRICTED_IDS = new Set(['arma_091', 'arma_095', 'arma_096', 'arma_097', 'arma_098', 'arma_099', 'arma_100', 'arma_101', 'arma_102', 'arma_103', 'arma_104']);
const NOT_RESTRICTED_IDS = new Set(['arma_079']);

export function isRestricted(w) {
  if (NOT_RESTRICTED_IDS.has(w.id)) return false;
  return RESTRICTED_GROUPS.has(w.group) || RESTRICTED_IDS.has(w.id);
}

// "$1.800" -> 1800 ; "$0,05" -> 0.05 ; "$200+" -> 200 (com "+")
function parseAmount(s) {
  const m = String(s).trim().match(/^\$\s*([\d.]+(?:,\d+)?)\s*(\+)?/);
  if (!m) return null;
  const value = Number(m[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) ? { value, plus: !!m[2] } : null;
}

// Interpreta o texto de custo para a época pedida.
// Devolve { kind, value?, text, plus?, rare? } com kind: price | free | rare | nd | none
//   price = tem valor; free = "-" sem preço de tabela (pedra, objeto do ambiente);
//   rare = "Rara"; nd = "N/D" (o livro não dá preço); none = não é vendida nesta época.
export function parseCost(cost, era, eras = []) {
  const raw = String(cost == null ? '' : cost).trim();
  const isRareOnly = eras.length > 0 && eras.every((e) => e === 'raro');
  const mk = (o) => (isRareOnly ? { ...o, rare: true } : o);
  if (!raw || /^n\/?d$/i.test(raw)) return mk({ kind: 'nd', text: ND_TEXT });

  let part = raw;
  if (raw.includes('/')) part = (raw.split('/')[ERA_INDEX[era] ?? 0] || '').trim();

  if (part === '-' || part === '') {
    return raw.includes('/') ? mk({ kind: 'none', text: 'Não vendida nesta época' }) : mk({ kind: 'free', text: 'Sem preço de tabela' });
  }
  if (/^rara?$/i.test(part)) return { kind: 'rare', text: 'Rara', rare: true };
  if (/^n\/?d$/i.test(part)) return mk({ kind: 'nd', text: ND_TEXT });
  const amt = parseAmount(part);
  if (amt) return mk({ kind: 'price', value: amt.value, plus: amt.plus, text: formatMoney(amt.value) + (amt.plus ? '+' : '') });
  return mk({ kind: 'nd', text: ND_TEXT });
}

export function weaponPrice(w, era) {
  return parseCost(w.cost, era, w.eras || []);
}

// Faixas de "cabe no bolso", da mais folgada para a mais apertada.
export const TIERS = {
  diario:     { label: 'Dentro do nível de gastos', short: 'Nível de gastos', tone: 'ok' },
  dinheiro:   { label: 'Paga com o dinheiro', short: 'Paga com dinheiro', tone: 'ok' },
  patrimonio: { label: 'Só vendendo patrimônio', short: 'Só com patrimônio', tone: 'warn' },
  fora:       { label: 'Acima das suas posses', short: 'Acima das posses', tone: 'bad' },
  livre:      { label: 'Sem preço de tabela', short: 'Sem preço', tone: 'ok' },
  rara:       { label: 'Rara, pode ser ilegal: o Guardião decide', short: 'Rara', tone: 'warn' },
  nd:         { label: 'Não disponível para compra (N/D): só com o Guardião', short: 'Não vendida', tone: 'warn' },
  none:       { label: 'Não vendida nesta época', short: 'Indisponível', tone: 'bad' },
};

// price vem de weaponPrice; wealth vem de wealthFor(nivelCredito, era) (coc7e.js)
export function weaponTier(price, wealth) {
  if (price.kind === 'free') return 'livre';
  if (price.kind === 'rare') return 'rara';
  if (price.kind === 'nd') return 'nd';
  if (price.kind === 'none') return 'none';
  const v = price.value;
  if (v <= wealth.spend) return 'diario';
  if (v <= wealth.cash) return 'dinheiro';
  if (wealth.assets !== null && v <= wealth.assets) return 'patrimonio';
  return 'fora';
}

// "Ao meu alcance": dá para pagar na hora e não depende de decisão do Guardião
export function isInReach(w, price, tier) {
  return (tier === 'diario' || tier === 'dinheiro' || tier === 'livre') && !price.rare && !isRestricted(w);
}

// Preço de uma arma que já está na ficha. Quem veio do catálogo (catId) é recalculado pela época atual;
// fichas antigas só têm o texto do custo, que é lido do mesmo jeito.
export function rowPrice(row, era, byId) {
  const cat = row && row.catId ? byId.get(row.catId) : null;
  if (cat) return weaponPrice(cat, era);
  if (row && row.custo) return parseCost(row.custo, era, []);
  return null;
}

// Pelo livro, o que custa até o Nível de Gastos não sai do dinheiro; o que passa disso é descontado do Dinheiro.
// total = soma das armas que passam do nível de gastos; within = quantas cabem nele;
// skipped = armas sem preço de compra (Rara, N/D), que ficam fora da conta.
export function sumPrices(rows, era, byId, spend = 0) {
  let total = 0, within = 0, skipped = 0;
  rows.forEach((r) => {
    const p = rowPrice(r, era, byId);
    if (!p) return;
    if (p.kind === 'price') { if (p.value > spend) total += p.value; else within += 1; }
    else if (p.kind !== 'free') skipped += 1;
  });
  return { total, within, skipped };
}
