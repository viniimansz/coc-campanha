// Preferência "Animar os dados": vale para o rolador (canto inferior direito) e para o aviso dos testes de perícia da ficha.
// Fica ligada por padrão. Não segue a opção "reduzir movimento" do sistema: em muitos computadores (animações do Windows
// desligadas, modo de economia de energia, celulares com "remover animações") ela vem ligada sem a pessoa saber, e aí os dados
// apareciam parados, sem rolar. Quem não quer a animação desliga no próprio rolador, e a escolha fica guardada neste aparelho.
const KEY = 'arquivo.dadosAnimados';

export function diceAnimationOn() {
  try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; }
}

export function setDiceAnimation(on) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* navegação privada: vale só até recarregar */ }
}
