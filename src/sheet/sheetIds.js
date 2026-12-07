import { sb } from '../lib/supabaseClient.js';

// Quais investigadores já têm ficha digital (para mostrar "Abrir ficha" só onde ela existe).
// Fica fora do sheetViewer.js de propósito: as listas de campanhas, jogadores e o Painel do Guardião usam isto logo na entrada,
// e o sheetViewer.js (com o assistente e os dados da ficha) só é baixado quando alguém abre uma ficha (ver lib/lazy.js).
export async function fetchCharIdsWithSheet(charIds) {
    const ids = [...new Set((charIds || []).filter(Boolean))];
    if (!ids.length) return new Set();
    const { data } = await sb.from('coc_sheets').select('character_id').in('character_id', ids);
    return new Set((data || []).map(r => r.character_id));
  }
