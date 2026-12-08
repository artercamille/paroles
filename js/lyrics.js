// Découpage des paroles, choix des passages à trouver et correction des réponses.

export function parseLyrics(raw = '') {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l && !/^\[.*\]$/.test(l) && !/^\(?\s*(x\s*\d+|\d+\s*x)\s*\)?$/i.test(l));
}

// Normalisation tolérante : minuscules, sans accents, sans apostrophes ni ponctuation.
export function norm(s = '') {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`´]/g, '')
    .replace(/[-–—_/]/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function atoms(s) {
  return norm(s).split(' ').filter(Boolean);
}

// Un mot entre parenthèses (backs, « ouh », « han »…) n'est jamais à trouver.
export function tokenize(line) {
  const out = [];
  let depth = 0;
  for (const raw of line.split(' ')) {
    if (!raw) continue;
    const inside = depth > 0 || raw.startsWith('(') || raw.startsWith('[');
    for (const ch of raw) {
      if (ch === '(' || ch === '[') depth++;
      else if ((ch === ')' || ch === ']') && depth > 0) depth--;
    }
    out.push({ text: raw, playable: !inside && norm(raw).length > 0 });
  }
  return out;
}

export const tokenLines = (raw) => parseLyrics(raw).map(tokenize);

const playableIdx = (toks) => toks.map((t, i) => (t.playable ? i : -1)).filter((i) => i >= 0);

// Passage = { s: [ligne, mot], e: [ligne, mot] } (bornes incluses)
export function hiddenPositions(lines, p) {
  const out = [];
  if (!p) return out;
  for (let l = p.s[0]; l <= p.e[0]; l++) {
    const toks = lines[l] || [];
    const a = l === p.s[0] ? p.s[1] : 0;
    const b = l === p.e[0] ? p.e[1] : toks.length - 1;
    for (let w = a; w <= b; w++) if (toks[w]?.playable) out.push([l, w]);
  }
  return out;
}

function linePassage(lines, l) {
  const idx = playableIdx(lines[l]);
  return { s: [l, idx[0]], e: [l, idx[idx.length - 1]] };
}

// Niveaux de difficulté : nombre de mots à trouver et nombre de lignes.
export const LEVELS = {
  // ear = secondes à chanter en mode oreille (chanson sans paroles collées)
  normal: { min: 4, max: 9, span: 1, ear: 8 },
  finale: [
    { min: 3, max: 6, span: 1, ear: 5 },
    { min: 4, max: 8, span: 1, ear: 7 },
    { min: 5, max: 10, span: 1, ear: 9 },
    { min: 7, max: 14, span: 2, ear: 12 },
    { min: 9, max: 18, span: 2, ear: 15 },
  ],
};

// Passage tiré au hasard à chaque partie : une (ou deux) lignes entières, après l'intro.
export function autoPassage(lines, level = LEVELS.normal, rnd = Math.random) {
  const n = lines.length;
  if (!n) return null;
  const count = (l) => playableIdx(lines[l] || []).length;
  const from = Math.max(2, Math.floor(n * 0.2));
  const tries = [
    level,
    { ...level, min: Math.max(1, level.min - 2), max: level.max + 4 },
    { ...level, span: 1, min: 3, max: 99 },
    { span: 1, min: 1, max: 99 },
  ];
  for (const { min, max, span } of tries) {
    const cands = [];
    for (let l = from; l + span - 1 < n; l++) {
      if (span === 2 && (!count(l) || !count(l + 1))) continue;
      const c = span === 2 ? count(l) + count(l + 1) : count(l);
      if (c >= min && c <= max) cands.push(l);
    }
    if (!cands.length) continue;
    const l = cands[Math.floor(rnd() * cands.length)];
    const a = playableIdx(lines[l]);
    const b = playableIdx(lines[l + span - 1]);
    return { s: [l, a[0]], e: [l + span - 1, b[b.length - 1]] };
  }
  return null;
}

// Passages pour « La même chanson » : k lignes de plus en plus loin dans le morceau.
export function autoMulti(lines, k = 4, rnd = Math.random) {
  const n = lines.length;
  const ok = (l) => playableIdx(lines[l] || []).length >= 3;
  const out = [];
  let prev = Math.max(1, Math.floor(n * 0.12)) - 2;
  for (let j = 0; j < k; j++) {
    const jitter = Math.round((rnd() - 0.5) * 4);
    const target = Math.floor(n * (0.25 + (0.5 * j) / Math.max(1, k - 1))) + jitter;
    let pick = -1;
    for (let d = 0; d < n && pick < 0; d++) {
      for (const l of [target + d, target - d]) {
        if (l > prev + 1 && l < n && ok(l)) { pick = l; break; }
      }
    }
    if (pick < 0) break;
    out.push(linePassage(lines, pick));
    prev = pick;
  }
  return out;
}

function lev(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

// Petite faute de frappe tolérée sur les mots longs (on chante, on n'écrit pas une dictée).
const close = (a, b) => a === b || (a.length >= 5 && Math.abs(a.length - b.length) <= 1 && lev(a, b) <= 1);

// Correction : alignement (LCS) entre les mots attendus et ce qui a été tapé.
export function grade(expectedWords, typed) {
  const exp = [];
  expectedWords.forEach((w, wi) => atoms(w).forEach((a) => exp.push({ a, wi, m: false })));
  const ty = atoms(typed);
  const n = exp.length, m = ty.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = close(exp[i].a, ty[j]) ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0, j = 0, matched = 0;
  while (i < n && j < m) {
    if (close(exp[i].a, ty[j]) && dp[i][j] === 1 + dp[i + 1][j + 1]) { exp[i].m = true; matched++; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const words = expectedWords.map((_, wi) => exp.filter((e) => e.wi === wi).every((e) => e.m));
  const extra = m - matched;
  return { words, extra, ok: words.every(Boolean) && extra === 0 };
}

// Synchro valable : un temps par ligne, dans l'ordre, et qui s'étale vraiment sur la chanson
// (une synchro tapée alors que la musique ne tournait pas donne que des 0 → refusée).
export function timesOk(d = {}) {
  const n = parseLyrics(d.lyrics || '').length;
  const t = d.times;
  if (!n || !Array.isArray(t) || t.length !== n || !t.every(Number.isFinite)) return false;
  for (let i = 1; i < n; i++) if (t[i] < t[i - 1]) return false;
  return n < 4 || t[n - 1] - t[0] >= 10;
}

export function isReady(d = {}) {
  return timesOk(d);
}

// Page de recherche de paroles pour la chanson (tu copies-colles toi-même).
export const lyricsSearchUrl = (s) => `https://genius.com/search?q=${encodeURIComponent(`${s.artiste} ${s.titre}`)}`;

export function ytId(s = '') {
  s = s.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}
