// Identidade visual da Brasa v2 (requisitos VIS01–VIS08).
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, PROTOS, Core, MENU, open, openProduct } from './helpers.mjs';

const proto = PROTOS.find((p) => p.id === 'brasa-remaster');
const onion = Core.getProduct(MENU, 'onion-bbq-duplo');

describe('identidade visual · brasa-remaster', () => {
  let browser;
  before(async () => { browser = await chromium.launch(); });
  after(async () => { await browser.close(); });

  test('VIS01 nome e preço na mesma linha, ligados por pontilhado, sem cartão arredondado', async () => {
    for (const width of [320, 390, 1024, 1440]) {
      const { context, page } = await open(browser, proto, { width, height: 800 });
      const bad = await page.evaluate(() => [...document.querySelectorAll('section[data-category] [data-product]')].map((a) => {
        const name = a.querySelector('[data-open-product]').getBoundingClientRect();
        const price = a.querySelector('.price').getBoundingClientRect();
        const leader = a.querySelector('.leader');
        const ls = leader ? getComputedStyle(leader) : null;
        const problems = [];
        if (Math.abs(name.bottom - price.bottom) > 8) problems.push('preço fora da linha do nome');
        if (price.left < name.left) problems.push('preço antes do nome');
        if (!ls || ls.display === 'none' || leader.getBoundingClientRect().width < 8) problems.push('sem pontilhado');
        else if (ls.borderBottomStyle !== 'dotted') problems.push('linha não é pontilhada');
        if (parseFloat(getComputedStyle(a).borderTopLeftRadius) > 0) problems.push('cartão arredondado');
        return problems.length ? `${a.dataset.product}: ${problems.join(', ')}` : null;
      }).filter(Boolean));
      assert.deepEqual(bad, [], `em ${width}px`);
      await context.close();
    }
  });

  test('VIS02 preço de cartaz: centavos menores e texto lido igual ao formato em reais', async () => {
    const { context, page } = await open(browser, proto);
    const r = await page.evaluate(() => {
      const el = document.querySelector('#pr-onion-bbq-duplo');
      const cents = el.querySelector('.cents');
      return { text: el.textContent, big: parseFloat(getComputedStyle(el).fontSize), small: cents ? parseFloat(getComputedStyle(cents).fontSize) : null };
    });
    assert.equal(r.text, Core.formatBRL(onion.price));
    assert.ok(r.small && r.small < r.big, `centavos ${r.small}px não são menores que ${r.big}px`);
    await context.close();
  });

  test('VIS03 sem degradê, brilho, vidro fosco, ícone nas categorias ou ilustração genérica', async () => {
    const { context, page } = await open(browser, proto, { width: 1440, height: 900 });
    const found = await page.evaluate(() => {
      const out = [];
      const blurOf = (v) => (v === 'none' ? [] : v.replace(/rgba?\([^)]*\)|#[0-9a-f]+|[a-z-]+\([^)]*\)/gi, '').split(',')
        .map((s) => s.trim().split(/\s+/).map(parseFloat)).map((n) => n[2] || 0));
      for (const el of document.querySelectorAll('body *')) {
        const s = getComputedStyle(el);
        const tag = el.id ? '#' + el.id : el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName;
        if (/gradient/.test(s.backgroundImage)) out.push(`degradê em ${tag}`);
        if (s.backdropFilter && s.backdropFilter !== 'none') out.push(`vidro fosco em ${tag}`);
        if (blurOf(s.boxShadow).some((b) => b > 2)) out.push(`sombra borrada em ${tag}`);
        if (blurOf(s.textShadow).some((b) => b > 2)) out.push(`brilho no texto em ${tag}`);
      }
      if (document.querySelectorAll('#cats a svg').length) out.push('ícones nas categorias');
      const art = [...document.querySelectorAll('use')].filter((u) => /^#art-/.test(u.getAttribute('href')) && u.getBoundingClientRect().width > 0);
      if (art.length) out.push(`${art.length} ilustrações genéricas visíveis`);
      return [...new Set(out)];
    });
    assert.deepEqual(found, []);
    await context.close();
  });

  test('VIS04 destaques como cartazes em lista, sem carrossel nem setas', async () => {
    for (const width of [390, 1440]) {
      const { context, page } = await open(browser, proto, { width, height: 900 });
      const r = await page.evaluate(() => {
        const list = document.querySelector('#featured-list');
        return { overflow: list.scrollWidth - list.clientWidth, arrows: document.querySelectorAll('[data-rail]').length, items: list.querySelectorAll('[data-open-product]').length };
      });
      assert.ok(r.overflow <= 1, `lista rola ${r.overflow}px para o lado em ${width}px`);
      assert.equal(r.arrows, 0, 'não deve haver setas de carrossel');
      assert.equal(r.items, Core.allProducts(MENU).filter((p) => p.featured).length);
      await context.close();
    }
  });

  test('VIS05 três famílias com papel definido, carregadas do próprio arquivo', async () => {
    const { context, page, problems } = await open(browser, proto);
    const r = await page.evaluate(async () => {
      await document.fonts.ready;
      const fam = (sel) => getComputedStyle(document.querySelector(sel)).fontFamily.split(',')[0].replace(/["']/g, '').trim();
      return {
        h1: fam('h1'), body: fam('body'), note: fam('.hand'),
        loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')),
      };
    });
    assert.equal(r.h1, 'Alfa Slab One');
    assert.equal(r.body, 'Libre Franklin');
    assert.equal(r.note, 'Caveat');
    for (const f of ['Alfa Slab One', 'Libre Franklin', 'Caveat']) assert.ok(r.loaded.includes(f), `${f} não carregou`);
    assert.deepEqual(problems.external, []);
    await context.close();
  });

  test('VIS06 letra de mão sempre com pelo menos 20 px', async () => {
    const { context, page } = await open(browser, proto);
    const scan = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter((el) => {
      const s = getComputedStyle(el);
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      return hasText && /Caveat/.test(s.fontFamily) && parseFloat(s.fontSize) < 20;
    }).map((el) => `${el.tagName}.${el.className}: ${getComputedStyle(el).fontSize}`));
    assert.deepEqual(await scan(), []);
    await openProduct(page, 'onion-bbq-duplo');
    assert.deepEqual(await scan(), []);
    await context.close();
  });

  test('VIS07 status num carimbo inclinado, com o horário em letra comum', async () => {
    for (const [now, text] of [[Date.UTC(2026, 11, 4, 23, 0, 0), 'Aberto agora'], [Date.UTC(2026, 11, 7, 15, 0, 0), 'Fechado agora']]) {
      const { context, page } = await open(browser, proto, { now });
      const r = await page.evaluate(() => {
        const stamp = document.querySelector('#status .stamp');
        const detail = document.querySelector('#status .status-detail');
        return { text: stamp && stamp.textContent.trim(), transform: stamp && getComputedStyle(stamp).transform, detailFont: getComputedStyle(detail).fontFamily };
      });
      assert.equal(r.text, text);
      assert.ok(r.transform && r.transform !== 'none', 'carimbo deve estar inclinado');
      assert.ok(!/Caveat/.test(r.detailFont), 'horário não pode ficar só em letra de mão');
      await context.close();
    }
  });

  test('VIS08 opções como quadradinhos de canto reto, marcados à caneta, com alvo de 44 px', async () => {
    const { context, page } = await open(browser, proto);
    await openProduct(page, 'onion-bbq-duplo');
    await page.check('input[name="turbine"][value="bacon"]');
    const r = await page.evaluate(() => {
      const box = document.querySelector('input[name="turbine"][value="bacon"]');
      const s = getComputedStyle(box);
      const mark = getComputedStyle(box, '::after');
      const labels = [...document.querySelectorAll('#item-dialog .opt')].map((l) => l.getBoundingClientRect().height);
      return { radius: parseFloat(s.borderTopLeftRadius), bg: s.backgroundColor, markContent: mark.content, minH: Math.min(...labels) };
    });
    assert.ok(r.radius <= 3, `quadradinho arredondado demais (${r.radius}px)`);
    assert.notEqual(r.markContent, 'none', 'marcado deve desenhar o traço');
    assert.ok(r.minH >= 44, `alvo de ${r.minH}px`);
    await context.close();
  });
});
