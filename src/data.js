/* Catálogo do Balcão Pub para os protótipos.
 * Origem: os 83 produtos reais do site atual (cardapio_extraido.csv, 06/12/2026).
 * `src` = product_id original; preços em centavos, iguais aos do site atual.
 * Dados da loja marcados como EXEMPLO precisam ser confirmados com o dono. */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.MENU = data;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var store = {
    name: 'Balcão Pub',
    city: 'Ibitinga – SP',
    tagline: 'Burger artesanal, porção caprichada e chopp gelado. Pede aí que a gente prepara.',
    address: 'Av. Engenheiro Ivanil Francischini – Jardim das Paineiras II',
    cityLine: 'Ibitinga – SP · CEP 14948-040',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Avenida%20Engenheiro%20Ivanil%20Francischini%2C%20Jardim%20das%20Paineiras%20II%2C%20Ibitinga%20SP',
    legalName: '21.232.263 Thiago Ribeiro da Silva',
    cnpj: '21.232.263/0001-04',
    timezone: 'America/Sao_Paulo',
    // EXEMPLO: horário de funcionamento (0 = domingo). Fechamento menor que abertura = passa da meia-noite.
    hours: {
      0: [['18:00', '23:00']],
      1: [],
      2: [['18:00', '23:30']],
      3: [['18:00', '23:30']],
      4: [['18:00', '23:30']],
      5: [['18:00', '00:30']],
      6: [['18:00', '00:30']]
    },
    // EXEMPLO: tempos, taxa e mínimo
    delivery: { etaMin: 40, etaMax: 60, fee: 600, minimum: 3000 },
    pickup: { etaMin: 20, etaMax: 30 },
    payments: [
      { id: 'pix', label: 'Pix', hint: 'Chave enviada no WhatsApp ao confirmar' },
      { id: 'cartao', label: 'Cartão', hint: 'Crédito ou débito na entrega ou no balcão' },
      { id: 'dinheiro', label: 'Dinheiro', hint: 'Diga se precisa de troco' }
    ],
    // EXEMPLO: contatos (o protótipo não abre conversa real)
    whatsapp: '(16) 99999-0000',
    instagram: '@balcaopub'
  };

  /* Biblioteca única de adicionais: um preço por ingrediente em toda a loja (resolve RN03).
   * Preço = valor avulso da antiga categoria OPCIONAIS. */
  var addons = {
    hamburguer: { label: 'Hambúrguer artesanal 150 g', price: 1300, src: [67], section: 'Carnes' },
    bacon: { label: 'Bacon', price: 1300, src: [63], section: 'Carnes' },
    'meia-bacon': { label: 'Meia porção de bacon', price: 800, src: [80], section: 'Carnes' },
    salsicha: { label: 'Salsicha', price: 300, src: [93], section: 'Carnes' },
    ovo: { label: 'Ovo', price: 400, src: [85], section: 'Carnes' },
    presunto: { label: 'Presunto', price: 500, src: [86], section: 'Carnes' },
    cheddar: { label: 'Cheddar', price: 1000, src: [87], section: 'Queijos' },
    mucarela: { label: 'Muçarela', price: 1000, src: [88], section: 'Queijos' },
    prato: { label: 'Queijo prato', price: 1000, src: [89], section: 'Queijos' },
    requeijao: { label: 'Requeijão cremoso', price: 800, src: [90], section: 'Queijos' },
    ketchup: { label: 'Ketchup', price: 300, src: [115], section: 'Molhos' },
    maionese: { label: 'Maionese', price: 300, src: [83], section: 'Molhos' },
    barbecue: { label: 'Molho barbecue', price: 300, src: [82], section: 'Molhos' },
    aneis: { label: 'Anéis de cebola', price: 400, src: [84], section: 'Extras' },
    cebola: { label: 'Cebola', price: 400, src: [68], section: 'Extras' },
    picles: { label: 'Picles', price: 300, src: [103], section: 'Extras' },
    'batata-palha': { label: 'Batata palha', price: 300, src: [69], section: 'Extras' },
    chips: { label: 'Chips de batata', price: 300, src: [69], section: 'Extras' },
    'alface-tomate': { label: 'Alface e tomate', price: 500, src: [91], section: 'Extras' },
    'pao-brioche': { label: 'Pão brioche extra', price: 400, src: [24], section: 'Extras' },
    'pao-hamburguer': { label: 'Pão de hambúrguer extra', price: 400, src: [43], section: 'Extras' },
    gelo: { label: 'Copo com gelo', price: 200, src: [105] },
    'gelo-limao': { label: 'Copo com gelo e limão', price: 200, src: [26] },
    limao: { label: 'Limão espremido', price: 350, src: [104] }
  };

  var turbineBase = ['hamburguer', 'bacon', 'meia-bacon', 'salsicha', 'ovo', 'presunto', 'cheddar', 'mucarela', 'prato', 'requeijao', 'ketchup', 'maionese', 'barbecue', 'aneis', 'cebola', 'picles', 'batata-palha', 'chips', 'alface-tomate'];
  function addonOptions(ids) { return ids.map(function (id) { return { id: id, addon: id }; }); }
  var cans = [
    ['coca', 'Coca-Cola lata'], ['coca-zero', 'Coca-Cola Zero lata'], ['fanta-laranja', 'Fanta Laranja lata'],
    ['fanta-uva', 'Fanta Uva lata'], ['sprite', 'Sprite lata'], ['sprite-zero', 'Sprite Zero lata']
  ];

  var groups = {
    ponto: {
      title: 'Ponto da carne', kind: 'single', min: 1, max: 1,
      options: [
        { id: 'mal-passado', label: 'Mal passado', price: 0 },
        { id: 'ao-ponto', label: 'Ao ponto', price: 0 },
        { id: 'bem-passado', label: 'Bem passado', price: 0 }
      ]
    },
    'turbine-artesanal': {
      id: 'turbine', title: 'Turbine seu lanche', kind: 'multi', min: 0, max: 20,
      options: addonOptions(turbineBase.concat(['pao-brioche']))
    },
    'turbine-tradicional': {
      id: 'turbine', title: 'Turbine seu lanche', kind: 'multi', min: 0, max: 20,
      options: addonOptions(turbineBase.concat(['pao-hamburguer']))
    },
    combo: {
      title: 'Quer fazer um combo?', hint: 'Fritas individual + refri lata por mais R$ 15', kind: 'single', min: 1, max: 1, defaults: ['sem-combo'],
      options: [{ id: 'sem-combo', label: 'Não, só o lanche', price: 0, silent: true }].concat(cans.map(function (c) {
        return { id: 'combo-' + c[0], label: 'Fritas + ' + c[1], ticket: 'Combo: fritas + ' + c[1], price: 1500 };
      }))
    },
    refri: {
      title: 'Refri do combo', prefix: 'Refri', kind: 'single', min: 1, max: 1,
      options: cans.map(function (c) { return { id: c[0], label: c[1], price: 0 }; })
    },
    sabores: {
      title: 'Sabores', prefix: 'Sabores', hint: '12 bolinhas no total; com 2 sabores, vêm 6 de cada', kind: 'multi', min: 1, max: 2,
      options: [
        { id: 'provolone', label: 'Provolone', price: 0 },
        { id: 'gorgonzola', label: 'Gorgonzola', price: 0 },
        { id: 'costela-gorgonzola', label: 'Costela com gorgonzola', price: 0 },
        { id: 'carne-seca', label: 'Carne-seca', price: 0 },
        { id: 'bacalhau', label: 'Bacalhau', price: 0 }
      ]
    },
    'sabor-suco': {
      title: 'Sabor do suco', prefix: 'Sabor', kind: 'single', min: 1, max: 1,
      options: [
        { id: 'laranja', label: 'Laranja', price: 0 },
        { id: 'uva', label: 'Uva', price: 0 },
        { id: 'maracuja', label: 'Maracujá', price: 0 }
      ]
    },
    'bebida-extra': {
      id: 'extras', title: 'Para acompanhar', kind: 'multi', min: 0, max: 3,
      options: addonOptions(['gelo', 'gelo-limao', 'limao'])
    }
  };

  var burgerGroups = ['ponto', 'tirar', 'turbine-artesanal', 'combo'];
  var classicGroups = ['tirar', 'turbine-tradicional', 'combo'];
  var drink = ['bebida-extra'];

  function p(id, src, name, price, desc, extra) {
    var o = { id: id, src: [src], name: name, price: price, desc: desc };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  var categories = [
    {
      id: 'burgers', name: 'Burgers artesanais', icon: 'burger',
      blurb: 'Pão brioche e hambúrguer artesanal de 150 g, no ponto que você pedir.',
      products: [
        p('onion-bbq-duplo', 64, 'Onion BBQ Duplo', 5800, 'Dois hambúrgueres de 150 g, cheddar, molho barbecue e anéis de cebola crocantes no pão brioche.', { groups: burgerGroups, remove: ['Cheddar', 'Molho barbecue', 'Anéis de cebola'], featured: true, tag: 'Mais pedido' }),
        p('duplo-cheddar-bacon', 23, 'Duplo Cheddar Bacon', 5800, 'Dois hambúrgueres de 150 g, bacon crocante e cheddar no pão brioche.', { groups: burgerGroups, remove: ['Bacon', 'Cheddar'], featured: true }),
        p('turbo', 21, 'Turbo', 5800, 'Hambúrguer de 150 g, bacon, muçarela, queijo prato, cheddar, requeijão e anéis de cebola no pão brioche.', { groups: burgerGroups, remove: ['Bacon', 'Muçarela', 'Queijo prato', 'Cheddar', 'Requeijão', 'Anéis de cebola'] }),
        p('bbq-bacon', 22, 'BBQ Bacon', 4900, 'Hambúrguer de 150 g, bacon, cheddar, tomate, picles e molho barbecue no pão brioche.', { groups: burgerGroups, remove: ['Bacon', 'Cheddar', 'Tomate', 'Picles', 'Molho barbecue'] }),
        p('classico', 52, 'Clássico da Casa', 4500, 'Hambúrguer de 150 g, muçarela, picles, tomate e cebola no pão brioche.', { groups: burgerGroups, remove: ['Muçarela', 'Picles', 'Tomate', 'Cebola'] }),
        p('smash-salada', 59, 'Smash Salada', 3700, 'Hambúrguer de 150 g, cheddar, alface e tomate no pão brioche.', { groups: burgerGroups, remove: ['Cheddar', 'Alface', 'Tomate'] }),
        p('cheddar-burger', 65, 'Cheddar Burger', 3500, 'O essencial bem feito: hambúrguer de 150 g e cheddar derretido no pão brioche.', { groups: burgerGroups, remove: ['Cheddar'] })
      ]
    },
    {
      id: 'lanches', name: 'Lanches tradicionais', icon: 'sandwich',
      blurb: 'Os clássicos da chapa, no pão de hambúrguer.',
      products: [
        p('agua-na-boca', 61, 'Água na Boca', 5000, 'O completão da casa: hambúrguer de 150 g, duas salsichas, presunto, muçarela, alface e tomate.', { groups: classicGroups, remove: ['Salsicha', 'Presunto', 'Muçarela', 'Alface', 'Tomate'] }),
        p('x-bacon', 44, 'X-Bacon', 5000, 'Hambúrguer de 150 g, bacon, muçarela, alface e tomate.', { groups: classicGroups, remove: ['Bacon', 'Muçarela', 'Alface', 'Tomate'] }),
        p('x-egg', 98, 'X-Egg', 3900, 'Hambúrguer de 150 g, ovo, muçarela, alface e tomate.', { groups: classicGroups, remove: ['Ovo', 'Muçarela', 'Alface', 'Tomate'] }),
        p('x-salada', 60, 'X-Salada', 3700, 'Hambúrguer de 150 g, muçarela, alface e tomate.', { groups: classicGroups, remove: ['Muçarela', 'Alface', 'Tomate'] }),
        p('x-burger', 97, 'X-Burger', 3300, 'Hambúrguer de 150 g e muçarela no pão de hambúrguer.', { groups: classicGroups, remove: ['Muçarela'] }),
        p('misto-quente', 81, 'Misto-Quente', 2800, 'Presunto e queijo derretido no pão de hambúrguer.', { groups: ['turbine-tradicional', 'combo'] })
      ]
    },
    {
      id: 'hot-dogs', name: 'Hot dogs', icon: 'hotdog',
      blurb: 'Duas salsichas no pão de hambúrguer, do simples ao turbinado.',
      products: [
        p('hot-dog-turbo', 78, 'Hot Dog Turbo', 4500, 'Duas salsichas, bacon, cebola, muçarela, queijo prato, cheddar e requeijão.', { groups: classicGroups, remove: ['Bacon', 'Cebola', 'Muçarela', 'Queijo prato', 'Cheddar', 'Requeijão'] }),
        p('hot-dog-rustico', 76, 'Hot Dog Rústico', 4500, 'Duas salsichas, bacon em tiras, queijo prato, requeijão, cebola, ketchup, maionese e chips de batata.', { groups: classicGroups, remove: ['Bacon', 'Queijo prato', 'Requeijão', 'Cebola', 'Ketchup', 'Maionese', 'Chips de batata'] }),
        p('hot-dog-bacon', 75, 'Hot Dog Bacon', 3500, 'Duas salsichas, bacon, cebola, muçarela, ketchup, maionese e batata palha.', { groups: classicGroups, remove: ['Bacon', 'Cebola', 'Muçarela', 'Ketchup', 'Maionese', 'Batata palha'] }),
        p('hot-dog-simples', 77, 'Hot Dog Simples', 3000, 'Duas salsichas, cebola, muçarela, ketchup, maionese e batata palha.', { groups: classicGroups, remove: ['Cebola', 'Muçarela', 'Ketchup', 'Maionese', 'Batata palha'] })
      ]
    },
    {
      id: 'porcoes', name: 'Porções e petiscos', icon: 'fries',
      blurb: 'Pra dividir com a mesa enquanto o chopp desce.',
      products: [
        p('batata-catupiry-bacon-cheddar', 101, 'Batata com Catupiry, bacon e cheddar', 5000, 'Batata frita coberta com Catupiry, bacon crocante e cheddar cremoso.', { featured: true, tag: 'Pra dividir' }),
        p('batata-da-casa', 100, 'Batata frita da casa', 3500, 'Porção de batata frita sequinha e dourada.'),
        p('panceta-tiras-guacamole', 17, 'Panceta em tiras com guacamole', 4490, 'Tiras de panceta crocante acompanhadas de guacamole.', { featured: true }),
        p('panceta-cubos', 5, 'Panceta em cubos', 5990, 'Cubos de panceta suína fritos até ficarem crocantes.'),
        p('bolinhas-sortidas', 3, 'Bolinhas – 12 unidades', 4490, 'Escolha 1 ou 2 sabores: provolone, gorgonzola, costela com gorgonzola, carne-seca ou bacalhau.', { groups: ['sabores'], featured: true }),
        p('bolinha-carne-seca', 113, 'Bolinha de carne-seca – 12 unidades', 2900, '12 bolinhas de carne-seca, crocantes por fora e bem recheadas.', { promo: true }),
        p('coxinha', 4, 'Coxinha de frango com Catupiry – 12 unidades', 4490, '12 coxinhas de frango com Catupiry.'),
        p('aneis-cebola', 51, 'Anéis de cebola', 3990, 'Anéis de cebola empanados, crocantes por fora e macios por dentro.'),
        p('nuggets', 50, 'Nuggets', 3990, 'Porção de nuggets empanados e crocantes.')
      ]
    },
    {
      id: 'pratos', name: 'Pratos e acompanhamentos', icon: 'plate',
      blurb: 'Monte seu prato ou complete o lanche.',
      products: [
        p('combo-fritas-refri', 70, 'Fritas + refri lata', 1500, 'Porção individual de fritas com um refrigerante lata à sua escolha.', { groups: ['refri'] }),
        p('fritas-individual', 45, 'Fritas individual', 1500, 'Porção individual de batata frita.'),
        p('file-bovino', 73, 'Filé bovino', 1300, 'Porção de filé bovino.'),
        p('file-frango', 74, 'Filé de frango', 1200, 'Porção de filé de frango.'),
        p('bisteca', 66, 'Bisteca suína', 1200, 'Uma bisteca suína.'),
        p('arroz-bacon', 112, 'Arroz com bacon', 1800, 'Arroz soltinho refogado com bacon.'),
        p('arroz', 62, 'Arroz', 1200, 'Porção de arroz branco soltinho.'),
        p('feijao', 72, 'Feijão', 1000, 'Porção de feijão temperado.'),
        p('farofa', 71, 'Farofa', 700, 'Porção de farofa da casa.'),
        p('legumes', 79, 'Legumes', 700, 'Porção de legumes.'),
        p('salada', 92, 'Salada', 500, 'Porção de salada fresca.'),
        p('ovo-frito', 46, 'Ovo frito', 400, 'Um ovo frito na hora.')
      ]
    },
    {
      id: 'chopp', name: 'Chopp', icon: 'beer', adult: true,
      blurb: 'Jarra de 1 litro, tirada na hora. Venda proibida para menores de 18 anos.',
      products: [
        p('chopp-hazy', 110, 'Chopp Hazy IPA – 1 litro', 5000, 'Turvo, aromático e cítrico, com amargor suave. Bem gelado.', { alcohol: true, featured: true }),
        p('chopp-pilsen', 102, 'Chopp Pilsen – 1 litro', 2000, 'Leve, claro e refrescante. O clássico do balcão.', { alcohol: true })
      ]
    },
    {
      id: 'bebidas', name: 'Bebidas', icon: 'soda',
      blurb: 'Refrigerantes, águas, suco e energético, sempre gelados.',
      products: [
        p('coca-lata', 32, 'Coca-Cola lata 350 ml', 700, 'Bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('coca-zero-lata', 34, 'Coca-Cola Zero lata 350 ml', 700, 'Sem açúcar, bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('fanta-laranja-lata', 36, 'Fanta Laranja lata 350 ml', 700, 'Bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('fanta-uva-lata', 38, 'Fanta Uva lata 350 ml', 700, 'Bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('sprite-lata', 40, 'Sprite lata 350 ml', 700, 'Bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('sprite-zero-lata', 106, 'Sprite Zero lata 350 ml', 700, 'Sem açúcar, bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('schweppes', 41, 'Schweppes Tônica', 700, 'Água tônica bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('coca-600', 33, 'Coca-Cola 600 ml', 900, 'Garrafa bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('coca-zero-600', 35, 'Coca-Cola Zero 600 ml', 900, 'Sem açúcar, garrafa bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('fanta-laranja-600', 37, 'Fanta Laranja 600 ml', 900, 'Garrafa bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('sprite-600', 114, 'Sprite 600 ml', 900, 'Garrafa bem gelada.', { groups: drink, sub: 'Refrigerantes' }),
        p('coca-1l', 31, 'Coca-Cola 1 L', 1100, 'Pra dividir na mesa.', { groups: drink, sub: 'Refrigerantes' }),
        p('coca-15l', 30, 'Coca-Cola 1,5 L', 1600, 'Pra dividir na mesa.', { groups: drink, sub: 'Refrigerantes' }),
        p('agua', 28, 'Água sem gás 500 ml', 400, 'Água mineral gelada.', { groups: drink, sub: 'Águas, suco e energético' }),
        p('agua-gas', 29, 'Água com gás 500 ml', 400, 'Água mineral gaseificada gelada.', { groups: drink, sub: 'Águas, suco e energético' }),
        p('suco', 42, 'Suco 900 ml', 1600, 'Suco gelado na garrafa de 900 ml. Escolha o sabor.', { groups: ['sabor-suco'].concat(drink), sub: 'Águas, suco e energético' }),
        p('energetico', 25, 'Energético lata', 1500, 'Lata gelada; marca conforme disponibilidade do dia.', { groups: drink, sub: 'Águas, suco e energético' })
      ]
    },
    {
      id: 'sobremesas', name: 'Sobremesas', icon: 'dessert',
      blurb: 'Pudim feito na casa pra fechar a noite.',
      products: [
        p('pudim-leite', 49, 'Pudim de leite', 1400, 'Pudim de leite condensado com calda de caramelo.'),
        p('pudim-doce-leite', 47, 'Pudim de doce de leite', 1500, 'Pudim cremoso de doce de leite.'),
        p('pudim-ninho', 48, 'Pudim de Leite Ninho', 1600, 'Pudim cremoso de Leite Ninho.')
      ]
    }
  ];

  // Sugestões da sacola ("Peça também"): itens sem escolha obrigatória.
  var upsell = ['batata-da-casa', 'chopp-pilsen', 'pudim-leite', 'coca-lata'];

  return { store: store, addons: addons, groups: groups, categories: categories, upsell: upsell };
});
