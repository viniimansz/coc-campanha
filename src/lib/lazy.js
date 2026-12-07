// Carregamento sob demanda das duas partes grandes do site: a ficha digital (assistente, visualizador, perícias, ocupações,
// armas, PDF/Word) e o Painel do Guardião. Quem só entra, olha as listas e sai não precisa baixar nada disso.
//
// O HTML ainda chama funções pelo nome (onclick="openSheetViewer(...)"), então cada função de ENTRADA dessas partes existe em
// window desde o começo como um "atalho": o primeiro clique baixa o pedaço e roda a função de verdade (que passa a substituir o atalho
// em window, junto com todas as outras funções do pedaço). Depois do login o site baixa os pedaços em segundo plano (prefetchLazy),
// então na prática o clique já encontra a função pronta.
//
// REGRA: uma função só precisa estar em "entries" se puder ser chamada ANTES do pedaço carregar, isto é, se o index.html ou um
// módulo que não é do pedaço a chamam fora de uma tela do próprio pedaço. O teste ferramentas-de-teste\htools\check-lazy.mjs
// confere isso (e que cada nome existe mesmo).
import { showToast } from './utils.js';

const GROUPS = {
  sheet: {
    load: () => import('../sheet/sheetChunk.js'),
    entries: ['openSheetWizard', 'openSheetViewer'],
  },
  guardian: {
    load: () => import('../guardian/guardian.js'),
    // O Painel aparece antes de o pedaço chegar: todos os botões dele precisam de atalho.
    entries: [
      'loadGuardianPanel', 'playerCardHtml', 'assignToCampaign', 'openPlayerModal',
      'loadGuardianRolls', 'loadMoreGuardianRolls', 'loadGuardianAccounts', 'loadGuardianInvites',
      'createInvite', 'copyInvite', 'toggleInvite', 'deleteInvite', 'confirmDeleteAccount',
    ],
  },
};

const loading = {};   // grupo -> promessa do módulo (uma só por grupo)

function load(group) {
  if (!loading[group]) {
    const p = GROUPS[group].load().then((mod) => { Object.assign(window, mod); return mod; });
    loading[group] = p;
    p.catch(() => { if (loading[group] === p) delete loading[group]; });   // falhou (rede): o próximo clique tenta de novo
  }
  return loading[group];
}

// Se o pedaço demora (internet lenta), avisa em vez de parecer que o clique não fez nada
function whileLoading(promise) {
  const slow = setTimeout(() => showToast('Carregando…'), 500);
  const done = () => {
    clearTimeout(slow);
    const t = document.getElementById('toast');
    if (t && t.textContent === 'Carregando…') t.classList.remove('show');
  };
  promise.then(done, done);
  return promise;
}

function makeStub(group, name) {
  return function atalhoDeCarregamento(...args) {
    return whileLoading(load(group)).then(
      (mod) => mod[name](...args),
      (err) => {
        console.error('[erro] ao carregar a parte "' + group + '" do site', err);
        // Sem internet, ou o site foi atualizado com esta página aberta (o arquivo antigo some): em ambos os casos, recarregar resolve
        showToast('Não foi possível carregar esta parte do site. Confira a conexão e tente de novo; se continuar, recarregue a página.', 'error');
      },
    );
  };
}

export function installLazy() {
  for (const [group, { entries }] of Object.entries(GROUPS)) {
    for (const name of entries) {
      if (typeof window[name] !== 'function') window[name] = makeStub(group, name);
    }
  }
}

// Baixa os pedaços em segundo plano, sem competir com o que a pessoa está vendo (só quando o navegador está ocioso).
// Em conexão lenta ou com economia de dados ligada, fica para quando alguém precisar de verdade.
export function prefetchLazy(...groups) {
  const c = navigator.connection;
  if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
  const run = () => groups.forEach((g) => load(g).catch(() => {}));
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5000 });
  else setTimeout(run, 2000);
}
