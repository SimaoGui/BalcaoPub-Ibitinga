// Testes da lógica pura (src/core.js). Escritos antes da implementação (TDD).
// Cada teste cita o ID do requisito que cobre.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Core = require('../../src/core.js');
const MENU = require('../../src/data.js');

const nb = (s) => s.replace(/ /g, ' ');
const brt = (iso) => new Date(iso + '-03:00'); // horário de Brasília (sem horário de verão)

describe('formatação e entrada (RN09, SEG04)', () => {
  test('formata centavos em reais', () => {
    assert.equal(nb(Core.formatBRL(5800)), 'R$ 58,00');
    assert.equal(nb(Core.formatBRL(4490)), 'R$ 44,90');
    assert.equal(nb(Core.formatBRL(350)), 'R$ 3,50');
    assert.equal(nb(Core.formatBRL(0)), 'R$ 0,00');
  });
  test('quantidade fica entre 1 e 20 e é inteira (RN10)', () => {
    assert.equal(Core.QTY_MIN, 1);
    assert.equal(Core.QTY_MAX, 20);
    assert.equal(Core.clampQty(0), 1);
    assert.equal(Core.clampQty(-5), 1);
    assert.equal(Core.clampQty(21), 20);
    assert.equal(Core.clampQty(999999), 20);
    assert.equal(Core.clampQty(2.7), 2);
    assert.equal(Core.clampQty('abc'), 1);
    assert.equal(Core.clampQty(NaN), 1);
    assert.equal(Core.clampQty(Infinity), 1);
  });
  test('observação é limpa e limitada a 140 caracteres (RN07)', () => {
    assert.equal(Core.sanitizeNote('  Sem\u0000 sal\n\n na   batata  '), 'Sem sal na batata');
    assert.equal(Core.sanitizeNote('a'.repeat(300)).length, 140);
    assert.equal(Core.sanitizeNote(undefined), '');
    assert.equal(Core.sanitizeNote(null), '');
    assert.equal(Core.NOTE_MAX, 140);
  });
  test('escapa HTML (SEG01)', () => {
    assert.equal(Core.escapeHTML('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
    assert.equal(Core.escapeHTML(42), '42');
  });
  test('valida e formata WhatsApp brasileiro (SEG04)', () => {
    assert.equal(Core.validatePhone('(16) 99123-4567'), true);
    assert.equal(Core.validatePhone('16 3342-1234'), true);
    assert.equal(Core.validatePhone('1699123'), false);
    assert.equal(Core.validatePhone('(16) 89123-4567'), false); // celular começa com 9
    assert.equal(Core.validatePhone('(01) 99123-4567'), false);
    assert.equal(Core.validatePhone(''), false);
    assert.equal(Core.formatPhone('16991234567'), '(16) 99123-4567');
    assert.equal(Core.formatPhone('1633421234'), '(16) 3342-1234');
    assert.equal(Core.formatPhone('169'), '(16) 9');
  });
  test('lê valores digitados em reais', () => {
    assert.equal(Core.parseMoney('50'), 5000);
    assert.equal(Core.parseMoney('50,5'), 5050);
    assert.equal(Core.parseMoney('R$ 1.234,56'), 123456);
    assert.equal(Core.parseMoney(''), null);
    assert.ok(Number.isNaN(Core.parseMoney('abc')));
  });
});

describe('busca (UX04)', () => {
  test('ignora acento e maiúscula', () => {
    const ids = Core.searchProducts(MENU, 'agua');
    assert.ok(ids.includes('agua-na-boca'));
    assert.ok(ids.includes('agua'));
    assert.ok(ids.includes('agua-gas'));
    assert.deepEqual(Core.searchProducts(MENU, 'PUDIM').sort(), ['pudim-doce-leite', 'pudim-leite', 'pudim-ninho']);
  });
  test('procura na descrição e na seção', () => {
    const ids = Core.searchProducts(MENU, 'catupiry');
    assert.ok(ids.includes('batata-catupiry-bacon-cheddar'));
    assert.ok(ids.includes('coxinha'));
    assert.ok(Core.searchProducts(MENU, 'refri').includes('coca-lata'));
  });
  test('todas as palavras precisam bater pelo início', () => {
    assert.deepEqual(Core.searchProducts(MENU, 'x bacon'), ['x-bacon']);
    assert.deepEqual(Core.searchProducts(MENU, 'x-bacon'), ['x-bacon']);
  });
  test('busca vazia devolve tudo; busca sem resultado devolve vazio', () => {
    const total = MENU.categories.reduce((n, c) => n + c.products.length, 0);
    assert.equal(Core.searchProducts(MENU, '   ').length, total);
    assert.deepEqual(Core.searchProducts(MENU, 'zzzz'), []);
  });
});

describe('escolhas do item (RN05, RN06, RN08)', () => {
  const onion = Core.getProduct(MENU, 'onion-bbq-duplo');
  test('burger artesanal exige ponto da carne', () => {
    const sel = Core.defaultSelection(MENU, onion);
    const r = Core.validateSelection(MENU, onion, sel);
    assert.equal(r.ok, false);
    assert.ok(r.errors.ponto);
    sel.ponto = ['ao-ponto'];
    assert.equal(Core.validateSelection(MENU, onion, sel).ok, true);
  });
  test('grupos têm regras claras', () => {
    const groups = Core.resolveGroups(MENU, onion);
    const ids = groups.map((g) => g.id);
    assert.deepEqual(ids, ['ponto', 'tirar', 'turbine', 'combo']);
    const tirar = groups.find((g) => g.id === 'tirar');
    assert.ok(tirar.options.some((o) => o.label === 'Sem cheddar'));
    assert.ok(tirar.options.every((o) => o.price === 0));
    const combo = groups.find((g) => g.id === 'combo');
    assert.equal(combo.kind, 'single');
    assert.deepEqual(combo.defaultIds, ['sem-combo']);
  });
  test('rejeita opção inexistente, repetida ou acima do máximo', () => {
    const bol = Core.getProduct(MENU, 'bolinhas-sortidas');
    const ok = Core.validateSelection(MENU, bol, { sabores: ['provolone', 'bacalhau'] });
    assert.equal(ok.ok, true);
    assert.equal(Core.validateSelection(MENU, bol, { sabores: [] }).ok, false);
    assert.equal(Core.validateSelection(MENU, bol, { sabores: ['provolone', 'bacalhau', 'gorgonzola'] }).ok, false);
    assert.equal(Core.validateSelection(MENU, bol, { sabores: ['provolone', 'provolone'] }).ok, false);
    assert.equal(Core.validateSelection(MENU, bol, { sabores: ['pizza'] }).ok, false);
    assert.equal(Core.validateSelection(MENU, bol, { sabores: ['provolone'], invasor: ['x'] }).ok, false);
  });
  test('preço unitário vem do catálogo (RN09)', () => {
    const sel = { ponto: ['ao-ponto'], tirar: ['sem-cheddar'], turbine: ['bacon', 'ovo'], combo: ['combo-coca'] };
    assert.equal(Core.unitPrice(MENU, onion, sel), 5800 + 1300 + 400 + 1500);
  });
  test('descreve as escolhas como a cozinha lê', () => {
    const sel = { ponto: ['ao-ponto'], tirar: ['sem-cheddar'], turbine: ['bacon'], combo: ['sem-combo'] };
    assert.deepEqual(Core.describeSelection(MENU, onion, sel), ['Ao ponto', 'Sem cheddar', '+ Bacon']);
    const combo = { ...sel, combo: ['combo-fanta-uva'] };
    assert.ok(Core.describeSelection(MENU, onion, combo).includes('Combo: fritas + Fanta Uva lata'));
  });
});

describe('sacola (RN09–RN12, RN15)', () => {
  const onionItem = (over = {}) => ({ productId: 'onion-bbq-duplo', selection: { ponto: ['ao-ponto'], turbine: ['bacon'], combo: ['sem-combo'] }, note: '', qty: 1, ...over });
  test('adiciona e soma itens iguais (RN11)', () => {
    let cart = Core.cartAdd(MENU, [], onionItem());
    cart = Core.cartAdd(MENU, cart, onionItem({ qty: 2 }));
    assert.equal(cart.length, 1);
    assert.equal(cart[0].qty, 3);
    cart = Core.cartAdd(MENU, cart, onionItem({ note: 'bem quente' }));
    assert.equal(cart.length, 2);
  });
  test('ordem das opções não cria linha nova', () => {
    let cart = Core.cartAdd(MENU, [], onionItem({ selection: { ponto: ['ao-ponto'], turbine: ['bacon', 'ovo'] } }));
    cart = Core.cartAdd(MENU, cart, onionItem({ selection: { turbine: ['ovo', 'bacon'], ponto: ['ao-ponto'] } }));
    assert.equal(cart.length, 1);
    assert.equal(cart[0].qty, 2);
  });
  test('soma não passa de 20 (RN10)', () => {
    let cart = Core.cartAdd(MENU, [], onionItem({ qty: 15 }));
    cart = Core.cartAdd(MENU, cart, onionItem({ qty: 15 }));
    assert.equal(cart[0].qty, 20);
  });
  test('recusa item inválido', () => {
    assert.throws(() => Core.cartAdd(MENU, [], { productId: 'onion-bbq-duplo', selection: {}, qty: 1 }));
    assert.throws(() => Core.cartAdd(MENU, [], { productId: 'nao-existe', selection: {}, qty: 1 }));
  });
  test('não altera a sacola original (imutável)', () => {
    const cart = Core.cartAdd(MENU, [], onionItem());
    const snapshot = JSON.stringify(cart);
    Core.cartSetQty(cart, cart[0].key, 5);
    Core.cartRemove(cart, cart[0].key);
    assert.equal(JSON.stringify(cart), snapshot);
  });
  test('muda quantidade, remove e substitui', () => {
    let cart = Core.cartAdd(MENU, [], onionItem());
    const key = cart[0].key;
    cart = Core.cartSetQty(cart, key, 4);
    assert.equal(cart[0].qty, 4);
    cart = Core.cartSetQty(cart, key, 0);
    assert.equal(cart[0].qty, 1);
    cart = Core.cartReplace(MENU, cart, key, onionItem({ selection: { ponto: ['bem-passado'], combo: ['sem-combo'] }, qty: 2 }));
    assert.equal(cart.length, 1);
    assert.equal(Core.unitPrice(MENU, Core.getProduct(MENU, 'onion-bbq-duplo'), cart[0].selection), 5800);
    assert.equal(cart[0].qty, 2);
    cart = Core.cartRemove(cart, cart[0].key);
    assert.equal(cart.length, 0);
  });
  test('totais com taxa e pedido mínimo (RN12)', () => {
    let cart = Core.cartAdd(MENU, [], onionItem({ qty: 2 }));
    const ent = Core.cartTotals(MENU, cart, 'entrega');
    assert.equal(ent.count, 2);
    assert.equal(ent.subtotal, 14200);
    assert.equal(ent.fee, MENU.store.delivery.fee);
    assert.equal(ent.total, 14200 + MENU.store.delivery.fee);
    assert.equal(ent.meetsMinimum, true);
    const ret = Core.cartTotals(MENU, cart, 'retirada');
    assert.equal(ret.fee, 0);
    assert.equal(ret.total, 14200);
    const small = Core.cartAdd(MENU, [], { productId: 'coca-lata', selection: {}, qty: 1 });
    const t = Core.cartTotals(MENU, small, 'entrega');
    assert.equal(t.meetsMinimum, false);
    assert.equal(t.missing, MENU.store.delivery.minimum - 700);
    assert.equal(Core.cartTotals(MENU, small, 'retirada').meetsMinimum, true);
  });
  test('revalida sacola salva (RN15)', () => {
    const good = Core.cartAdd(MENU, [], onionItem())[0];
    const raw = [
      good,
      { productId: 'fantasma', selection: {}, qty: 1 },
      { productId: 'onion-bbq-duplo', selection: { ponto: ['cru'] }, qty: 1 },
      { productId: 'coca-lata', selection: {}, qty: 9999, note: '<b>x</b>' },
      'lixo',
      null,
    ];
    const { cart, dropped } = Core.revalidateCart(MENU, raw);
    assert.equal(cart.length, 2);
    assert.equal(dropped, 4);
    assert.equal(cart[1].qty, 20);
    assert.equal(Core.revalidateCart(MENU, 'não é lista').cart.length, 0);
  });
  test('detecta bebida alcoólica (RN14)', () => {
    const cart = Core.cartAdd(MENU, [], { productId: 'chopp-pilsen', selection: {}, qty: 1 });
    assert.equal(Core.cartHasAlcohol(MENU, cart), true);
    assert.equal(Core.cartHasAlcohol(MENU, Core.cartAdd(MENU, [], { productId: 'coca-lata', selection: {}, qty: 1 })), false);
  });
});

describe('status da loja (RN13)', () => {
  const S = MENU.store;
  test('sexta 20h: aberto, fecha à 0h30', () => {
    const s = Core.storeStatus(S, brt('2026-12-04T20:00:00'));
    assert.equal(s.open, true);
    assert.equal(s.detail, 'fecha à 0h30');
  });
  test('sábado 0h15 ainda é o turno de sexta', () => {
    const s = Core.storeStatus(S, brt('2026-12-05T00:15:00'));
    assert.equal(s.open, true);
  });
  test('sábado 0h45: fechado, abre hoje às 18h', () => {
    const s = Core.storeStatus(S, brt('2026-12-05T00:45:00'));
    assert.equal(s.open, false);
    assert.equal(s.detail, 'abre hoje às 18h');
  });
  test('segunda: fechado, abre amanhã', () => {
    const s = Core.storeStatus(S, brt('2026-12-07T15:00:00'));
    assert.equal(s.open, false);
    assert.equal(s.detail, 'abre amanhã às 18h');
  });
  test('domingo 23h30: abre só na terça', () => {
    const s = Core.storeStatus(S, brt('2026-12-06T23:30:00'));
    assert.equal(s.open, false);
    assert.equal(s.detail, 'abre terça às 18h');
  });
  test('terça 17h59 fechado; 18h aberto, fecha às 23h30', () => {
    assert.equal(Core.storeStatus(S, brt('2026-12-08T17:59:00')).open, false);
    const s = Core.storeStatus(S, brt('2026-12-08T18:00:00'));
    assert.equal(s.open, true);
    assert.equal(s.detail, 'fecha às 23h30');
  });
  test('formata horas como se fala', () => {
    assert.equal(Core.formatHour('18:00'), '18h');
    assert.equal(Core.formatHour('23:30'), '23h30');
    assert.equal(Core.formatHour('00:30'), '0h30');
  });
});

describe('fechamento do pedido (RN12, RN14, RN16, SEG04)', () => {
  const burger = { productId: 'onion-bbq-duplo', selection: { ponto: ['ao-ponto'], tirar: ['sem-cheddar'], turbine: ['bacon'], combo: ['sem-combo'] }, note: 'Capricha no molho', qty: 2 };
  const cart = Core.cartAdd(MENU, [], burger);
  const valid = { mode: 'entrega', name: 'Maria Souza', phone: '(16) 99123-4567', street: 'Rua das Flores, 120', district: 'Centro', reference: '', payment: 'pix', change: '', note: '', adult: false };

  test('formulário vazio aponta todos os campos', () => {
    const r = Core.validateCheckout(MENU, cart, {});
    assert.equal(r.ok, false);
    for (const f of ['mode', 'name', 'phone', 'payment']) assert.ok(r.errors[f], f);
  });
  test('entrega exige endereço; retirada não', () => {
    const r = Core.validateCheckout(MENU, cart, { ...valid, street: '', district: '' });
    assert.ok(r.errors.street && r.errors.district);
    assert.equal(Core.validateCheckout(MENU, cart, { ...valid, mode: 'retirada', street: '', district: '' }).ok, true);
  });
  test('telefone inválido é recusado', () => {
    assert.ok(Core.validateCheckout(MENU, cart, { ...valid, phone: '123' }).errors.phone);
  });
  test('troco precisa cobrir o total', () => {
    const r = Core.validateCheckout(MENU, cart, { ...valid, payment: 'dinheiro', change: '10,00' });
    assert.ok(r.errors.change);
    assert.equal(Core.validateCheckout(MENU, cart, { ...valid, payment: 'dinheiro', change: '200' }).ok, true);
    assert.equal(Core.validateCheckout(MENU, cart, { ...valid, payment: 'dinheiro', change: '' }).ok, true);
  });
  test('pedido mínimo na entrega', () => {
    const small = Core.cartAdd(MENU, [], { productId: 'coca-lata', selection: {}, qty: 1 });
    assert.ok(Core.validateCheckout(MENU, small, valid).errors.minimum);
    assert.equal(Core.validateCheckout(MENU, small, { ...valid, mode: 'retirada' }).ok, true);
  });
  test('sacola vazia não fecha', () => {
    assert.ok(Core.validateCheckout(MENU, [], valid).errors.cart);
  });
  test('chopp exige confirmação de maioridade (RN14)', () => {
    const c = Core.cartAdd(MENU, cart, { productId: 'chopp-hazy', selection: {}, qty: 1 });
    assert.ok(Core.validateCheckout(MENU, c, valid).errors.adult);
    assert.equal(Core.validateCheckout(MENU, c, { ...valid, adult: true }).ok, true);
  });
  test('comanda traz tudo o que a cozinha precisa (RN16)', () => {
    const t = Core.buildTicket(MENU, cart, valid, 'BP-TESTE');
    assert.match(t, /BP-TESTE/);
    assert.match(t, /2x Onion BBQ Duplo/);
    assert.match(t, /Ao ponto/);
    assert.match(t, /SEM CHEDDAR/);
    assert.match(t, /\+ Bacon/);
    assert.match(t, /Obs\.: Capricha no molho/);
    assert.match(t, /Entrega/);
    assert.match(t, /Rua das Flores, 120/);
    assert.match(t, /Pix/);
    assert.match(nb(t), /Total: R\$ 148,00/);
  });
  test('código do pedido é curto e sem caracteres ambíguos', () => {
    const code = Core.makeOrderCode();
    assert.match(code, /^BP-[2-9A-HJ-NP-Z]{5}$/);
  });
});
