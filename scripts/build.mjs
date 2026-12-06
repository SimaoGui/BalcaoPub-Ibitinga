// Gera o cardápio (Brasa v2) como um único dist/index.html (CSS, fontes, dados e JS embutidos).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const r = (p) => readFileSync(path.join(root, p), 'utf8');
mkdirSync(path.join(root, 'build'), { recursive: true });
mkdirSync(path.join(root, 'dist'), { recursive: true });

execFileSync(process.execPath, [path.join(root, 'node_modules/@tailwindcss/cli/dist/index.mjs'), '-i', 'src/input.css', '-o', 'build/tw.css', '--minify'], { cwd: root, stdio: 'inherit' });
const css = r('build/tw.css');

const font = (family, weight, file) => {
  const b64 = readFileSync(path.join(root, 'node_modules', file)).toString('base64');
  return `@font-face{font-family:'${family}';font-style:normal;font-display:swap;font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2')}`;
};
const THEMES = [
  {
    id: 'brasa-remaster', look: 'remaster', theme: 'brasa-remaster', scheme: 'dark', name: 'Balcão Pub', title: 'Balcão Pub · Cardápio', out: 'index.html', color: '#f2842f',
    fonts: [
      ['Alfa Slab One', 400, '@fontsource/alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff2'],
      ['Libre Franklin', '100 900', '@fontsource-variable/libre-franklin/files/libre-franklin-latin-wght-normal.woff2'],
      ['Caveat', '400 700', '@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2'],
    ],
  },
];

const MENU = require(path.join(root, 'src/data.js'));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const js = (p) => r(p).replace(/<\/script/gi, '<\\/script');
const tpl = r('src/template.html');

for (const t of THEMES) {
  const map = {
    PROTO: t.id, LOOK: t.look, COLOR_SCHEME: t.scheme, TITLE: esc(t.title), THEME_COLOR: t.color, TAGLINE: esc(MENU.store.tagline),
    FONT_FACES: t.fonts.map((f) => font(...f)).join(''), CSS: css, THEME_CSS: r(`themes/${t.theme}.css`),
    DATA_JS: js('src/data.js'), CORE_JS: js('src/core.js'), APP_JS: js('src/app.js'),
  };
  const withParts = tpl.replace('{{HEADER}}', r(`src/partials/${t.look}-header.html`)).replace('{{FEATURED_HEAD}}', r(`src/partials/${t.look}-featured-head.html`));
  const html = withParts.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => (k in map ? map[k] : m));
  if (/\{\{[A-Z_]+\}\}/.test(html)) throw new Error('placeholder sem valor em ' + t.out);
  writeFileSync(path.join(root, 'dist', t.out), html);
  console.log(`${t.out}: ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
}
