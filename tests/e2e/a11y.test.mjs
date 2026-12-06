// Varredura axe-core em cada estado da tela (A11Y01, A11Y02, A11Y06).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, PROTOS, open, axe, openProduct, openBag, addOnion } from './helpers.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

for (const proto of PROTOS) {
  describe(`acessibilidade · ${proto.id}`, () => {
    for (const vp of [{ width: 390, height: 844, isMobile: true, hasTouch: true }, { width: 1366, height: 800 }]) {
      const tag = `${proto.id} ${vp.width}`;
      test(`${vp.width}px: página inicial`, async () => {
        const { context, page } = await open(browser, proto, vp);
        try { assert.deepEqual(await axe(page, `${tag} inicial`), []); } finally { await context.close(); }
      });

      test(`${vp.width}px: painel do item com erro de validação`, async () => {
        const { context, page } = await open(browser, proto, vp);
        try {
          await openProduct(page, 'onion-bbq-duplo');
          assert.deepEqual(await axe(page, `${tag} item`), []);
          await page.click('#item-add');
          assert.deepEqual(await axe(page, `${tag} item com erro`), []);
        } finally { await context.close(); }
      });

      test(`${vp.width}px: sacola, fechamento com erros e confirmação`, async () => {
        const { context, page } = await open(browser, proto, vp);
        try {
          await addOnion(page);
          const bag = await openBag(page);
          assert.deepEqual(await axe(page, `${tag} sacola`), []);
          await bag.locator('[data-checkout]').click();
          await page.waitForSelector('#checkout-dialog[open]');
          assert.deepEqual(await axe(page, `${tag} fechamento`), []);
          await page.click('#co-submit');
          assert.deepEqual(await axe(page, `${tag} fechamento com erros`), []);
          await page.check('input[name="mode"][value="retirada"]');
          await page.fill('#co-name', 'Maria');
          await page.fill('#co-phone', '(16) 99123-4567');
          await page.check('input[name="payment"][value="pix"]');
          await page.click('#co-submit');
          await page.waitForSelector('#confirmation:not([hidden])');
          assert.deepEqual(await axe(page, `${tag} confirmação`), []);
        } finally { await context.close(); }
      });

      test(`${vp.width}px: informações da loja e busca vazia`, async () => {
        const { context, page } = await open(browser, proto, vp);
        try {
          await page.click('#open-info');
          await page.waitForSelector('#info-dialog[open]');
          assert.deepEqual(await axe(page, `${tag} info`), []);
          await page.keyboard.press('Escape');
          await page.fill('#search', 'zzzz');
          await page.waitForTimeout(250);
          assert.deepEqual(await axe(page, `${tag} busca vazia`), []);
        } finally { await context.close(); }
      });
    }
  });
}
