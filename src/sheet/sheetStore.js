// Estado compartilhado só entre sheetWizard.js e sheetViewer.js
// (qual investigador está sendo visto). As perícias, ocupações e armas ficam em src/sheet/data/.
export const sheetStore = {
  svCurrentCharId: null,
  svCurrentSheet: null,
  swViewerReturnCharId: null,
};
