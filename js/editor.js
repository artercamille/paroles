// Éditeur : coller les paroles, synchroniser au son (barre espace), choisir le passage à trouver.
import { allSongs, store } from './store.js';
import { THEMES } from './catalogue.js';
import { parseLyrics, tokenLines, autoPassage, hiddenPositions, isReady, ytId } from './lyrics.js';
import { YTPlayer } from './yt.js';
import { esc } from './round.js';

const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

export function runEditor(root, initialId) {
  let selected = initialId || null;
  let tab = 'paroles';
  let player = null;
  let sync = null; // { taps: [] }
  let pick = null; // premier mot cliqué pour le passage

  root.innerHTML = `
    <div class="editor">
      <aside class="ed-list">
        <div class="ed-top">
          <a class="btn ghost small" href="#/">← Accueil</a>
          <h1>Mes chansons</h1>
          <div class="ed-progress"></div>
          <div class="row">
            <button class="btn small add">+ Ajouter</button>
            <button class="btn small ghost exp">⬇ Exporter</button>
            <label class="btn small ghost imp">⬆ Importer<input type="file" accept=".json,application/json" hidden></label>
          </div>
        </div>
        <div class="ed-items"></div>
      </aside>
      <main class="ed-main"></main>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const itemsEl = $('.ed-items');
  const mainEl = $('.ed-main');

  const song = () => allSongs().find((s) => s.id === selected);
  const data = () => store.getSong(selected);

  function renderList() {
    const songs = allSongs();
    const ready = songs.filter((s) => s.ready).length;
    $('.ed-progress').innerHTML = `<div class="bar"><i style="width:${(ready / songs.length) * 100}%"></i></div><span>${ready}/${songs.length} prêtes</span>`;
    const groups = {};
    songs.forEach((s) => (groups[s.theme] ||= []).push(s));
    itemsEl.innerHTML = Object.entries(groups).map(([th, list]) => `
      <div class="ed-group"><h3>${esc(th)}</h3>
        ${list.map((s) => {
          const d = s.data;
          const n = parseLyrics(d.lyrics || '').length;
          const st = [n > 0, n > 0 && Array.isArray(d.times) && d.times.length === n, !!d.passage];
          return `<button class="ed-item ${s.id === selected ? 'sel' : ''} ${s.ready ? 'ready' : ''}" data-id="${s.id}">
            <span class="t">${esc(s.titre)}</span><span class="a">${esc(s.artiste)}</span>
            <span class="dots">${['Paroles', 'Synchro', 'Passage'].map((l, i) => `<i class="${st[i] ? 'on' : ''}" title="${l}"></i>`).join('')}</span>
          </button>`;
        }).join('')}
      </div>`).join('');
    itemsEl.querySelectorAll('.ed-item').forEach((b) => (b.onclick = () => select(b.dataset.id)));
  }

  async function select(id) {
    selected = id;
    sync = null;
    pick = null;
    const d = store.getSong(id);
    tab = !d.lyrics ? 'paroles' : !(isReadyTimes(d)) ? 'synchro' : !d.passage ? 'passage' : 'tester';
    history.replaceState(null, '', `#/editeur/${id}`);
    renderList();
    await renderMain();
  }

  const isReadyTimes = (d) => { const n = parseLyrics(d.lyrics || '').length; return n > 0 && Array.isArray(d.times) && d.times.length === n; };

  async function renderMain() {
    const s = song();
    if (!s) {
      mainEl.innerHTML = `<div class="ed-empty"><h2>Choisis une chanson à gauche</h2>
        <p>Pour chaque chanson : <b>1.</b> colle les paroles, <b>2.</b> tape la synchro en rythme, <b>3.</b> choisis le passage à trouver. 10 secondes de collage, 3 minutes d'écoute.</p></div>`;
      return;
    }
    const custom = store.custom().some((c) => c.id === s.id);
    mainEl.innerHTML = `
      <div class="ed-head">
        <div><h2>${esc(s.titre)}</h2><p>${esc(s.artiste)} · ${esc(s.theme)}${s.annee ? ' · ' + s.annee : ''}</p></div>
        <label class="yt-field">Lien YouTube <input class="yt" value="https://youtu.be/${esc(s.yt)}"></label>
        ${custom ? '<button class="btn small ghost del">Supprimer</button>' : ''}
      </div>
      <div class="ed-video"><div class="ytp"></div></div>
      <nav class="tabs">
        ${[['paroles', '1. Paroles'], ['synchro', '2. Synchro'], ['passage', '3. Passage à trouver'], ['tester', '4. Tester']]
          .map(([k, l]) => `<button class="tab ${tab === k ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}
      </nav>
      <section class="tab-body"></section>`;
    mainEl.querySelectorAll('.tab').forEach((b) => (b.onclick = () => setTab(b.dataset.k)));
    mainEl.querySelector('.yt').onchange = (e) => {
      const id = ytId(e.target.value);
      if (!id) { alert('Lien YouTube non reconnu'); return; }
      store.saveSong(selected, { yt: id });
      player && player.cue(id);
    };
    const del = mainEl.querySelector('.del');
    if (del) del.onclick = () => { if (confirm('Supprimer cette chanson ?')) { store.removeCustom(selected); selected = null; renderList(); renderMain(); } };

    if (player) player.destroy();
    player = new YTPlayer(mainEl.querySelector('.ytp'), { controls: 1 });
    try { await player.init(); player.cue(s.yt); }
    catch { mainEl.querySelector('.ed-video').innerHTML = '<p class="warn">YouTube injoignable.</p>'; }
    renderTab();
  }

  function setTab(k) {
    tab = k;
    sync = null;
    pick = null;
    mainEl.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
    renderTab();
  }

  function renderTab() {
    const body = mainEl.querySelector('.tab-body');
    const d = data();
    const lines = parseLyrics(d.lyrics || '');

    if (tab === 'paroles') {
      body.innerHTML = `
        <p class="help">Colle les paroles ici (une ligne = une phrase chantée). Les lignes <code>[Refrain]</code>, <code>[Couplet 1]</code>… sont ignorées.
        Les mots entre parenthèses (backs, « ouh », « han ») ne seront jamais à trouver.</p>
        <textarea class="lyr" placeholder="Colle les paroles…">${esc(d.lyrics || '')}</textarea>
        <div class="row"><button class="btn gold save">Enregistrer</button><span class="info">${lines.length} lignes</span></div>`;
      const ta = body.querySelector('.lyr');
      ta.oninput = () => (body.querySelector('.info').textContent = `${parseLyrics(ta.value).length} lignes`);
      body.querySelector('.save').onclick = () => {
        const n = parseLyrics(ta.value).length;
        const patch = { lyrics: ta.value };
        if (!Array.isArray(d.times) || d.times.length !== n) { patch.times = null; patch.passage = null; }
        else if (d.passage && !hiddenPositions(tokenLines(ta.value), d.passage).length) patch.passage = null;
        store.saveSong(selected, patch);
        renderList();
        setTab(isReadyTimes(store.getSong(selected)) ? (store.getSong(selected).passage ? 'tester' : 'passage') : 'synchro');
      };
      return;
    }

    if (!lines.length) { body.innerHTML = '<p class="help">Commence par coller les paroles (onglet 1).</p>'; return; }

    if (tab === 'synchro') {
      const times = isReadyTimes(d) ? d.times : null;
      const taps = sync ? sync.taps : [];
      const i = taps.length;
      body.innerHTML = `
        <p class="help">Lance la synchro puis appuie sur <kbd>Espace</kbd> pile quand chaque ligne <b>commence</b> à être chantée.
        <kbd>⌫</kbd> annule la dernière. Pas grave si c'est un peu approximatif, tu peux ajuster ligne par ligne ensuite.</p>
        <div class="sync-box ${sync ? 'live' : ''}">
          ${sync ? `
            <div class="sync-count">${i}/${lines.length}</div>
            <div class="sync-prev">${esc(lines[i - 1] || '')}</div>
            <div class="sync-now">${esc(lines[i] || '✔ Terminé')}</div>
            <div class="sync-next">${esc(lines[i + 1] || '')}</div>
            <button class="btn tap">TAP (Espace)</button>`
          : `<button class="btn gold go">▶ ${times ? 'Refaire la synchro' : 'Démarrer la synchro'}</button>`}
        </div>
        ${times && !sync ? `<h3>Ajustements</h3><div class="times">${lines.map((l, k) => `
          <div class="trow" data-k="${k}"><span class="tt">${fmt(times[k])}</span>
            <button class="btn tiny m">−0,2</button><button class="btn tiny p">+0,2</button><button class="btn tiny pl">▶</button>
            <span class="tl">${esc(l)}</span></div>`).join('')}</div>` : ''}`;
      const go = body.querySelector('.go');
      if (go) go.onclick = () => { sync = { taps: [] }; player.seek(0); player.play(); renderTab(); };
      const tapBtn = body.querySelector('.tap');
      if (tapBtn) tapBtn.onclick = () => tap();
      body.querySelectorAll('.trow').forEach((r) => {
        const k = +r.dataset.k;
        const nudge = (dt) => { const t = [...store.getSong(selected).times]; t[k] = Math.max(0, +(t[k] + dt).toFixed(2)); store.saveSong(selected, { times: t }); r.querySelector('.tt').textContent = fmt(t[k]); };
        r.querySelector('.m').onclick = () => nudge(-0.2);
        r.querySelector('.p').onclick = () => nudge(0.2);
        r.querySelector('.pl').onclick = () => { player.seek(Math.max(0, store.getSong(selected).times[k] - 1.5)); player.play(); };
      });
      return;
    }

    const tl = tokenLines(d.lyrics);
    if (tab === 'passage') {
      const p = d.passage;
      const hid = new Set(hiddenPositions(tl, p).map(([l, w]) => `${l}:${w}`));
      body.innerHTML = `
        <p class="help">Clique sur le <b>premier</b> mot puis sur le <b>dernier</b> mot du passage à trouver (une ou deux lignes).
        La musique se coupera juste avant cette ligne. Pas d'idée ? 🎲</p>
        <div class="row"><button class="btn small auto">🎲 Passage auto</button>
          <span class="info">${p ? `${hid.size} mot${hid.size > 1 ? 's' : ''} à trouver` : 'Aucun passage choisi'}${pick ? ' — clique le dernier mot' : ''}</span></div>
        <div class="pick-lines">${tl.map((toks, l) => `<div class="pl-line">${toks.map((t, w) =>
          `<span class="pw ${t.playable ? 'can' : 'no'} ${hid.has(`${l}:${w}`) ? 'hid' : ''} ${pick && pick[0] === l && pick[1] === w ? 'anchor' : ''}" data-l="${l}" data-w="${w}">${esc(t.text)}</span>`).join(' ')}</div>`).join('')}</div>`;
      body.querySelector('.auto').onclick = () => { store.saveSong(selected, { passage: autoPassage(tl) }); pick = null; renderList(); renderTab(); };
      body.querySelectorAll('.pw.can').forEach((el) => (el.onclick = () => {
        const pos = [+el.dataset.l, +el.dataset.w];
        if (!pick) { pick = pos; renderTab(); return; }
        let a = pick, b = pos;
        if (b[0] < a[0] || (b[0] === a[0] && b[1] < a[1])) [a, b] = [b, a];
        if (b[0] - a[0] > 1) { alert('Maximum deux lignes, sinon c\'est inhumain 😅'); pick = null; renderTab(); return; }
        store.saveSong(selected, { passage: { s: a, e: b } });
        pick = null;
        renderList();
        renderTab();
      }));
      const h = body.querySelector('.hid');
      h && h.scrollIntoView({ block: 'center' });
      return;
    }

    if (tab === 'tester') {
      const ok = isReady(d);
      body.innerHTML = `
        <ul class="check">
          <li class="${lines.length ? 'on' : ''}">Paroles collées (${lines.length} lignes)</li>
          <li class="${isReadyTimes(d) ? 'on' : ''}">Synchro faite</li>
          <li class="${d.passage ? 'on' : ''}">Passage à trouver choisi</li>
        </ul>
        <div class="row">
          <button class="btn ghost listen" ${d.passage && isReadyTimes(d) ? '' : 'disabled'}>▶ Écouter jusqu'à la coupure</button>
          <a class="btn gold ${ok ? '' : 'disabled'}" href="${ok ? `#/entrainement/${selected}` : '#'}">🎤 Tester dans le jeu</a>
        </div>`;
      const ls = body.querySelector('.listen');
      ls.onclick = () => {
        const l = d.passage.s[0];
        player.seek(Math.max(0, d.times[Math.max(0, l - 2)] - 1));
        player.play();
      };
    }
  }

  function tap() {
    if (!sync || !player) return;
    const n = parseLyrics(data().lyrics || '').length;
    if (sync.taps.length >= n) return;
    sync.taps.push(+player.time().toFixed(2));
    if (sync.taps.length === n) {
      const t = sync.taps;
      for (let k = 1; k < t.length; k++) if (t[k] < t[k - 1]) t[k] = t[k - 1];
      const d = data();
      const patch = { times: t };
      if (d.passage && !hiddenPositions(tokenLines(d.lyrics), d.passage).length) patch.passage = null;
      store.saveSong(selected, patch);
      sync = null;
      player.pause();
      renderList();
      setTab(store.getSong(selected).passage ? 'tester' : 'passage');
      return;
    }
    renderTab();
  }

  const onKey = (e) => {
    if (!sync || tab !== 'synchro') return;
    if (e.code === 'Space') { e.preventDefault(); tap(); }
    if (e.code === 'Backspace') { e.preventDefault(); sync.taps.pop(); renderTab(); }
  };
  document.addEventListener('keydown', onKey);

  // Ajout d'une chanson perso
  $('.add').onclick = () => {
    const themes = [...new Set([...THEMES, ...store.custom().map((c) => c.theme)])];
    const dlg = document.createElement('div');
    dlg.className = 'modal';
    dlg.innerHTML = `<form class="card">
      <h2>Ajouter une chanson</h2>
      <label>Titre <input name="titre" required></label>
      <label>Artiste <input name="artiste" required></label>
      <label>Année <input name="annee" type="number" min="1980" max="2030"></label>
      <label>Thème <input name="theme" list="themes" required placeholder="Choisis ou invente un thème"></label>
      <datalist id="themes">${themes.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      <label>Lien YouTube <input name="yt" required placeholder="https://www.youtube.com/watch?v=…"></label>
      <div class="row"><button class="btn gold">Ajouter</button><button type="button" class="btn ghost cancel">Annuler</button></div>
    </form>`;
    root.appendChild(dlg);
    dlg.querySelector('.cancel').onclick = () => dlg.remove();
    dlg.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const id = ytId(f.yt);
      if (!id) { alert('Lien YouTube non reconnu'); return; }
      const sid = 'perso-' + Date.now().toString(36);
      store.addCustom({ id: sid, titre: f.titre.trim(), artiste: f.artiste.trim(), annee: +f.annee || null, theme: f.theme.trim(), yt: id });
      dlg.remove();
      select(sid);
    };
  };

  $('.exp').onclick = () => {
    const blob = new Blob([JSON.stringify(store.exportAll(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ma-bibliotheque-barres-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('.imp input').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { store.importAll(JSON.parse(await f.text())); renderList(); renderMain(); alert('Bibliothèque importée ✔'); }
    catch (err) { alert('Import impossible : ' + err.message); }
    e.target.value = '';
  };

  renderList();
  if (selected) select(selected); else renderMain();

  return () => {
    document.removeEventListener('keydown', onKey);
    player && player.destroy();
  };
}
