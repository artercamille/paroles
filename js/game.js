// Le plateau et le déroulé de l'émission : thèmes, « la même chanson », finale à paliers.
import { Round, EarRound, sleep, esc, YT_ERRORS } from './round.js?v=mxf3bgp2';
import { YTPlayer } from './yt.js?v=mxf3bgp2';
import { allSongs, store } from './store.js?v=mxf3bgp2';
import { autoMulti, autoPassage, tokenLines, LEVELS, isReady } from './lyrics.js?v=mxf3bgp2';
import { sfx } from './sound.js?v=mxf3bgp2';

export const LADDER = [1000, 2000, 5000, 10000, 20000];
const THEME_POINTS = [50, 40, 30, 20, 10];
const SAME_SONG_POINTS = [10, 20, 30, 40];
export const MIN_SONGS = 10;

export const euros = (n) => `${n.toLocaleString('fr-FR')} €`;
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class Show {
  constructor(root, onExit) {
    this.root = root;
    this.onExit = onExit;
    root.innerHTML = `
      <div class="show">
        <div class="topbar">
          <button class="btn ghost small quit">← Quitter</button>
          <div class="logo-mini">N'oubliez pas <b>les barres</b></div>
          <div class="scores"></div>
        </div>
        <div class="stage">
          <div class="video"><div class="ytp"></div></div>
          <div class="spots"><i></i><i></i><i></i></div>
          <div class="songtag"></div>
          <div class="toast"></div>
          <div class="lyrics"></div>
          <div class="panel"></div>
        </div>
        <div class="inputbar"></div>
      </div>`;
    const $ = (s) => root.querySelector(s);
    this.scoresEl = $('.scores');
    this.lyricsEl = $('.lyrics');
    this.inputEl = $('.inputbar');
    this.panelEl = $('.panel');
    this.tagEl = $('.songtag');
    this.toastEl = $('.toast');
    this.quitted = false;
    $('.quit').onclick = () => {
      if (confirm("Quitter l'émission ?")) this.exit();
    };
    this.player = new YTPlayer($('.ytp'));
    root.__kill = () => this.kill();
  }

  async init() {
    try { await this.player.init(); }
    catch { await this.message('YouTube injoignable', 'Vérifie ta connexion internet puis relance.', 'Retour'); this.exit(); return false; }
    return true;
  }

  kill() {
    if (this.quitted) return false;
    this.quitted = true;
    this.round && this.round.stop();
    this.player.destroy();
    this.root.__kill = null;
    return true;
  }

  exit() {
    if (this.kill()) this.onExit();
  }

  panel(html) {
    this.panelEl.innerHTML = `<div class="card">${html}</div>`;
    this.panelEl.classList.add('show');
    this.lyricsEl.classList.add('dim');
    return this.panelEl;
  }

  hidePanel() {
    this.panelEl.classList.remove('show');
    this.lyricsEl.classList.remove('dim');
  }

  choose({ title, sub = '', options, extra = '' }) {
    const el = this.panel(`
      <h2>${title}</h2>
      ${sub ? `<p class="sub">${sub}</p>` : ''}
      ${extra}
      <div class="choices">
        ${options.map((o, i) => `<button class="choice ${o.cls || ''}" data-i="${i}" ${o.disabled ? 'disabled' : ''}>
            <span class="c-label">${o.label}</span>${o.sub ? `<span class="c-sub">${o.sub}</span>` : ''}</button>`).join('')}
      </div>`);
    return new Promise((res) => {
      el.querySelectorAll('.choice').forEach((b) => (b.onclick = () => { sfx.tick(); this.hidePanel(); res(options[+b.dataset.i].value); }));
    });
  }

  message(title, sub, btn = 'Continuer') {
    return this.choose({ title, sub, options: [{ label: btn, value: true, cls: 'gold' }] });
  }

  toast(text, cls = '') {
    this.toastEl.className = `toast show ${cls}`;
    this.toastEl.innerHTML = text;
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => (this.toastEl.className = 'toast'), 2600);
  }

  tag(song, extra = '') {
    this.tagEl.innerHTML = song ? `<b>${esc(song.titre)}</b> · ${esc(song.artiste)}${extra ? ` <span class="pill">${extra}</span>` : ''}` : '';
  }

  renderScores(players, active) {
    this.scoresEl.innerHTML = players.map((p) => `
      <div class="score ${p === active ? 'active' : ''}">
        <span class="name">${p.maestro ? '👑 ' : ''}${esc(p.name)}</span>
        <span class="pts">${p.score}</span>
      </div>`).join('');
  }

  renderLadder(name, k, gain) {
    this.scoresEl.innerHTML = `
      <div class="ladder">
        <span class="name">👑 ${esc(name)}</span>
        ${LADDER.map((v, i) => `<span class="rung ${i < k ? 'done' : i === k ? 'now' : ''}">${euros(v)}</span>`).join('')}
        <span class="bank">En poche : <b>${euros(gain)}</b></span>
      </div>`;
  }

  async videoError(song) {
    const code = this.round && this.round.error;
    this.round && this.round.stop();
    await this.message('Vidéo indisponible 😬', `${esc(song.titre)} — ${YT_ERRORS[code] || 'Erreur YouTube ' + code}<br>Change le lien dans l'éditeur. On passe à la suite.`);
  }

  // Après une erreur, le jury peut valider (faute de frappe, orthographe d'argot…)
  async judge(round, i, res) {
    if (res.ok || res.judged) return res.ok;
    const why = res.extra ? 'Il y a des mots en trop.' : 'Ce ne sont pas les bonnes paroles.';
    const v = await this.choose({
      title: 'Raté…',
      sub: `${why} Faute de frappe ou orthographe d'argot ? Le jury peut valider.`,
      options: [{ label: 'On continue', value: false, cls: 'gold' }, { label: '✔ Le jury valide', value: true, cls: 'ghost' }],
    });
    if (v) { round.forceOk(i); return true; }
    return false;
  }

  // Avec paroles synchronisées → karaoké + correction auto. Sans → mode oreille.
  newRound(song, passages, cuts) {
    this.round && this.round.stop();
    const base = { player: this.player, song, lyricsEl: this.lyricsEl, inputEl: this.inputEl };
    this.round = isReady(song.data) ? new Round({ ...base, passages }) : new EarRound({ ...base, cuts });
    window.__round = this.round; // aide au débogage (console)
    return this.round;
  }

  // Une chanson, un passage (manche des thèmes, finale, entraînement)
  async playSong(song, { tagExtra = '', label, level = LEVELS.normal } = {}) {
    this.hidePanel();
    this.tag(song, tagExtra);
    // passage / moment de coupure tiré au hasard à chaque fois
    const p = isReady(song.data) ? autoPassage(tokenLines(song.data.lyrics), level) : null;
    const round = this.newRound(song, [p], [{ frac: 0.3 + Math.random() * 0.4, span: level.ear }]);
    if (round.ear) this.tag(song, [tagExtra, '🎧 sans paroles'].filter(Boolean).join(' · '));
    round.start();
    const r = await round.playTo(0);
    if (this.quitted) return { ok: false };
    if (r === 'error') { await this.videoError(song); return { ok: false, error: true }; }
    const res = await round.ask(0, label ? { label } : undefined);
    this.inputEl.innerHTML = '';
    if (res.ok) { sfx.win(); this.toast('BRAVO ! 🎉', 'ok'); } else { sfx.lose(); this.toast('RATÉ…', 'ko'); }
    let ok = await this.judge(round, 0, res);
    if (ok && !res.ok) { sfx.win(); this.toast('VALIDÉ PAR LE JURY ✔', 'ok'); }
    await round.outro(0);
    round.stop();
    this.tag(null);
    this.lyricsEl.innerHTML = '';
    return { ok };
  }
}

