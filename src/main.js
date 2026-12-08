import './style.css';

// A UI ainda usa onclick="funcao(...)" direto no HTML (não migramos para
// addEventListener por enquanto — ver README). Como módulos ES não jogam
// nada no escopo global sozinhos, cada módulo é importado como namespace
// e suas exports são coladas em `window` (exceto a ficha digital e o Guardião, ver abaixo). A ORDEM importa em um ponto só:
// nav.js precisa estar em window ANTES de tutorial.js, porque o tutorial
// envolve (wrap) window.showPage.

import * as Utils from './lib/utils.js';
import * as UX from './lib/ux.js';
import * as App from './app.js';
import * as Auth from './auth/auth.js';
import * as Nav from './nav/nav.js';
import * as Campaigns from './campaigns/campaigns.js';
import * as Characters from './characters/characters.js';
import * as Players from './players/players.js';
import * as Profile from './profile/profile.js';
import * as Notes from './notes/notes.js';
import * as DiceTray from './dice/diceTray.js';
import * as PhotoCrop from './lib/photoCrop.js';
import { installLazy } from './lib/lazy.js';

const modules = [
  Utils, UX, App, Auth, Nav, Campaigns, Characters, Players, Profile, Notes, DiceTray, PhotoCrop,
];

for (const mod of modules) {
  Object.assign(window, mod);
}

// A ficha digital (src/sheet) e o Painel do Guardião (src/guardian) NÃO entram aqui: são baixados sob demanda.
// installLazy() põe em window um "atalho" para cada função de entrada deles; o resto chega junto com o pedaço (lib/lazy.js).
installLazy();

// Efeito colateral: registra window.startTutorial / window.tutMarkDone
// e envolve window.showPage. Precisa vir depois do Object.assign acima.
import './tutorial/tutorial.js';

// Boot da aplicação (equivalente ao init() solto no fim do <script> original)
App.init();
DiceTray.initDiceTray();
