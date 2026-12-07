// Ponto de entrada da ficha digital para o carregamento sob demanda (ver lib/lazy.js).
// Reúne o assistente, o visualizador, o download em PDF/Word e os textos de ajuda das perícias num pedaço só,
// que o navegador baixa quando alguém abre uma ficha (ou em segundo plano, logo depois do login).
// Os nomes aqui viram funções em window quando o pedaço chega, porque o HTML ainda chama tudo por onclick="nome()".
export * from './sheetWizard.js';
export * from './sheetViewer.js';
export * from './export/sheetExport.js';
export * from './skillInfo.js';