// ---------------------------------------------------------------- Émission
export async function runEmission(root, { maestroName, challengerName }, onExit) {
  const show = new Show(root, onExit);
  if (!(await show.init())) return;
  const players = [
    { name: maestroName, score: 0, maestro: true },
    { name: challengerName, score: 0, maestro: false },
  ];
  show.renderScores(players);

  // Répartition des chansons prêtes
  const pool = shuffle(allSongs());
  const perTheme = pool.length >= 16 ? 2 : 1;
  const byTheme = {};
  pool.forEach((s) => (byTheme[s.theme] ||= []).push(s));
  const themeNames = shuffle(Object.keys(byTheme)).slice(0, 5);
  const points = THEME_POINTS.slice(0, themeNames.length);
  const pts = shuffle(points);
  const themes = themeNames.map((name, i) => ({ name, points: pts[i], songs: byTheme[name].slice(0, perTheme), used: null }));
  const used = new Set(themes.flatMap((t) => t.songs.map((s) => s.id)));
  let rest = pool.filter((s) => !used.has(s.id));

  sfx.jingle();
  await show.message(
    "Bienvenue dans N'oubliez pas les barres ! 🎤",
    `Ce soir, <b>${esc(challengerName)}</b> défie le Maestro <b>${esc(maestroName)}</b>.<br>
     Manche 1 : chacun choisit 2 thèmes. Les paroles doivent être <b>parfaites</b> pour marquer les points.`,
    "C'est parti !",
  );

  // ---- Manche 1 : les thèmes
  const order = [players[0], players[1], players[0], players[1]];
  for (let turn = 0; turn < Math.min(order.length, themes.length) && !show.quitted; turn++) {
    const pl = order[turn];
    show.renderScores(players, pl);
    let done = false;
    while (!done && !show.quitted) {
      const ti = await show.choose({
        title: `À ${esc(pl.name)} de choisir un thème`,
        sub: 'Manche 1 — les thèmes',
        options: themes.map((t, i) => ({
          label: `<span class="pts-badge">${t.points}</span> ${esc(t.name)}`,
          sub: t.used ? `${esc(t.used.by)} ${t.used.ok ? '✔' : '✘'}` : `${t.songs.length} chanson${t.songs.length > 1 ? 's' : ''} au choix`,
          value: i,
          disabled: !!t.used || !t.songs.length,
          cls: 'theme',
        })),
      });
      const th = themes[ti];
      const sid = await show.choose({
        title: `${esc(th.name)} — ${th.points} points`,
        sub: `${esc(pl.name)}, quelle chanson ?`,
        options: th.songs.map((s) => ({ label: esc(s.titre), sub: `${esc(s.artiste)} · ${s.annee || ''}`, value: s.id })),
      });
      const song = th.songs.find((s) => s.id === sid);
      const res = await show.playSong(song, { tagExtra: `${th.points} pts` });
      if (show.quitted) return;
      if (res.error) { th.songs = th.songs.filter((s) => s.id !== sid); continue; }
      th.songs.filter((s) => s.id !== sid).forEach((s) => rest.push(s));
      th.used = { by: pl.name, ok: res.ok };
      if (res.ok) pl.score += th.points;
      show.renderScores(players, pl);
      done = true;
    }
  }
  themes.filter((t) => !t.used).forEach((t) => rest.push(...t.songs));
  rest = shuffle(rest);
  if (show.quitted) return;

  // ---- Manche 2 : la même chanson
  let winner;
  const EAR_CUTS = [0.22, 0.38, 0.54, 0.7].map((frac) => ({ frac, span: 6 }));
  const candidates = rest
    .map((s) => isReady(s.data)
      ? { s, passages: autoMulti(tokenLines(s.data.lyrics), SAME_SONG_POINTS.length), n: 0 }
      : { s, passages: [], n: EAR_CUTS.length })
    .map((c) => ({ ...c, n: c.n || c.passages.length }))
    .filter((c) => c.n >= 3);
  const [p0, p1] = players;
  if (!candidates.length) {
    winner = p1.score > p0.score ? p1 : p0;
    await show.message('Pas de « même chanson » ce soir', "Il n'y a plus de chanson assez longue de prête. Le meilleur score file en finale.");
  } else {
    const { s: song, passages, n } = candidates[0];
    rest = rest.filter((x) => x.id !== song.id);
    const values = SAME_SONG_POINTS.slice(0, n);
    // Le moins bien classé va dans le fauteuil (le Maestro en cas d'égalité)
    const leader = p0.score > p1.score ? p0 : p1.score > p0.score ? p1 : p1;
    const trailer = leader === p0 ? p1 : p0;
    show.renderScores(players, leader);
    sfx.jingle();
    await show.message(
      "C'est la même chanson ! 🎧",
      `<b>${esc(trailer.name)}</b> file dans le fauteuil : casque sur les oreilles, dos à l'écran, interdiction d'écouter.<br><br>
       <b>${esc(leader.name)}</b> chante en premier. À chaque coupure : ${values.join(', ')} points.
       Après chaque bonne réponse, tu peux t'arrêter… ou continuer. Une erreur et tu perds tous les points de la manche.`,
      `${esc(trailer.name)} est dans le fauteuil`,
    );

    const sing = async (pl, { canStop, target }) => {
      show.tag(song, 'La même chanson');
      const round = show.newRound(song, passages, EAR_CUTS);
      round.start();
      let gained = 0, last = 0, error = false;
      for (let i = 0; i < n; i++) {
        last = i;
        if (i > 0) round.resume();
        const r = await round.playTo(i);
        if (show.quitted) return 0;
        if (r === 'error') { error = true; break; }
        const res = await round.ask(i, { label: `Je bloque (${values[i]} pts)`, pts: values[i] });
        show.inputEl.innerHTML = '';
        if (res.ok) sfx.wordOk(); else sfx.lose();
        const ok = await show.judge(round, i, res);
        if (!ok) { gained = 0; show.toast(`${esc(pl.name)} perd les points de la manche`, 'ko'); break; }
        gained += values[i];
        sfx.win();
        show.toast(`+${values[i]} → ${gained} pts`, 'ok');
        if (target != null && pl.score + gained > target) break;
        if (canStop && i < n - 1) {
          const go = await show.choose({
            title: `${esc(pl.name)} : ${gained} points en jeu`,
            sub: `Prochaine coupure : +${values[i + 1]} points. Une erreur et tu repars avec 0.`,
            options: [{ label: `Je continue (+${values[i + 1]})`, value: true, cls: 'gold' }, { label: `Je m'arrête avec ${gained} pts`, value: false }],
          });
          if (!go) break;
        }
      }
      if (error) { await show.videoError(song); return 0; }
      await round.outro(last);
      round.stop();
      show.tag(null);
      show.lyricsEl.innerHTML = '';
      return gained;
    };

    leader.score += await sing(leader, { canStop: true });
    if (show.quitted) return;
    show.renderScores(players, trailer);
    const need = leader.score - trailer.score + 1;
    await show.message(
      `${esc(trailer.name)}, tu peux revenir ! 👋`,
      `Même chanson, mêmes coupures. Il te faut <b>${need} point${need > 1 ? 's' : ''}</b> pour passer devant ${esc(leader.name)}.`,
      'Je suis prêt·e',
    );
    trailer.score += await sing(trailer, { canStop: false, target: leader.score });
    if (show.quitted) return;
    winner = trailer.score > leader.score ? trailer : leader;
  }
  show.renderScores(players, winner);
  sfx.jingle();
  await show.message(
    `${esc(winner.name)} file en finale ! 🏆`,
    `${players.map((p) => `${esc(p.name)} : ${p.score} pts`).join(' — ')}<br><br>
     La finale : 5 paliers jusqu'à <b>${euros(20000)}</b>, avec de plus en plus de mots à trouver. À chaque palier, tu choisis entre deux chansons.
     Tu peux t'arrêter avant chaque palier. Une erreur et tu repars sans rien.`,
    'En route pour la finale',
  );

  // ---- Finale à paliers
  let gain = 0, k = 0;
  while (k < LADDER.length && !show.quitted) {
    show.renderLadder(winner.name, k, gain);
    const opts = rest.slice(0, 2);
    if (!opts.length) { await show.message('Plus de chansons prêtes !', "Ajoute des paroles dans l'éditeur pour des finales complètes. On s'arrête là."); break; }
    const v = await show.choose({
      title: `Palier ${k + 1} — ${euros(LADDER[k])}`,
      sub: k ? `Tu as ${euros(gain)} en poche.` : 'Choisis ta chanson.',
      options: [
        ...opts.map((s) => ({ label: esc(s.titre), sub: `${esc(s.artiste)} · ${esc(s.theme)}`, value: s.id })),
        ...(k ? [{ label: `🛑 Je m'arrête avec ${euros(gain)}`, value: 'stop', cls: 'ghost' }] : []),
      ],
    });
    if (v === 'stop') break;
    const song = rest.find((s) => s.id === v);
    rest = rest.filter((s) => s.id !== v);
    const res = await show.playSong(song, { tagExtra: euros(LADDER[k]), level: LEVELS.finale[k] });
    if (show.quitted) return;
    if (res.error) continue;
    if (!res.ok) { gain = 0; break; }
    gain = LADDER[k];
    k++;
    if (k === LADDER.length) { sfx.jackpot(); confetti(root); }
  }
  if (show.quitted) return;

  // ---- Bilan + Maestro
  const prev = store.maestro();
  let m;
  if (winner.maestro && prev && prev.name === winner.name) m = { ...prev, cagnotte: prev.cagnotte + gain, victoires: prev.victoires + 1 };
  else m = { name: winner.name, cagnotte: gain, victoires: 1 };
  store.setMaestro(m);
  show.renderLadder(winner.name, k, gain);
  const end = await show.choose({
    title: gain ? `${esc(winner.name)} repart avec ${euros(gain)} ! 💸` : `${esc(winner.name)} repart sans rien… 😢`,
    sub: `👑 Maestro : <b>${esc(m.name)}</b> — ${m.victoires} victoire${m.victoires > 1 ? 's' : ''}, cagnotte <b>${euros(m.cagnotte)}</b>`,
    options: [{ label: 'Nouvelle émission', value: 'again', cls: 'gold' }, { label: 'Accueil', value: 'home' }],
  });
  show.exit();
  if (end === 'again') location.hash = '#/emission';
}

