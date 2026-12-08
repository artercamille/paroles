// Tests de la logique de paroles (texte inventé pour les tests).
import assert from 'node:assert/strict';
import { parseLyrics, tokenize, norm, grade, autoPassage, autoMulti, hiddenPositions, tokenLines, isReady, ytId } from '../js/lyrics.js';

const raw = `[Couplet 1]
On roule la nuit sur l'autoroute du sud (ouais, ouais)
Le moteur chante et la ville s'endort
[Refrain]
J'ai mis le son à fond dans la Clio
Peut-être qu'on rentrera demain matin
(x2)
Les étoiles brillent au-dessus du port
Mon cœur bat fort comme un tambour
On compte les heures jusqu'au lever du jour
Rien ne peut nous arrêter ce soir
Tout le quartier connaît notre histoire
On laisse une trace sur le trottoir`;

const lines = parseLyrics(raw);
assert.equal(lines.length, 10, 'sections et (x2) ignorées');
const t = tokenize(lines[0]);
assert.deepEqual(t.filter((x) => !x.playable).map((x) => x.text), ['(ouais,', 'ouais)'], 'parenthèses non jouables');

assert.equal(norm("Peut-être qu'on"), 'peut etre quon');
assert.equal(norm('CŒUR'), 'coeur');

// correction
const exp = ['Mon', 'cœur', 'bat', 'fort', 'comme', 'un', 'tambour'];
assert.ok(grade(exp, 'mon coeur bat fort comme un tambour').ok, 'accents/majuscules ignorés');
assert.ok(grade(exp, 'Mon cœur bat fort comme un tambours').ok, 'petite faute tolérée sur mot long');
let g = grade(exp, 'mon coeur bat fort comme tambour');
assert.ok(!g.ok); assert.deepEqual(g.words, [true, true, true, true, true, false, true], 'mot oublié repéré, alignement conservé');
g = grade(exp, 'mon coeur bat très fort comme un tambour');
assert.ok(!g.ok && g.extra === 1, 'mot en trop');
g = grade(['jusqu\'au', 'lever', 'du', 'jour'], 'jusquau lever du jour');
assert.ok(g.ok, 'apostrophe');
g = grade(['Peut-être', "qu'on"], 'peut etre qu on');
assert.ok(!g.ok, '"qu on" ≠ "quon" (strict)');
assert.ok(grade(['Peut-être', "qu'on"], "peut-être qu'on").ok);
assert.ok(!grade(['bat'], 'bas').ok, 'mot court : pas de tolérance');

// passages
const tl = tokenLines(raw);
for (let i = 0; i < 30; i++) {
  const p = autoPassage(tl);
  const h = hiddenPositions(tl, p);
  assert.ok(h.length >= 3 && h.length <= 12, 'passage auto de taille raisonnable');
  assert.ok(p.s[0] >= 2, 'pas au tout début');
}
const multi = autoMulti(tl, 4);
assert.ok(multi.length >= 3, 'au moins 3 coupures pour la même chanson');
for (let i = 1; i < multi.length; i++) assert.ok(multi[i].s[0] > multi[i - 1].s[0] + 1, 'coupures espacées et croissantes');

// prêt ?
assert.ok(!isReady({ lyrics: raw }));
assert.ok(isReady({ lyrics: raw, times: lines.map((_, i) => i * 3), passage: autoPassage(tl) }));

assert.equal(ytId('https://www.youtube.com/watch?v=2bjk26RwjyU&t=3'), '2bjk26RwjyU');
assert.equal(ytId('https://youtu.be/-CVn3-3g_BI'), '-CVn3-3g_BI');
assert.equal(ytId('nimporte quoi'), null);

console.log('✔ tous les tests passent');
