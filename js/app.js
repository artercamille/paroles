import { runEmission, runTraining, MIN_SONGS, euros } from './game.js?v=mxf3bgp2';
import { runEditor } from './editor.js?v=mxf3bgp2';
import { allSongs, readySongs, store } from './store.js?v=mxf3bgp2';
import { esc } from './round.js?v=mxf3bgp2';

const app = document.getElementById('app');
let cleanup = null;

function home() {
  const total = allSongs().length;
  const ready = readySongs().length;
  const playable = total;
  const m = store.maestro();
  app.innerHTML = `
    <div class="home">
      <div class="logo">
        <span class="l1">N'oubliez pas</span>
        <span class="l2">les barres</span>
        <span class="l3">édition rap français</span>
      </div>
      ${m ? `<div class="maestro-card">👑 Maestro : <b>${esc(m.name)}</b> · ${m.victoires} victoire${m.victoires > 1 ? 's' : ''} · cagnotte <b>${euros(m.cagnotte)}</b></div>` : ''}
      <div class="menu">
        <a class="btn gold big ${playable < MIN_SONGS ? 'disabled' : ''}" href="${playable < MIN_SONGS ? '#/' : '#/emission'}">🎤 Lancer l'émission</a>
        <a class="btn big" href="#/entrainement">🔥 Entraînement</a>
        <a class="btn big ghost" href="#/editeur">🎛️ Paroles à l'écran <span class="pill">${ready}/${total}</span></a>
        <a class="btn ghost" href="#/regles">📜 Les règles</a>
      </div>
      <p class="hint">Toutes les chansons se jouent direct : la musique se coupe, tu chantes la suite, on écoute la vraie suite et les potes jugent.
      Colle les paroles d'une chanson dans 🎛️ pour l'avoir en version karaoké, avec les paroles à l'écran et la correction automatique.</p>
    </div>`;
}

function setup() {
  const m = store.maestro();
  app.innerHTML = `
    <div class="home">
      <div class="logo small"><span class="l1">N'oubliez pas</span><span class="l2">les barres</span></div>
      <form class="card setup">
        <h2>Ce soir sur le plateau</h2>
        <label>👑 Le Maestro <input name="maestro" required maxlength="20" value="${esc(m ? m.name : '')}" placeholder="Prénom"></label>
        <label>🎯 Le challenger <input name="challenger" required maxlength="20" placeholder="Prénom"></label>
        ${m ? `<p class="hint">Si tu changes le nom du Maestro, sa cagnotte repart de zéro.</p>` : ''}
        <div class="row"><button class="btn gold">Lancer l'émission</button><a class="btn ghost" href="#/">Annuler</a></div>
      </form>
    </div>`;
  app.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const maestroName = f.maestro.trim(), challengerName = f.challenger.trim();
    if (maestroName.toLowerCase() === challengerName.toLowerCase()) { alert('Il faut deux prénoms différents 😄'); return; }
    runEmission(app, { maestroName, challengerName }, () => (location.hash = '#/'));
  };
}

function rules() {
  app.innerHTML = `
    <div class="home">
      <div class="card rules">
        <h2>Les règles</h2>
        <h3>Manche 1 — Les thèmes</h3>
        <p>5 thèmes valent 50, 40, 30, 20 et 10 points. Le Maestro puis le challenger choisissent chacun 2 thèmes, puis une chanson parmi deux.
        La musique se coupe : chante, tape les paroles manquantes et bloque. Tous les mots doivent être bons pour marquer les points.</p>
        <h3>Manche 2 — La même chanson</h3>
        <p>Le moins bien classé (le Maestro en cas d'égalité) part dans le fauteuil, casque sur les oreilles. L'autre chante une chanson avec 4 coupures
        (10, 20, 30, 40 points) et peut s'arrêter après chaque bonne réponse. Une erreur = 0 point sur la manche.
        Puis celui du fauteuil revient et chante la même chanson : il doit passer devant.</p>
        <h3>La finale</h3>
        <p>5 paliers : 1 000, 2 000, 5 000, 10 000 et 20 000 €, avec de plus en plus de mots à trouver (jusqu'à deux lignes). À chaque palier, deux chansons au choix. Tu peux t'arrêter avant chaque palier
        avec tes gains. Une erreur et tu repars sans rien. Le vainqueur devient Maestro et garde sa cagnotte d'une émission à l'autre.</p>
        <h3>Le passage à trouver</h3>
        <p>Il est tiré au hasard à chaque partie : impossible d'apprendre par cœur où ça coupe. La musique tourne ~30 s, se coupe d'un coup, tu chantes, puis elle reprend.
        Pour une chanson sans paroles collées, on écoute la vraie suite et les potes jugent. Avec paroles, tu les tapes et c'est corrigé automatiquement.</p>
        <h3>Le jury</h3>
        <p>Après une erreur, le bouton « Le jury valide » permet d'accepter une réponse juste mais mal orthographiée (argot, faute de frappe).
        Les accents, apostrophes et majuscules ne comptent pas, et une petite faute sur un mot long est tolérée.</p>
        <a class="btn gold" href="#/">Compris</a>
      </div>
    </div>`;
}

function route() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  if (app.__kill) app.__kill();
  const [, page, id] = (location.hash || '#/').split('/');
  window.scrollTo(0, 0);
  switch (page) {
    case 'emission':
      if (allSongs().length < MIN_SONGS) return home();
      return setup();
    case 'entrainement':
      return runTraining(app, id ? decodeURIComponent(id) : null, () => (location.hash = '#/'));
    case 'editeur':
      cleanup = runEditor(app, id ? decodeURIComponent(id) : null);
      return;
    case 'regles':
      return rules();
    default:
      return home();
  }
}

window.addEventListener('hashchange', route);
route();
