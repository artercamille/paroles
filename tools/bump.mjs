// Ajoute ?v=<version> à tous les imports et au CSS pour que le navigateur
// prenne la nouvelle version après chaque mise à jour (sinon GitHub Pages sert l'ancienne en cache).
// Usage : npm run bump
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const v = Date.now().toString(36);
const files = ['index.html', ...readdirSync('js').map((f) => `js/${f}`)];
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  const out = s
    .replace(/(from\s+'\.\/[\w-]+\.js)(\?v=\w+)?'/g, `$1?v=${v}'`)
    .replace(/(import\('\.\/[\w-]+\.js)(\?v=\w+)?'\)/g, `$1?v=${v}')`)
    .replace(/(src="js\/app\.js)(\?v=\w+)?"/, `$1?v=${v}"`)
    .replace(/(href="css\/style\.css)(\?v=\w+)?"/, `$1?v=${v}"`);
  if (out !== s) writeFileSync(f, out);
}
writeFileSync('version.json', JSON.stringify({ v }) + '\n');
console.log('version', v);
