// Ícones desenhados em código (SVG), sem imagens de terceiros e sem emoji (que muda de cara em cada aparelho).
// O dado é um d20 de contorno, o mesmo do botão redondo do rolador de dados; a cor vem do texto em volta (currentColor).
const D20_PATHS =
  '<path d="M16 3 28 10v12L16 29 4 22V10z"/>' +
  '<path d="M16 9.5 22.5 20.5H9.5z"/>' +
  '<path d="M16 9.5V3M16 9.5 4 10M16 9.5 28 10M9.5 20.5 4 10M9.5 20.5 4 22M9.5 20.5 16 29M22.5 20.5 28 10M22.5 20.5 28 22M22.5 20.5 16 29"/>';

// Devolve o HTML do ícone de dado. Ele é só enfeite (aria-hidden): quem dá o nome ao botão é o aria-label/texto do botão.
export function diceIcon(extraClass = '') {
  return `<svg class="dice-icon${extraClass ? ' ' + extraClass : ''}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">${D20_PATHS}</svg>`;
}
