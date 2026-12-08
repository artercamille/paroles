// Une chanson jouée sur le plateau : karaoké synchronisé, coupure de la musique,
// saisie des paroles, révélation mot par mot.
import { tokenLines, hiddenPositions, grade } from './lyrics.js';
import { sfx } from './sound.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CUT_BEFORE = 0.3; // la musique se coupe un poil avant la ligne à trouver

export class Round {
  constructor({ player, song, passages, lyricsEl, inputEl }) {
    this.player = player;
    this.song = song;
    this.lines = tokenLines(song.data.lyrics);
    this.times = song.data.times;
    this.passages = passages;
    this.lyricsEl = lyricsEl;
    this.inputEl = inputEl;
    this.hidden = new Map();
    passages.forEach((p, i) =>
      hiddenPositions(this.lines, p).forEach(([l, w]) => this.hidden.set(`${l}:${w}`, { pass: i, revealed: false, typed: '', status: null })),
    );
    this.cur = -1;
    this.focus = null;
    this.timer = null;
    this.stopAt = null;
    this.endAt = null;
    this.waiters = [];
    player.onError = (code) => { this.error = code; this.flush('error'); };
  }

  flush(v) { const w = this.waiters; this.waiters = []; w.forEach((r) => r(v)); }

  tokenHtml(l, w, tok) {
    const h = this.hidden.get(`${l}:${w}`);
    if (!h) return `<span class="w">${esc(tok.text)}</span>`;
    if (h.revealed) return `<span class="w ${h.status}">${esc(tok.text)}</span>`;
    return `<span class="blank${h.typed ? ' typed' : ''}">${h.typed ? esc(h.typed) : '&nbsp;'}</span>`;
  }

  render() {
    const L = this.lines;
    let from, to, a, b;
    if (this.focus != null) {
      const p = this.passages[this.focus];
      from = Math.max(0, p.s[0] - 1); to = p.e[0]; a = p.s[0]; b = p.e[0];
    } else {
      const c = this.cur;
      if (c < 0) { this.lyricsEl.innerHTML = '<div class="ly-wait">♪ ♪ ♪</div>'; return; }
      from = Math.max(0, c - 1); to = Math.min(L.length - 1, c + 1); a = b = c;
    }
    let html = '';
    for (let l = from; l <= to; l++) {
      const cls = l < a ? 'past' : l > b ? 'next' : 'now';
      html += `<div class="ly-line ${cls}">${L[l].map((t, w) => this.tokenHtml(l, w, t)).join(' ')}</div>`;
    }
    this.lyricsEl.innerHTML = html;
  }

  start(fromLine = 0) {
    const t0 = Math.max(0, (this.times[fromLine] ?? 0) - 1.5);
    this.player.setVolume(100);
    this.player.load(this.song.yt, t0);
    this.t0 = t0;
    this.syncing = true;
    this.loaded = Date.now();
    this.render();
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 50);
  }

  tick() {
    const t = this.player.time();
    if (this.syncing) {
      // juste après un chargement, l'API peut encore renvoyer l'ancien temps
      if ((t < this.t0 - 1 || t > this.t0 + 6) && Date.now() - this.loaded < 4000) return;
      this.syncing = false;
    }
    let c = -1;
    for (let i = 0; i < this.times.length; i++) { if (this.times[i] <= t + 0.15) c = i; else break; }
    if (c !== this.cur) { this.cur = c; if (this.focus == null) this.render(); }
    if (this.stopAt != null && t >= this.stopAt) {
      this.stopAt = null;
      this.player.pause();
      this.flush('stop');
    }
    if (this.endAt != null && t >= this.endAt) {
      this.endAt = null;
      this.fadeOut().then(() => this.flush('end'));
    }
  }

  wait() { return new Promise((r) => this.waiters.push(r)); }

  // Joue jusqu'à la coupure du passage i.
  playTo(i) {
    if (this.error) return Promise.resolve('error');
    this.stopAt = this.times[this.passages[i].s[0]] - CUT_BEFORE;
    return this.wait();
  }

  // Reprend la musique et la laisse tourner un peu après le passage i, puis fondu.
  outro(i) {
    const p = this.passages[i];
    const last = this.lines.length - 1;
    const l = Math.min(p.e[0] + 2, last);
    this.endAt = l >= last ? this.times[last] + 5 : this.times[l] + 0.2;
    this.resume();
    if (this.error) return Promise.resolve('error');
    return this.wait();
  }

  resume() {
    this.focus = null;
    this.render();
    this.player.play();
  }

  async fadeOut() {
    for (let v = 100; v >= 0; v -= 10) { this.player.setVolume(v); await sleep(110); }
    this.player.pause();
    this.player.setVolume(100);
  }

  keysOf(i) { return [...this.hidden.entries()].filter(([, h]) => h.pass === i).map(([k]) => k); }

  ask(i, { label = 'Je bloque les paroles' } = {}) {
    this.focus = i;
    this.render();
    const keys = this.keysOf(i);
    const expected = keys.map((k) => { const [l, w] = k.split(':').map(Number); return this.lines[l][w].text; });
    return new Promise((resolve) => {
      this.inputEl.innerHTML = `
        <div class="answer">
          <div class="count">${expected.length} mot${expected.length > 1 ? 's' : ''} à trouver</div>
          <input type="text" autocomplete="off" spellcheck="false" placeholder="Chante… puis tape les paroles manquantes" />
          <button class="btn gold">🔒 ${esc(label)}</button>
        </div>`;
      const input = this.inputEl.querySelector('input');
      const btn = this.inputEl.querySelector('button');
      setTimeout(() => input.focus(), 50);
      input.oninput = () => {
        const parts = input.value.trim().split(/\s+/).filter(Boolean);
        keys.forEach((k, j) => {
          this.hidden.get(k).typed = j === keys.length - 1 ? parts.slice(j).join(' ') : parts[j] || '';
        });
        this.render();
      };
      const submit = async () => {
        if (!input.value.trim()) { input.focus(); return; }
        input.disabled = btn.disabled = true;
        sfx.lock();
        await sleep(700);
        const g = grade(expected, input.value);
        for (let j = 0; j < keys.length; j++) {
          const h = this.hidden.get(keys[j]);
          h.revealed = true;
          h.status = g.words[j] ? 'ok' : 'ko';
          g.words[j] ? sfx.wordOk() : sfx.wordKo();
          this.render();
          await sleep(420);
        }
        resolve({ ok: g.ok, extra: g.extra, typed: input.value });
      };
      btn.onclick = submit;
      input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    });
  }

  forceOk(i) {
    this.keysOf(i).forEach((k) => (this.hidden.get(k).status = 'ok'));
    this.render();
  }

  stop() {
    clearInterval(this.timer);
    this.stopAt = this.endAt = null;
    this.player.onError = null;
    this.player.pause();
    this.flush('abort');
  }
}

export const YT_ERRORS = {
  2: 'Lien YouTube invalide.',
  5: 'Lecture impossible dans ce navigateur.',
  100: 'Vidéo supprimée ou privée.',
  101: "L'auteur bloque la lecture de cette vidéo hors de YouTube.",
  150: "L'auteur bloque la lecture de cette vidéo hors de YouTube.",
  153: 'YouTube refuse la lecture : ouvre le jeu via un serveur (GitHub Pages ou npx serve), pas en double-cliquant le fichier.',
};
