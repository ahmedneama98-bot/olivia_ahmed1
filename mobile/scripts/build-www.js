// Builds mobile/www: copies the SHARED desktop data/logic modules (../js) plus the mobile shell (src/). Nothing is duplicated in git.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..'), src = path.join(__dirname, '..', 'src'), out = path.join(__dirname, '..', 'www');
const SHARED = ['core', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'catalog-seed', 'p7', 'p8', 'reset', 'supa', 'supa-sync'];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
SHARED.forEach(f => fs.copyFileSync(path.join(root, 'js', f + '.js'), path.join(out, 'js', f + '.js')));
fs.readdirSync(src).forEach(f => fs.copyFileSync(path.join(src, f), path.join(out, f)));
console.log('mobile/www built:', fs.readdirSync(out).length, 'entries,', SHARED.length, 'shared modules');
