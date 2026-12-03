// ============ GUIA INICIAL (passo a passo + lista de primeiros passos) ============
(function () {
  const STORAGE_KEY = 'coc_tutorial_v1';
  const state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"seen":false,"done":{}}');

  // Textos em linguagem simples: dizem o que é cada área e o que dá para fazer nela.
  const STEPS = [
    { sel: '[data-tour="nav-character"]', title: 'Investigadores', body: 'Aqui você cria e edita os seus personagens. Comece por aqui.', eyebrow: 'Passo inicial', place: 'bottom' },
    { sel: '[data-tour="nav-notes"]', title: 'Campanhas', body: 'Veja as campanhas, quem joga em cada uma e as notas das sessões.', eyebrow: 'Campanhas e notas', place: 'bottom' },
    { sel: '[data-tour="nav-players"]', title: 'Jogadores', body: 'Veja quem mais está na mesa e abra o perfil de cada pessoa.', eyebrow: 'Quem joga', place: 'bottom' },
    { sel: '.nav-help', title: 'Ajuda', body: 'Precisa de ajuda? Abra aqui o passo a passo, os atalhos de teclado e as perguntas frequentes. Atalho: tecla ?', eyebrow: 'Sempre disponível', place: 'bottom' },
  ];

  // Em telas pequenas o menu fica recolhido: um único passo aponta para o botão "Menu".
  const MOBILE_STEP = { sel: '#hamburger', title: 'Menu', body: 'Toque em “Menu” para ir a Perfil, Investigadores, Campanhas e Jogadores. A Ajuda fica no fim do menu.', eyebrow: 'Navegação', place: 'bottom' };

  const CHECKLIST = [
    { id: 'welcome', title: 'Ver o guia rápido', desc: 'Um tour de menos de um minuto pelo menu.' },
    { id: 'wizard-open', title: 'Começar uma ficha digital', desc: 'Abra Investigadores, crie um investigador e toque em “Criar ficha digital”.' },
    { id: 'wizard-finish', title: 'Chegar à última etapa da ficha', desc: 'São 5 etapas: atributos, ocupação, perícias, combate e antecedentes.' },
    { id: 'explore-notes', title: 'Abrir Campanhas', desc: 'É onde ficam as notas de cada sessão.' },
  ];

  let steps = STEPS;
  let current = 0;
  let overlay, highlight, tooltip, checklist;

  // ---- Guardas contra o loop de MutationObserver ----
  // O observer só existe até a barra de navegação aparecer pela primeira vez
  // (login concluído) e se desliga depois; a "trava" evita reentrância.
  let appDetected = false;
  let renderingGuard = false;
  let bootObserver = null;

  const isVisible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const smallScreen = () => window.matchMedia('(max-width: 1100px)').matches;

  // Escolhe os passos conforme a tela: no celular, só o botão "Menu"
  function pickSteps() {
    const navVisible = isVisible(document.querySelector('[data-tour="nav-character"]'));
    steps = navVisible ? STEPS : [MOBILE_STEP];
  }

  function ensureDom() {
    if (overlay) return;
    overlay = document.createElement('div'); overlay.className = 'tut-overlay';
    highlight = document.createElement('div'); highlight.className = 'tut-highlight'; highlight.style.display = 'none';
    tooltip = document.createElement('div'); tooltip.className = 'tut-tooltip'; tooltip.style.display = 'none';
    tooltip.setAttribute('role', 'dialog');
    tooltip.setAttribute('aria-label', 'Guia rápido');
    document.body.appendChild(overlay);
    document.body.appendChild(highlight);
    document.body.appendChild(tooltip);
    overlay.addEventListener('click', endTour);

    checklist = document.createElement('aside');
    checklist.className = 'tut-checklist';
    checklist.setAttribute('aria-label', 'Primeiros passos');
    checklist.innerHTML =
      '<div class="tut-checklist-head" onclick="__tutToggleChecklist()">' +
        '<div><strong>Primeiros passos</strong><span class="tut-count" id="tut-count"></span></div>' +
        '<button class="tut-toggle" id="tut-toggle" aria-expanded="true" aria-controls="tut-body" aria-label="Recolher a lista de primeiros passos">–</button>' +
      '</div>' +
      '<div class="tut-progress-mini"><span id="tut-progress"></span></div>' +
      '<div class="tut-checklist-body" id="tut-body"></div>';
    document.body.appendChild(checklist);
    // A lista começa recolhida para não cobrir o conteúdo (só abre sozinha em telas bem largas)
    setCollapsed(window.innerWidth < 1600);
  }

  function setCollapsed(collapsed) {
    checklist.classList.toggle('collapsed', collapsed);
    const t = document.getElementById('tut-toggle');
    if (t) {
      t.setAttribute('aria-expanded', String(!collapsed));
      t.setAttribute('aria-label', collapsed ? 'Abrir a lista de primeiros passos' : 'Recolher a lista de primeiros passos');
      t.textContent = collapsed ? '+' : '–';
    }
  }

  function positionTooltip(rect, place) {
    const margin = 14;
    const w = tooltip.offsetWidth, h = tooltip.offsetHeight;
    let top, left;
    tooltip.classList.remove('arrow-bottom', 'arrow-right');
    if (place === 'bottom' || (rect.bottom + h + margin) < window.innerHeight) {
      top = rect.bottom + margin;
      left = Math.min(Math.max(rect.left, 12), window.innerWidth - w - 12);
    } else {
      top = rect.top - h - margin;
      left = Math.min(Math.max(rect.left, 12), window.innerWidth - w - 12);
      tooltip.classList.add('arrow-bottom');
    }
    tooltip.style.top = Math.max(8, top) + 'px';
    tooltip.style.left = left + 'px';
  }

  function renderStep() {
    ensureDom();
    const step = steps[current];
    const el = step && document.querySelector(step.sel);
    if (!el || !isVisible(el)) { next(); return; }
    const rect = el.getBoundingClientRect();
    const pad = 8;
    highlight.style.display = 'block';
    highlight.style.top = (rect.top - pad) + 'px';
    highlight.style.left = (rect.left - pad) + 'px';
    highlight.style.width = (rect.width + pad * 2) + 'px';
    highlight.style.height = (rect.height + pad * 2) + 'px';
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    overlay.style.setProperty('--tut-x', cx + 'px');
    overlay.style.setProperty('--tut-y', cy + 'px');
    overlay.style.setProperty('--tut-r', (Math.max(rect.width, rect.height) / 2 + 16) + 'px');
    overlay.classList.add('on');

    const dots = steps.map((_, i) => '<span class="tut-dot ' + (i === current ? 'on' : '') + '"></span>').join('');
    tooltip.innerHTML =
      '<p class="tut-eyebrow">' + step.eyebrow + ' · ' + (current + 1) + ' de ' + steps.length + '</p>' +
      '<h4>' + step.title + '</h4>' +
      '<p>' + step.body + '</p>' +
      '<div class="tut-controls">' +
        '<div class="tut-dots" aria-hidden="true">' + dots + '</div>' +
        '<div class="tut-buttons">' +
          (current > 0 ? '<button class="tut-btn" onclick="__tutPrev()">Voltar</button>' : '') +
          '<button class="tut-btn" onclick="__tutSkip()" aria-keyshortcuts="Escape">Fechar guia</button>' +
          '<button class="tut-btn primary" id="tut-next-btn" onclick="__tutNext()">' + (current === steps.length - 1 ? 'Concluir' : 'Próximo') + '</button>' +
        '</div>' +
      '</div>';
    tooltip.style.display = 'block';
    requestAnimationFrame(() => {
      positionTooltip(rect, step.place);
      const btn = document.getElementById('tut-next-btn');
      if (btn) btn.focus({ preventScroll: true });
    });
  }

  function next() { current++; if (current >= steps.length) { endTour(); markDone('welcome'); } else renderStep(); }
  function prev() { current = Math.max(0, current - 1); renderStep(); }
  function endTour() {
    if (!overlay) return;
    overlay.classList.remove('on');
    highlight.style.display = 'none';
    tooltip.style.display = 'none';
  }
  function skip() { endTour(); }

  function renderChecklist() {
    if (renderingGuard) return; // reentrância: já tem um render em andamento
    renderingGuard = true;
    try {
      ensureDom();
      const done = state.done || {};
      const total = CHECKLIST.length;
      const doneCount = CHECKLIST.filter(i => done[i.id]).length;
      document.getElementById('tut-count').textContent = ' · ' + doneCount + ' de ' + total;
      document.getElementById('tut-progress').style.width = Math.round((doneCount / total) * 100) + '%';
      document.getElementById('tut-body').innerHTML = CHECKLIST.map(item =>
        '<div class="tut-checklist-item ' + (done[item.id] ? 'done' : '') + '" role="checkbox" aria-checked="' + (!!done[item.id]) + '" tabindex="0" onclick="__tutToggleItem(\'' + item.id + '\')">' +
          '<span class="tut-check" aria-hidden="true"></span>' +
          '<span><span class="tut-title">' + item.title + '</span><span class="tut-desc">' + item.desc + '</span></span>' +
        '</div>'
      ).join('');
      // Quando tudo está feito, a lista some (a Ajuda continua disponível no menu)
      checklist.classList.toggle('show', doneCount < total);
    } finally {
      renderingGuard = false;
    }
  }

  function markDone(id) {
    state.done = state.done || {};
    if (state.done[id]) return;
    state.done[id] = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderChecklist();
  }
  function toggleItem(id) {
    state.done = state.done || {};
    state.done[id] = !state.done[id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderChecklist();
  }

  function startTour() {
    current = 0;
    ensureDom();
    pickSteps();
    renderChecklist();
    renderStep();
  }

  window.__tutNext = next;
  window.__tutPrev = prev;
  window.__tutSkip = skip;
  window.__tutToggleItem = toggleItem;
  window.__tutToggleChecklist = () => { ensureDom(); setCollapsed(!checklist.classList.contains('collapsed')); };
  window.startTutorial = () => {
    state.seen = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    // Se o menu do celular estiver aberto, fecha para o botão "Menu" ficar à vista
    const menu = document.getElementById('mobile-menu');
    if (menu && menu.classList.contains('open') && typeof window.toggleMobileMenu === 'function') window.toggleMobileMenu();
    startTour();
  };
  window.tutMarkDone = markDone;

  // Marca "Abrir Campanhas" quando a pessoa visita a página
  const originalShowPage = window.showPage;
  if (typeof originalShowPage === 'function') {
    window.showPage = function (page, btn) {
      const r = originalShowPage.apply(this, arguments);
      if (page === 'notes') markDone('explore-notes');
      return r;
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    // Mostra a lista assim que o app autenticado aparecer. Roda UMA vez: depois
    // disso o observer se desliga (antes ele reagia às próprias mutações e travava a aba).
    const isAppVisible = () => {
      const appEl = document.getElementById('app');
      return appEl && getComputedStyle(appEl).display !== 'none';
    };

    const tryShow = () => {
      if (appDetected) return;
      const nav = document.querySelector('[data-tour="nav-character"]');
      if (nav && isAppVisible()) {
        appDetected = true;
        if (bootObserver) { bootObserver.disconnect(); bootObserver = null; }
        renderChecklist();
        if (!state.seen) { state.seen = true; localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); setTimeout(startTour, 800); }
      }
    };

    tryShow();
    if (!appDetected) {
      bootObserver = new MutationObserver(tryShow);
      bootObserver.observe(document.body, { childList: true, subtree: true });
    }
  });

  window.addEventListener('resize', () => { if (overlay && overlay.classList.contains('on')) { pickSteps(); current = Math.min(current, steps.length - 1); renderStep(); } });
})();
