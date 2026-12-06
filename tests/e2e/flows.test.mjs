// Fluxos de uso (RN05–RN16, UX01–UX10, A11Y03, A11Y04).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, PROTOS, Core, MENU, open, openProduct, openBag, bagCount, addOnion, addSimple } from './helpers.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

const nb = (s) => s.replace(/ /g, ' ');
async function settleScroll(page) {
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const y = await page.evaluate(() => scrollY);
    if (y === last) return;
    last = y;
    await page.waitForTimeout(120);
  }
}
const MOBILE = { width: 390, height: 844, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1366, height: 800 };

for (const proto of PROTOS) {
  describe(`fluxos · ${proto.id}`, () => {
    test('burger com ponto, adicional, retirada de ingrediente e observação em poucos toques (UX03, RN05–RN07)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await openProduct(page, 'onion-bbq-duplo');
        assert.equal(nb(await page.textContent('#item-title')), 'Onion BBQ Duplo');
        // tentar adicionar sem o ponto: erro no grupo e foco nele
        await page.click('#item-add');
        assert.equal(await page.isVisible('[data-group-error="ponto"]'), true);
        assert.match(await page.textContent('[data-group-error="ponto"]'), /ponto/i);
        assert.equal(await page.evaluate(() => document.activeElement?.name), 'ponto');
        assert.equal(await page.locator('#item-dialog').getAttribute('open'), '');
        await page.check('input[name="ponto"][value="ao-ponto"]');
        assert.equal(await page.isVisible('[data-group-error="ponto"]'), false);
        await page.check('input[name="turbine"][value="bacon"]');
        await page.check('input[name="tirar"][value="sem-cheddar"]');
        await page.fill('#item-note', 'Capricha no molho <b>por favor</b>');
        assert.match(await page.textContent('#item-note-count'), /\d+ de 140/);
        await page.click('#item-qty-plus');
        assert.equal(await page.textContent('#item-qty-value'), '2');
        assert.match(nb(await page.textContent('#item-add')), /R\$ 142,00/);
        await page.click('#item-add');
        await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
        assert.equal(await bagCount(page), 2);
        assert.match(nb(await page.textContent('#bag-bar')), /R\$ 142,00/);
        assert.match(await page.textContent('#toast'), /Onion BBQ Duplo/);
        const bag = await openBag(page);
        const details = nb(await bag.locator('[data-line]').first().textContent());
        for (const s of ['Ao ponto', 'Sem cheddar', '+ Bacon', 'Capricha no molho <b>por favor</b>']) assert.ok(details.includes(s), s);
        assert.equal(await bag.locator('[data-line] b').count(), 0, 'observação virou HTML');
      } finally { await context.close(); }
    });

    test('quantidade trava entre 1 e 20 (RN10)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await openProduct(page, 'x-burger');
        assert.equal(await page.isDisabled('#item-qty-minus'), true);
        for (let i = 0; i < 25; i++) if (!(await page.isDisabled('#item-qty-plus'))) await page.click('#item-qty-plus');
        assert.equal(await page.textContent('#item-qty-value'), '20');
        assert.equal(await page.isDisabled('#item-qty-plus'), true);
      } finally { await context.close(); }
    });

    test('bolinhas: 1 a 2 sabores obrigatórios (RN05)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await openProduct(page, 'bolinhas-sortidas');
        await page.click('#item-add');
        assert.equal(await page.isVisible('[data-group-error="sabores"]'), true);
        await page.check('input[name="sabores"][value="provolone"]');
        await page.check('input[name="sabores"][value="bacalhau"]');
        assert.equal(await page.isDisabled('input[name="sabores"][value="gorgonzola"]'), true);
        await page.click('#item-add');
        await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
        assert.equal(await bagCount(page), 1);
      } finally { await context.close(); }
    });

    test('combo dentro do lanche soma R$ 15 e leva o refri escolhido (RN08)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await openProduct(page, 'onion-bbq-duplo');
        await page.check('input[name="ponto"][value="bem-passado"]');
        await page.check('input[name="combo"][value="combo-coca-zero"]');
        assert.match(nb(await page.textContent('#item-add')), /R\$ 73,00/);
      } finally { await context.close(); }
    });

    test('editar, mudar quantidade, remover e "Peça também" na sacola (UX07, UX08)', async () => {
      const { context, page } = await open(browser, proto, DESKTOP);
      try {
        await addOnion(page);
        const bag = await openBag(page);
        await bag.locator('[data-line-plus]').first().click();
        assert.equal(await bagCount(page), 2);
        await bag.locator('[data-line-edit]').first().click();
        await page.waitForSelector('#item-dialog[open]');
        assert.equal(await page.isChecked('input[name="ponto"][value="ao-ponto"]'), true);
        assert.equal(await page.textContent('#item-qty-value'), '2');
        await page.check('input[name="ponto"][value="bem-passado"]');
        await page.click('#item-add');
        await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
        assert.equal(await bag.locator('[data-line]').count(), 1);
        assert.match(await bag.locator('[data-line]').first().textContent(), /Bem passado/);
        const up = bag.locator('[data-upsell]').first();
        assert.ok(await up.count(), 'sem sugestões');
        await up.click();
        assert.equal(await bagCount(page), 3);
        await bag.locator('[data-line-remove]').first().click();
        assert.equal(await bagCount(page), 1);
      } finally { await context.close(); }
    });

    test('busca sem acento, estado vazio e limpar (UX04)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await page.fill('#search', 'agua');
        await page.waitForTimeout(250);
        const expected = Core.searchProducts(MENU, 'agua').length;
        const visible = await page.locator('section[data-category] [data-product]:visible').count();
        assert.equal(visible, expected);
        assert.match(await page.textContent('#search-status'), new RegExp(`${expected} ite`));
        assert.equal(await page.isVisible('#featured'), false, 'destaques somem durante a busca');
        await page.fill('#search', 'zzzz');
        await page.waitForTimeout(250);
        assert.equal(await page.isVisible('#search-empty'), true);
        await page.click('#search-clear');
        await page.waitForTimeout(250);
        assert.equal(await page.isVisible('#search-empty'), false);
        const total = MENU.categories.reduce((n, c) => n + c.products.length, 0);
        assert.equal(await page.locator('section[data-category] [data-product]:visible').count(), total);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
      } finally { await context.close(); }
    });

    test('categorias: seção aparece logo abaixo da barra e fica marcada (UX05)', async () => {
      for (const vp of [MOBILE, DESKTOP]) {
        const { context, page } = await open(browser, proto, vp);
        try {
          for (const cat of ['bebidas', 'porcoes', 'burgers']) {
            await page.click(`#cats a[data-cat="${cat}"]`);
            await page.waitForFunction((c) => document.querySelector(`#cats a[data-cat="${c}"]`).getAttribute('aria-current') === 'true', cat, { timeout: 4000 });
            await settleScroll(page);
            const pos = await page.evaluate((c) => {
              const nav = document.querySelector('#cats').getBoundingClientRect();
              const h = document.querySelector(`#cat-${c} h2`).getBoundingClientRect();
              return { nav: nav.bottom, h: h.top };
            }, cat);
            assert.ok(pos.h >= pos.nav - 2 && pos.h <= pos.nav + 90, `${cat}: título em ${pos.h}, barra termina em ${pos.nav}`);
          }
        } finally { await context.close(); }
      }
    });

    test('teclado: pular para o cardápio, abrir item com Enter, Esc fecha e devolve o foco (A11Y03)', async () => {
      const { context, page } = await open(browser, proto, DESKTOP);
      try {
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('skip-link')), true);
        const skipBox = await page.locator('.skip-link').boundingBox();
        assert.ok(skipBox && skipBox.y >= 0, 'link de pular visível ao focar');
        await page.keyboard.press('Enter');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'cardapio');
        const btn = page.locator('section[data-category] [data-open-product="x-salada"]');
        await btn.focus();
        // o anel de foco envolve o card inteiro (o botão do nome cobre o card todo)
        const ring = await btn.evaluate((el) => { const s = getComputedStyle(el.closest('.card')); return { style: s.outlineStyle, w: parseFloat(s.outlineWidth) }; });
        assert.ok(ring.style !== 'none' && ring.w >= 2, 'foco visível');
        await page.keyboard.press('Enter');
        await page.waitForSelector('#item-dialog[open]');
        assert.equal(await page.evaluate(() => !!document.activeElement.closest('#item-dialog')), true);
        for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => !!document.activeElement.closest('#item-dialog')), true, 'foco escapou da janela');
        await page.keyboard.press('Escape');
        await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-open-product')), 'x-salada');
      } finally { await context.close(); }
    });

    test('estrutura: landmarks, títulos e categorias (A11Y04)', async () => {
      const { context, page } = await open(browser, proto, DESKTOP);
      try {
        for (const sel of ['header', 'nav#cats', 'main#cardapio', 'aside#bag-aside', 'footer']) assert.equal(await page.locator(sel).count(), 1, sel);
        const levels = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,h4')].filter((h) => !h.closest('dialog')).map((h) => Number(h.tagName[1])));
        for (let i = 1; i < levels.length; i++) assert.ok(levels[i] - levels[i - 1] <= 1, `salto de título h${levels[i - 1]} → h${levels[i]}`);
        assert.equal(await page.locator('section[data-category]').count(), MENU.categories.length);
      } finally { await context.close(); }
    });

    test('topo mostra status, entrega, retirada, taxa, mínimo, pagamento e contatos (UX02, SEG05)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        const head = nb(await page.textContent('header'));
        for (const s of ['Aberto agora', 'fecha à 0h30', 'Entrega', '40–60 min', 'Retirada', 'R$ 6,00', 'R$ 30,00', 'Pix']) assert.ok(head.includes(s), s);
        await page.click('#open-info');
        await page.waitForSelector('#info-dialog[open]');
        const info = nb(await page.textContent('#info-dialog'));
        for (const s of ['Segunda', 'Fechado', 'Sexta', 'Ibitinga', '21.232.263/0001-04']) assert.ok(info.includes(s), s);
        assert.ok(!/344088341114|uol\.com/.test(info));
        assert.match(await page.getAttribute('#info-dialog a[data-maps]', 'href'), /^https:\/\/www\.google\.com\/maps\/search\//);
        await page.keyboard.press('Escape');
        assert.match(nb(await page.textContent('footer')), /21\.232\.263\/0001-04/);
      } finally { await context.close(); }
    });

    test('loja fechada mostra quando abre (RN13)', async () => {
      const { context, page } = await open(browser, proto, { ...MOBILE, now: Date.UTC(2026, 11, 7, 18, 0, 0) }); // segunda 15h
      try {
        assert.match(await page.textContent('#status'), /Fechado/);
        assert.match(await page.textContent('#status'), /abre amanhã às 18h/);
        assert.equal(await page.getAttribute('#status', 'data-status-open'), 'false');
      } finally { await context.close(); }
    });

    test('fechamento completo com validação e comanda (RN12, RN16, UX06)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await addOnion(page, async () => { await page.check('input[name="tirar"][value="sem-cheddar"]'); });
        const bag = await openBag(page);
        await bag.locator('[data-checkout]').click();
        await page.waitForSelector('#checkout-dialog[open]');
        await page.click('#co-submit');
        for (const f of ['name', 'phone', 'street', 'district', 'payment']) assert.equal(await page.isVisible(`[data-error-for="${f}"]`), true, f);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'co-name');
        assert.equal(await page.getAttribute('#co-name', 'aria-invalid'), 'true');
        await page.fill('#co-name', 'Maria Souza');
        await page.fill('#co-phone', '16991234567');
        assert.equal(await page.inputValue('#co-phone'), '(16) 99123-4567');
        assert.equal(await page.getAttribute('#co-phone', 'inputmode'), 'tel');
        assert.equal(await page.getAttribute('#co-phone', 'autocomplete'), 'tel-national');
        await page.fill('#co-street', 'Rua das Flores, 120');
        await page.fill('#co-district', 'Centro');
        await page.check('input[name="payment"][value="dinheiro"]');
        await page.fill('#co-change', '10');
        await page.click('#co-submit');
        assert.equal(await page.isVisible('[data-error-for="change"]'), true);
        await page.fill('#co-change', '100');
        await page.click('#co-submit');
        await page.waitForSelector('#confirmation:not([hidden])');
        const ticket = nb(await page.textContent('#ticket'));
        for (const s of ['1x Onion BBQ Duplo', 'Ao ponto', 'SEM CHEDDAR', 'Maria Souza', 'Rua das Flores, 120', 'Dinheiro', 'Total: R$ 64,00']) assert.ok(ticket.includes(s), s);
        assert.match(await page.textContent('#order-code'), /^BP-/);
        await page.click('#new-order');
        await page.waitForSelector('#checkout-dialog:not([open])', { state: 'attached' });
        assert.equal(await bagCount(page), 0);
      } finally { await context.close(); }
    });

    test('pedido mínimo na entrega e retirada sem taxa (RN12)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await addSimple(page, 'coca-lata');
        const bag = await openBag(page);
        assert.match(nb(await bag.textContent()), /Faltam R\$ 23,00/);
        await bag.locator('[data-checkout]').click();
        await page.waitForSelector('#checkout-dialog[open]');
        await page.fill('#co-name', 'João');
        await page.fill('#co-phone', '(16) 99123-4567');
        await page.fill('#co-street', 'Rua A, 1');
        await page.fill('#co-district', 'Centro');
        await page.check('input[name="payment"][value="pix"]');
        await page.click('#co-submit');
        assert.equal(await page.isVisible('[data-error-for="minimum"]'), true);
        await page.check('input[name="mode"][value="retirada"]');
        assert.equal(await page.isVisible('#co-street'), false, 'endereço some na retirada');
        await page.click('#co-submit');
        await page.waitForSelector('#confirmation:not([hidden])');
        assert.match(nb(await page.textContent('#ticket')), /Retirada/);
      } finally { await context.close(); }
    });

    test('chopp pede confirmação de 18 anos (RN14)', async () => {
      const { context, page } = await open(browser, proto, DESKTOP);
      try {
        await openProduct(page, 'chopp-pilsen');
        assert.match(await page.textContent('#item-dialog'), /18 anos/);
        await page.click('#item-add');
        await page.waitForSelector('#item-dialog:not([open])', { state: 'attached' });
        await addSimple(page, 'batata-da-casa');
        await page.locator('#bag-aside [data-checkout]').click();
        await page.waitForSelector('#checkout-dialog[open]');
        await page.check('input[name="mode"][value="retirada"]');
        await page.fill('#co-name', 'Ana');
        await page.fill('#co-phone', '(16) 99123-4567');
        await page.check('input[name="payment"][value="cartao"]');
        await page.click('#co-submit');
        assert.equal(await page.isVisible('[data-error-for="adult"]'), true);
        await page.check('#co-adult');
        await page.click('#co-submit');
        await page.waitForSelector('#confirmation:not([hidden])');
      } finally { await context.close(); }
    });

    test('sacola sobrevive a recarregar a página e é revalidada (RN15)', async () => {
      const { context, page } = await open(browser, proto, MOBILE);
      try {
        await addOnion(page);
        await addSimple(page, 'pudim-leite');
        await page.evaluate(() => {
          const k = Object.keys(localStorage).find((x) => x.startsWith('balcaopub'));
          const v = JSON.parse(localStorage.getItem(k));
          v.cart.push({ productId: 'nao-existe', selection: {}, qty: 3, note: '' });
          localStorage.setItem(k, JSON.stringify(v));
        });
        await page.reload();
        await page.waitForSelector('[data-ready="true"]');
        assert.equal(await bagCount(page), 2);
      } finally { await context.close(); }
    });
  });
}
