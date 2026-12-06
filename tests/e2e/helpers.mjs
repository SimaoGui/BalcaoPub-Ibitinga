// Utilidades dos testes ponta a ponta (Playwright + axe-core).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright');
export const Core = require('../../src/core.js');
export const MENU = require('../../src/data.js');
const AXE = require.resolve('axe-core/axe.min.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PROTOS = [
  { id: 'brasa-remaster', file: path.join(root, 'dist/index.html') },
];
export const VIEWPORTS = [
  { name: 'celular pequeno 320', width: 320, height: 568 },
  { name: 'celular 360', width: 360, height: 800 },
  { name: 'iPhone 390', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: 'celular deitado 844', width: 844, height: 390, isMobile: true, hasTouch: true },
  { name: 'tablet 768', width: 768, height: 1024, hasTouch: true },
  { name: 'notebook 1024', width: 1024, height: 768 },
  { name: 'desktop 1440', width: 1440, height: 900 },
];
export const DESKTOP_MIN = 1024;

/** Abre o protótipo e registra erros de console e requisições externas. */
export async function open(browser, proto, opts = {}) {
  const { width = 390, height = 844, isMobile = false, hasTouch = false, reducedMotion = 'no-preference', now, init } = opts;
  const context = await browser.newContext({ viewport: { width, height }, isMobile, hasTouch, reducedMotion, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const page = await context.newPage();
  const problems = { console: [], external: [] };
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.console.push(m.text()); });
  page.on('pageerror', (e) => problems.console.push(String(e)));
  page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob|about):/.test(u)) problems.external.push(u); });
  // Por padrão, sexta 20h (loja aberta) para o resultado não depender da hora do teste.
  const at = now ?? Date.UTC(2026, 11, 4, 23, 0, 0);
  await page.addInitScript((t) => { window.__NOW__ = t; }, at);
  if (init) await page.addInitScript(init);
  await page.goto('file://' + proto.file);
  await page.waitForSelector('[data-ready="true"]');
  return { context, page, problems };
}

export async function axe(page, label) {
  await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' → ' + n.failureSummary) }));
  });
  if (res.length) console.log(`axe [${label}]`, JSON.stringify(res, null, 2));
  return res;
}

export async function noHorizontalOverflow(page) {
  return page.evaluate(() => {
    const el = document.scrollingElement;
    return { ok: el.scrollWidth <= window.innerWidth + 1, scrollWidth: el.scrollWidth, width: window.innerWidth };
  });
}

/** Abre um item pela lista da categoria (não pelos destaques). */
export async function openProduct(page, id) {
  const btn = page.locator(`section[data-category] [data-open-product="${id}"]`).first();
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await page.waitForSelector('#item-dialog[open]');
  await settled(page);
}

/** Espera as animações de abertura terminarem antes de medir posições. */
export async function settled(page) {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 3000 }).catch(() => {});
}

export async function bagCount(page) {
  return Number(await page.locator('[data-bag-count]').first().getAttribute('data-bag-count'));
}

export async function openBag(page) {
  const w = page.viewportSize().width;
  if (w >= DESKTOP_MIN) return page.locator('#bag-aside');
  await page.click('#bag-bar-btn');
  await page.waitForSelector('#bag-dialog[open]');
  await settled(page);
  return page.locator('#bag-dialog');
}

export async function addOnion(page, extra = async () => {}) {
  await openProduct(page, 'onion-bbq-duplo');
  await page.check('input[name="ponto"][value="ao-ponto"]');
  await extra();
  await page.click('#item-add');
  await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
}

export async function addSimple(page, id) {
  await openProduct(page, id);
  await page.click('#item-add');
  await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
}
