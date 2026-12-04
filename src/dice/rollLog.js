// Registro das rolagens para o Guardião (tabela public.rolagens, criada pela migração 0006).
// Roda em segundo plano: a rolagem já apareceu na tela, aqui só se avisa o banco. Nunca trava,
// nunca mostra erro para o jogador e, se a tabela ainda não existe (migração 0006 pendente),
// para de tentar por um tempo em vez de encher o console de erros.
import { sb } from '../lib/supabaseClient.js';
import { store } from '../lib/store.js';
import { sheetStore } from '../sheet/sheetStore.js';

const RETRY_AFTER_MS = 10 * 60 * 1000;
let pausedUntil = 0;

const cut = (v, max) => (v === null || v === undefined || v === '' ? null : String(v).slice(0, max));
const whole = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.trunc(Number(v)));

// Sem "characterId" no pedido, vale o investigador da ficha aberta na tela (se for de quem está rolando
// ou se quem rola é o Guardião); fora disso a rolagem fica sem investigador. O banco confere de novo.
function currentCharacterId() {
  return sheetStore.svCurrentCharId && sheetStore.svCanPlay ? sheetStore.svCurrentCharId : null;
}

// entry: { origem: 'dados' | 'pericia' | 'criacao', titulo, resultado?, meta?, texto?, nivel?, detalhe?, characterId? }
export function registrarRolagem(entry) {
  try {
    if (!entry || !entry.titulo || !store.currentUser || Date.now() < pausedUntil) return;
    const characterId = entry.characterId !== undefined ? entry.characterId : currentCharacterId();
    const row = {
      origem: entry.origem,
      titulo: cut(entry.titulo, 80),
      resultado: whole(entry.resultado),
      meta: whole(entry.meta),
      texto: cut(entry.texto, 40),
      nivel: ['crit', 'good', 'fail'].includes(entry.nivel) ? entry.nivel : null,
      detalhe: cut(entry.detalhe, 400),
      character_id: characterId || null,
    };
    Promise.resolve(sb.from('rolagens').insert(row)).then((res) => {
      const error = res && res.error;
      // 42P01 / PGRST205: a tabela não existe (ainda). Os outros erros (limite por minuto, rede) só perdem esta linha.
      if (error && (error.code === '42P01' || error.code === 'PGRST205')) pausedUntil = Date.now() + RETRY_AFTER_MS;
    }).catch(() => {});
  } catch (e) { /* o registro nunca atrapalha a rolagem */ }
}
