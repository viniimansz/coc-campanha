// Botão "?" ao lado do nome de uma perícia, que abre uma descrição curta logo abaixo da linha.
// Usado no assistente de ficha (etapa Perícias) e na ficha digital. O texto vem de data/skillDescriptions.js.
import { esc } from '../lib/utils.js';
import { skillDescription } from './data/skillDescriptions.js';

// Perícias com a descrição aberta. Guardado aqui para a descrição continuar aberta quando a lista é redesenhada
// (a cada ponto colocado, o assistente refaz as linhas).
const openSkillInfo = new Set();

// Botão "?" (vazio se a perícia não tem texto). `name` é o nome mostrado, usado só no rótulo para leitores de tela.
export function skillInfoButton(key, name) {
  if (!skillDescription(key)) return '';
  return `<button type="button" class="skill-info-btn" data-skill-key="${esc(key)}" aria-expanded="${openSkillInfo.has(key)}" aria-label="Para que serve ${esc(name || 'a perícia')}" title="Para que serve" onclick="toggleSkillInfo(this)">?</button>`;
}

// Parágrafo com a descrição (escondido até apertar o "?"). Vai como último filho da linha da perícia.
export function skillInfoPanel(key) {
  const text = skillDescription(key);
  if (!text) return '';
  return `<p class="skill-info-text" data-skill-key="${esc(key)}" ${openSkillInfo.has(key) ? '' : 'hidden'}>${esc(text)}</p>`;
}

// Classe da linha enquanto a descrição está aberta (a ficha digital usa para quebrar a linha).
export function skillInfoRowClass(key) {
  return openSkillInfo.has(key) ? 'info-open' : '';
}

export function toggleSkillInfo(btn) {
  const key = btn && btn.dataset ? btn.dataset.skillKey : '';
  if (!key) return;
  const open = !openSkillInfo.has(key);
  if (open) openSkillInfo.add(key); else openSkillInfo.delete(key);
  // A mesma perícia pode aparecer em mais de uma lista ao mesmo tempo: abre e fecha todas juntas
  document.querySelectorAll('.skill-info-btn').forEach((b) => {
    if (b.dataset.skillKey !== key) return;
    b.setAttribute('aria-expanded', String(open));
    const row = b.closest('.sw-skill-row, .sv-skill-cell');
    if (row) row.classList.toggle('info-open', open);
  });
  document.querySelectorAll('.skill-info-text').forEach((p) => {
    if (p.dataset.skillKey === key) p.hidden = !open;
  });
}
