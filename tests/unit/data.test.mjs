// Testes do catálogo (src/data.js) contra o CSV real extraído do site atual.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MENU = require('../../src/data.js');
const Core = require('../../src/core.js');

function parseCSV(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const csv = parseCSV(readFileSync(new URL('../fixtures/cardapio_extraido.csv', import.meta.url), 'utf8'));
const csvById = new Map(csv.map((r) => [Number(r.product_id), r]));
const products = MENU.categories.flatMap((c) => c.products.map((p) => ({ ...p, category: c.id })));
const addons = Object.entries(MENU.addons).map(([id, a]) => ({ id, ...a }));

describe('cobertura dos 83 produtos reais (RN01, RN02, RN04)', () => {
  test('o CSV tem 83 produtos', () => assert.equal(csv.length, 83));

  test('cada produto do CSV aparece uma vez como item ou como adicional', () => {
    const fromProducts = products.flatMap((p) => p.src);
    const dup = fromProducts.filter((id, i) => fromProducts.indexOf(id) !== i);
    assert.deepEqual(dup, [], 'produto da vitrine repetido');
    const fromAddons = new Set(addons.flatMap((a) => a.src));
    for (const id of fromProducts) assert.ok(!fromAddons.has(id), `id ${id} está na vitrine e nos adicionais`);
    const covered = new Set([...fromProducts, ...fromAddons]);
    const missing = [...csvById.keys()].filter((id) => !covered.has(id));
    assert.deepEqual(missing, [], 'produtos do CSV sem destino');
    const invented = [...covered].filter((id) => !csvById.has(id));
    assert.deepEqual(invented, [], 'ids que não existem no CSV');
  });

  test('preço de cada item da vitrine é o do CSV', () => {
    for (const p of products) {
      assert.equal(p.src.length, 1, `${p.id} deve vir de um só produto`);
      const row = csvById.get(p.src[0]);
      assert.equal(p.price, Math.round(Number(row.preco_num) * 100), `${p.id}: ${row.nome}`);
    }
  });

  test('insumos e opcionais avulsos saíram da vitrine', () => {
    const vitrine = new Set(products.flatMap((p) => p.src));
    for (const r of csv) {
      if (r.categoria === 'OPCIONAIS') assert.ok(!vitrine.has(Number(r.product_id)), r.nome);
    }
    for (const id of [24, 43, 105, 26, 104]) assert.ok(!vitrine.has(id), `id ${id}`);
  });

  test('a vitrine tem 60 itens e 23 viraram adicionais', () => {
    assert.equal(products.length, 60);
    assert.equal(new Set(addons.flatMap((a) => a.src)).size, 23);
  });
});

describe('preço único por adicional (RN03)', () => {
  test('cada adicional tem um preço inteiro e positivo', () => {
    for (const a of addons) {
      assert.ok(Number.isInteger(a.price) && a.price > 0, a.id);
    }
  });
  test('o preço do adicional é o preço avulso do CSV', () => {
    for (const a of addons) {
      const prices = new Set(a.src.map((id) => Math.round(Number(csvById.get(id).preco_num) * 100)));
      assert.equal(prices.size, 1, a.id);
      assert.equal(a.price, [...prices][0], a.id);
    }
  });
  test('não há dois adicionais com o mesmo nome', () => {
    const labels = addons.map((a) => Core.normalize(a.label));
    assert.equal(new Set(labels).size, labels.length);
  });
  test('grupos só usam adicionais da biblioteca', () => {
    for (const g of Object.values(MENU.groups)) {
      for (const o of g.options) {
        if (o.addon) assert.ok(MENU.addons[o.addon], `${g.title}: ${o.addon}`);
        else assert.ok(Number.isInteger(o.price ?? 0), `${g.title}: ${o.id}`);
      }
    }
  });
});

describe('estrutura e textos (UX09, RN05, RN06, RN14)', () => {
  test('ids únicos e grupos existentes', () => {
    const ids = products.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const p of products) {
      for (const g of p.groups || []) assert.ok(g === 'tirar' || MENU.groups[g], `${p.id}: grupo ${g}`);
      if ((p.groups || []).includes('tirar')) assert.ok(p.remove && p.remove.length > 0, `${p.id} sem ingredientes retiráveis`);
    }
  });
  test('nomes em caixa normal, sem prefixo BALCAO, com descrição', () => {
    for (const p of products) {
      assert.ok(!/^balc[aã]o\b/i.test(p.name), p.name);
      const shouting = p.name.split(/[\s\-–+/]+/).filter((w) => w.length >= 4 && w === w.toUpperCase() && /[A-Z]/.test(w) && w !== 'BBQ');
      assert.deepEqual(shouting, [], p.name);
      assert.ok(p.name.length <= 50, p.name);
      assert.ok(p.desc && p.desc.length >= 8 && p.desc.length <= 140, `${p.id}: descrição`);
    }
  });
  test('burgers artesanais pedem ponto; lanches e hot dogs deixam tirar ingrediente', () => {
    const cat = (id) => MENU.categories.find((c) => c.id === id).products;
    for (const p of cat('burgers')) assert.ok(p.groups.includes('ponto') && p.groups.includes('tirar'), p.id);
    for (const p of cat('hot-dogs')) assert.ok(p.groups.includes('tirar'), p.id);
    for (const p of cat('lanches')) if (p.id !== 'misto-quente') assert.ok(p.groups.includes('tirar'), p.id);
  });
  test('grupos obrigatórios onde a cozinha precisa decidir (RN05)', () => {
    const need = { 'bolinhas-sortidas': 'sabores', 'combo-fritas-refri': 'refri', suco: 'sabor-suco' };
    for (const [pid, gid] of Object.entries(need)) {
      const p = Core.getProduct(MENU, pid);
      const g = Core.resolveGroups(MENU, p).find((x) => x.id === gid);
      assert.ok(g && g.min >= 1, `${pid} precisa de ${gid}`);
    }
    for (const g of Object.values(MENU.groups)) assert.ok(g.min <= g.max && g.max <= g.options.length, g.title);
  });
  test('chopp marcado como alcoólico e nada mais (RN14)', () => {
    const alcohol = products.filter((p) => p.alcohol).map((p) => p.id).sort();
    assert.deepEqual(alcohol, ['chopp-hazy', 'chopp-pilsen']);
  });
  test('4 a 8 destaques', () => {
    const f = products.filter((p) => p.featured).length;
    assert.ok(f >= 4 && f <= 8, String(f));
  });
  test('dados da loja sem inscrição estadual e sem e-mail de terceiro (SEG05)', () => {
    const s = JSON.stringify(MENU.store);
    assert.ok(!/344088341114/.test(s));
    assert.ok(!/edivaldo|uol\.com/i.test(s));
    assert.equal(MENU.store.cnpj, '21.232.263/0001-04');
  });
});
