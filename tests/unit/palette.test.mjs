// Contraste da paleta (A11Y02), calculado pela fórmula da WCAG 2.x.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function tokens(file, prefix = 't') {
  const css = readFileSync(new URL(`../../themes/${file}`, import.meta.url), 'utf8');
  const out = {};
  for (const m of css.matchAll(new RegExp(`--${prefix}-([a-z0-9-]+):\\s*(#[0-9a-fA-F]{6})\\s*;`, 'g'))) out[m[1]] = m[2];
  return out;
}
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

for (const [name, file] of [['Brasa v2', 'brasa-remaster.css']]) {
  describe(`paleta ${name}`, () => {
    const t = tokens(file);
    const grounds = ['bg', 'surface', 'raised'];
    const check = (fg, min, bgs = grounds) => {
      for (const bg of bgs) {
        assert.ok(t[fg] && t[bg], `token ausente: ${fg} ou ${bg}`);
        const r = ratio(t[fg], t[bg]);
        assert.ok(r >= min, `${fg} sobre ${bg}: ${r.toFixed(2)} < ${min}`);
      }
    };
    test('texto principal ≥ 7:1 (AAA)', () => check('ink', 7));
    test('texto secundário ≥ 4,5:1', () => check('muted', 4.5));
    test('preço ≥ 4,5:1', () => check('price', 4.5));
    test('texto sobre o botão principal ≥ 4,5:1', () => check('on-accent', 4.5, ['accent']));
    test('botão principal se destaca do fundo ≥ 3:1', () => check('accent', 3));
    test('anel de foco ≥ 3:1', () => check('focus', 3));
    test('borda de campo ≥ 3:1', () => check('line-strong', 3));
    test('erro ≥ 4,5:1', () => check('danger', 4.5));
    test('status aberto ≥ 4,5:1', () => check('ok', 4.5));
    test('selo de promoção ≥ 4,5:1', () => check('on-promo', 4.5, ['promo']));
  });
}

// A Brasa v2 tem zonas com fundo próprio: papel da comanda (--p-*) e letreiro laranja (--h-*).
describe('paleta Brasa v2 · zonas', () => {
  const p = tokens('brasa-remaster.css', 'p');
  const h = tokens('brasa-remaster.css', 'h');
  const min = (t, fg, bgs, m) => { for (const bg of bgs) { assert.ok(t[fg] && t[bg], `token ausente: ${fg} ou ${bg}`); const r = ratio(t[fg], t[bg]); assert.ok(r >= m, `${fg} sobre ${bg}: ${r.toFixed(2)} < ${m}`); } };
  const paper = ['bg', 'surface', 'raised'];
  test('papel: texto ≥ 7:1, secundário, preço, erro e ok ≥ 4,5:1', () => {
    min(p, 'ink', paper, 7);
    for (const fg of ['muted', 'price', 'danger', 'ok']) min(p, fg, paper, 4.5);
  });
  test('papel: foco, bordas e botão ≥ 3:1; texto do botão ≥ 4,5:1', () => {
    for (const fg of ['focus', 'line-strong', 'accent']) min(p, fg, paper, 3);
    min(p, 'on-accent', ['accent'], 4.5);
  });
  test('papel amarelo dos cartazes: texto e preço ≥ 4,5:1', () => { min(p, 'ink', ['yellow'], 4.5); min(p, 'price', ['yellow'], 4.5); });
  test('letreiro: texto ≥ 4,5:1 e foco ≥ 3:1 sobre o laranja', () => { min(h, 'ink', ['bg'], 4.5); min(h, 'focus', ['bg'], 3); });
});

