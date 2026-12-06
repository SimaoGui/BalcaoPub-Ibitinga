// Layout responsivo, sacola fixa, alvos de toque, zoom e robustez (UX01, RESP01–04, A11Y05, A11Y07, A11Y08, SEG02, SEG03).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, PROTOS, VIEWPORTS, DESKTOP_MIN, open, noHorizontalOverflow, openProduct } from './helpers.mjs';

let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

for (const proto of PROTOS) {
  describe(`layout · ${proto.id}`, () => {
    for (const vp of VIEWPORTS) {
      test(`${vp.name}: sem rolagem lateral, sem erros, sem rede externa, sacola sempre visível`, async () => {
        const { context, page, problems } = await open(browser, proto, vp);
        try {
          assert.equal(await page.locator('h1').count(), 1, 'um h1');
          for (const pos of ['top', 'middle', 'bottom']) {
            await page.evaluate((p) => {
              const max = document.scrollingElement.scrollHeight - innerHeight;
              window.scrollTo({ top: p === 'top' ? 0 : p === 'middle' ? max / 2 : max, behavior: 'instant' });
            }, pos);
            await page.waitForTimeout(80);
            const ov = await noHorizontalOverflow(page);
            assert.ok(ov.ok, `rolagem lateral em ${pos}: ${ov.scrollWidth} > ${ov.width}`);
            const sel = vp.width >= DESKTOP_MIN ? '#bag-aside' : '#bag-bar';
            const box = await page.locator(sel).boundingBox();
            assert.ok(box, `${sel} existe`);
            assert.ok(box.y >= -1 && box.y + Math.min(box.height, 60) <= vp.height + 1, `${sel} visível em ${pos} (y=${box.y})`);
            if (vp.width < DESKTOP_MIN) {
              const pos2 = await page.locator('#bag-bar').evaluate((el) => getComputedStyle(el).position);
              assert.equal(pos2, 'fixed');
            }
          }
          // RESP03: o fim da página não fica escondido sob a barra
          if (vp.width < DESKTOP_MIN) {
            const gap = await page.evaluate(() => {
              const bar = document.querySelector('#bag-bar').getBoundingClientRect();
              const foot = document.querySelector('footer').lastElementChild.getBoundingClientRect();
              return bar.top - foot.bottom;
            });
            assert.ok(gap >= 0, `conteúdo final sob a barra (${gap}px)`);
          }
          assert.deepEqual(problems.external, [], 'requisições externas');
          assert.deepEqual(problems.console, [], 'erros/avisos no console');
        } finally { await context.close(); }
      });
    }

    test('alvos de toque ≥ 44 px na tela inicial e no painel do item (A11Y05)', async () => {
      const { context, page } = await open(browser, proto, { width: 390, height: 844, isMobile: true, hasTouch: true });
      const measure = () => page.evaluate(() => {
        const bad = [];
        const scope = document.querySelector('dialog[open]') || document;
        const els = scope.querySelectorAll('a[href], button, input:not([type=radio]):not([type=checkbox]), textarea, select, label.opt');
        for (const el of els) {
          if (el.closest('dialog:not([open])')) continue;
          if (!el.checkVisibility || !el.checkVisibility()) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
          if (el.classList.contains('skip-link')) continue;
          if (r.width < 43.5 || r.height < 43.5) bad.push(`${el.tagName}#${el.id}.${el.className.toString().slice(0, 40)} ${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`);
        }
        return bad;
      });
      try {
        assert.deepEqual(await measure(), []);
        await openProduct(page, 'onion-bbq-duplo');
        assert.deepEqual(await measure(), []);
      } finally { await context.close(); }
    });

    test('painel do item cabe na tela com o botão Adicionar visível (RESP02)', async () => {
      for (const vp of [{ width: 320, height: 568 }, { width: 844, height: 390, isMobile: true, hasTouch: true }, { width: 1280, height: 720 }]) {
        const { context, page } = await open(browser, proto, vp);
        try {
          await openProduct(page, 'turbo');
          const d = await page.locator('#item-dialog').boundingBox();
          const add = await page.locator('#item-add').boundingBox();
          assert.ok(d.height <= vp.height + 1, `janela maior que a tela em ${vp.width}x${vp.height}`);
          assert.ok(add.y >= 0 && add.y + add.height <= vp.height + 1, `Adicionar fora da tela em ${vp.width}x${vp.height}`);
          const ov = await noHorizontalOverflow(page);
          assert.ok(ov.ok);
          // rolar o conteúdo do painel não rola a página por trás
          const before = await page.evaluate(() => scrollY);
          await page.mouse.move(vp.width / 2, Math.min(vp.height / 2, d.y + d.height / 2));
          await page.mouse.wheel(0, 2000);
          await page.waitForTimeout(150);
          assert.equal(await page.evaluate(() => scrollY), before, 'a página rolou por trás do painel');
        } finally { await context.close(); }
      }
    });

    test('texto longo sem espaços não quebra o layout (RESP04)', async () => {
      const init = () => {
        let m;
        Object.defineProperty(window, 'MENU', {
          configurable: true,
          get() { return m; },
          set(v) {
            v.categories[0].products.push({ id: 'teste-longo', src: [0], name: 'Hambúrguer'.repeat(8), desc: 'Supercalifragilístico'.repeat(6).slice(0, 140), price: 12345, icon: 'burger', groups: [] });
            m = v;
          },
        });
      };
      const { context, page, problems } = await open(browser, proto, { width: 320, height: 640, init });
      try {
        await page.locator('[data-open-product="teste-longo"]').first().scrollIntoViewIfNeeded();
        assert.ok((await noHorizontalOverflow(page)).ok);
        await openProduct(page, 'teste-longo');
        assert.ok((await noHorizontalOverflow(page)).ok);
        const dw = await page.locator('#item-dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
        assert.ok(dw, 'painel com rolagem lateral');
        assert.deepEqual(problems.console, []);
      } finally { await context.close(); }
    });

    test('espaçamento de texto WCAG 1.4.12 e largura de 320 px (A11Y08)', async () => {
      const { context, page } = await open(browser, proto, { width: 320, height: 640 });
      try {
        await page.addStyleTag({ content: '*{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}' });
        await page.waitForTimeout(100);
        assert.ok((await noHorizontalOverflow(page)).ok);
        const clipped = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,button,a')].filter((el) => {
          const s = getComputedStyle(el);
          return el.checkVisibility() && (s.overflow === 'hidden' || s.overflowY === 'hidden') && s.webkitLineClamp === 'none' && el.scrollHeight > el.clientHeight + 2;
        }).map((el) => el.outerHTML.slice(0, 80)));
        assert.deepEqual(clipped, []);
      } finally { await context.close(); }
    });

    test('movimento reduzido desliga rolagem suave e animações (A11Y07)', async () => {
      const a = await open(browser, proto, { reducedMotion: 'reduce' });
      const b = await open(browser, proto, {});
      try {
        assert.equal(await a.page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto');
        assert.equal(await b.page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'smooth');
        const anim = await a.page.evaluate(() => [...document.querySelectorAll('*')].filter((el) => {
          const s = getComputedStyle(el);
          return s.animationName !== 'none' && parseFloat(s.animationDuration) > 0.02;
        }).length);
        assert.equal(anim, 0);
      } finally { await a.context.close(); await b.context.close(); }
    });

    test('HTML sem handlers inline e sem recursos externos (SEG02, SEG03)', async () => {
      const { context, page } = await open(browser, proto, {});
      try {
        const res = await page.evaluate(() => {
          const inline = [];
          for (const el of document.querySelectorAll('*')) for (const a of el.attributes) if (/^on/i.test(a.name)) inline.push(el.tagName + ' ' + a.name);
          const ext = [...document.querySelectorAll('script[src],link[href],img[src],iframe')].map((e) => e.src || e.href).filter((u) => u && !/^(data|blob):/.test(u));
          return { inline, ext };
        });
        assert.deepEqual(res.inline, []);
        assert.deepEqual(res.ext, []);
      } finally { await context.close(); }
    });
  });
}
