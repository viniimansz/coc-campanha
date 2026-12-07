// Estado compartilhado só entre sheetWizard.js e sheetViewer.js
// (qual investigador está sendo visto). As perícias, ocupações e armas ficam em src/sheet/data/.
export const sheetStore = {
  svCurrentCharId: null,
  svCurrentChar: null,   // o investigador da ficha aberta (pode ser de outro jogador, quando quem abre é o Guardião)
  svCurrentSheet: null,
  svIsOwn: true,         // a ficha é de um investigador de quem está logado?
  svCanPlay: true,       // pode marcar perícias e mudar PV, Sanidade, PM e Sorte (dono da ficha ou Guardião)
  svCanEdit: true,       // pode editar a ficha em si (assistente) e a lista de companheiros (dono da ficha ou Guardião)
  swViewerReturnCharId: null,
};