// ---------------------------------------------------------------- Entraînement
export async function runTraining(root, songId, onExit) {
  const show = new Show(root, onExit);
  if (!(await show.init())) return;
  let streak = 0;
  const pick = (id) => {
    const all = allSongs();
    return (id && all.find((s) => s.id === id)) || all[Math.floor(Math.random() * all.length)];
  };
  let song = pick(songId);
  while (song && !show.quitted) {
    show.scoresEl.innerHTML = `<div class="score active"><span class="name">Entraînement</span><span class="pts">🔥 ${streak}</span></div>`;
    const res = await show.playSong(song);
    if (show.quitted) return;
    streak = res.ok ? streak + 1 : 0;
    const v = await show.choose({
      title: res.ok ? 'Parfait ! 🔥' : 'On retente ?',
      sub: `Série : ${streak}`,
      options: [
        { label: 'Une autre au hasard', value: 'rand', cls: 'gold' },
        { label: 'Rejouer celle-ci', value: 'same' },
        { label: 'Accueil', value: 'home', cls: 'ghost' },
      ],
    });
    if (v === 'home') return show.exit();
    if (v === 'rand') {
      const others = allSongs().filter((s) => s.id !== song.id);
      song = others.length ? others[Math.floor(Math.random() * others.length)] : song;
    }
    if (v === 'same') song = pick(song.id);
  }
  if (!song) { await show.message('Aucune chanson prête', "Va dans l'éditeur pour préparer tes chansons."); show.exit(); }
}

function confetti(root) {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ffcc33', '#ff3ea5', '#29e6ff', '#7cff6b', '#ffffff'];
  for (let i = 0; i < 140; i++) {
    const s = document.createElement('i');
    s.style.left = Math.random() * 100 + '%';
    s.style.background = colors[i % colors.length];
    s.style.animationDelay = Math.random() * 1.5 + 's';
    s.style.animationDuration = 2.5 + Math.random() * 2 + 's';
    s.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(s);
  }
  root.appendChild(box);
  setTimeout(() => box.remove(), 6000);
}
