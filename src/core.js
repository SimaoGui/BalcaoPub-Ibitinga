/* Lógica pura do cardápio: preços, escolhas, sacola, status da loja e fechamento.
 * Sem acesso ao DOM, para ser testada no Node (tests/unit/core.test.mjs). */
(function (root, factory) {
  var core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.Core = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var QTY_MIN = 1, QTY_MAX = 20, NOTE_MAX = 140;
  var WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

  function formatBRL(cents) { return BRL.format((Number(cents) || 0) / 100); }

  function escapeHTML(v) {
    return String(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function normalize(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function slug(s) { return normalize(s).replace(/ /g, '-'); }

  function clampQty(n) {
    var v = Math.trunc(Number(n));
    if (!Number.isFinite(v)) return QTY_MIN;
    return Math.min(QTY_MAX, Math.max(QTY_MIN, v));
  }

  function sanitizeNote(text) {
    if (text == null) return '';
    return String(text).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX);
  }

  /* ---------- catálogo ---------- */

  function allProducts(menu) {
    var out = [];
    menu.categories.forEach(function (c) { c.products.forEach(function (p) { out.push(p); }); });
    return out;
  }

  function getProduct(menu, id) {
    for (var i = 0; i < menu.categories.length; i++) {
      var ps = menu.categories[i].products;
      for (var j = 0; j < ps.length; j++) if (ps[j].id === id) return ps[j];
    }
    return null;
  }

  function categoryOf(menu, productId) {
    for (var i = 0; i < menu.categories.length; i++) {
      if (menu.categories[i].products.some(function (p) { return p.id === productId; })) return menu.categories[i];
    }
    return null;
  }

  function resolveGroups(menu, product) {
    return (product.groups || []).map(function (key) {
      if (key === 'tirar') {
        return {
          id: 'tirar', title: 'Quer tirar algo?', kind: 'multi', min: 0, max: (product.remove || []).length, defaultIds: [], removal: true,
          options: (product.remove || []).map(function (ing) {
            var label = 'Sem ' + ing.charAt(0).toLowerCase() + ing.slice(1);
            return { id: slug(label), label: label, price: 0, ticket: 'SEM ' + ing.toUpperCase() };
          })
        };
      }
      var g = menu.groups[key];
      return {
        id: g.id || key, title: g.title, hint: g.hint || '', prefix: g.prefix || '', kind: g.kind, min: g.min, max: g.max,
        defaultIds: (g.defaults || []).slice(),
        options: g.options.map(function (o) {
          if (o.addon) {
            var a = menu.addons[o.addon];
            return { id: o.id, label: a.label, price: a.price, section: a.section || '', addon: true };
          }
          return { id: o.id, label: o.label, price: o.price || 0, ticket: o.ticket || '', silent: !!o.silent };
        })
      };
    });
  }

  function defaultSelection(menu, product) {
    var sel = {};
    resolveGroups(menu, product).forEach(function (g) { sel[g.id] = g.defaultIds.slice(); });
    return sel;
  }

  /** Preenche padrões, ordena e remove vazios: duas escolhas iguais viram o mesmo objeto. */
  function normalizeSelection(menu, product, selection) {
    var groups = resolveGroups(menu, product), out = {};
    var src = selection && typeof selection === 'object' ? selection : {};
    groups.forEach(function (g) {
      var v = Array.isArray(src[g.id]) ? src[g.id].map(String) : g.defaultIds.slice();
      if (v.length) {
        var order = g.options.map(function (o) { return o.id; });
        out[g.id] = v.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
      }
    });
    return out;
  }

  function validateSelection(menu, product, selection) {
    var groups = resolveGroups(menu, product), errors = {};
    var src = selection && typeof selection === 'object' ? selection : {};
    var known = {};
    groups.forEach(function (g) { known[g.id] = true; });
    Object.keys(src).forEach(function (k) { if (!known[k]) errors[k] = 'Opção desconhecida.'; });
    var sel = normalizeSelection(menu, product, src);
    groups.forEach(function (g) {
      var picked = sel[g.id] || [];
      var ids = g.options.map(function (o) { return o.id; });
      var bad = picked.some(function (id) { return ids.indexOf(id) < 0; });
      var dup = picked.some(function (id, i) { return picked.indexOf(id) !== i; });
      if (bad || dup) errors[g.id] = 'Opção inválida.';
      else if (picked.length < g.min) errors[g.id] = g.kind === 'single' ? 'Escolha ' + article(g.title) + '.' : 'Escolha pelo menos ' + g.min + ' ' + (g.min === 1 ? 'opção' : 'opções') + ' em ' + g.title.toLowerCase() + '.';
      else if (picked.length > g.max) errors[g.id] = 'Escolha no máximo ' + g.max + '.';
    });
    return { ok: Object.keys(errors).length === 0, errors: errors, selection: sel };
  }

  function article(title) {
    var t = title.charAt(0).toLowerCase() + title.slice(1);
    return (/^(sabor|ponto|refri)/i.test(title) ? 'o ' : 'uma opção de ') + t;
  }

  function unitPrice(menu, product, selection) {
    var sel = normalizeSelection(menu, product, selection), total = product.price;
    resolveGroups(menu, product).forEach(function (g) {
      (sel[g.id] || []).forEach(function (id) {
        var o = g.options.find(function (x) { return x.id === id; });
        if (o) total += o.price;
      });
    });
    return total;
  }

  function describeSelection(menu, product, selection, forTicket) {
    var sel = normalizeSelection(menu, product, selection), out = [];
    resolveGroups(menu, product).forEach(function (g) {
      var picked = (sel[g.id] || []).map(function (id) { return g.options.find(function (o) { return o.id === id; }); }).filter(Boolean);
      picked = picked.filter(function (o) { return !o.silent; });
      if (!picked.length) return;
      if (g.prefix) { out.push(g.prefix + ': ' + picked.map(function (o) { return o.label; }).join(' e ')); return; }
      picked.forEach(function (o) {
        if (o.addon) out.push('+ ' + o.label);
        else if (o.ticket && (!g.removal || forTicket)) out.push(o.ticket);
        else out.push(o.label);
      });
    });
    return out;
  }

  /* ---------- busca ---------- */

  function searchProducts(menu, query) {
    var q = normalize(query);
    var all = [];
    menu.categories.forEach(function (c) {
      c.products.forEach(function (p) { all.push({ p: p, hay: normalize([p.name, p.desc, c.name, p.sub || ''].join(' ')).split(' ') }); });
    });
    if (!q) return all.map(function (x) { return x.p.id; });
    var tokens = q.split(' ');
    return all.filter(function (x) {
      return tokens.every(function (t) { return x.hay.some(function (w) { return w.indexOf(t) === 0; }); });
    }).map(function (x) { return x.p.id; });
  }

  /* ---------- sacola ---------- */

  function lineKey(productId, selection, note) {
    var keys = Object.keys(selection).sort();
    return productId + '|' + keys.map(function (k) { return k + ':' + selection[k].join(','); }).join(';') + '|' + note;
  }

  function makeLine(menu, item) {
    if (!item || typeof item !== 'object') throw new Error('Item inválido.');
    var product = getProduct(menu, item.productId);
    if (!product) throw new Error('Produto inexistente.');
    var v = validateSelection(menu, product, item.selection || {});
    if (!v.ok) throw new Error('Escolhas incompletas.');
    var note = sanitizeNote(item.note);
    return { key: lineKey(product.id, v.selection, note), productId: product.id, selection: v.selection, note: note, qty: clampQty(item.qty == null ? 1 : item.qty) };
  }

  function cartAdd(menu, cart, item) {
    var line = makeLine(menu, item), found = false;
    var next = (cart || []).map(function (l) {
      if (l.key !== line.key) return l;
      found = true;
      return Object.assign({}, l, { qty: clampQty(l.qty + line.qty) });
    });
    if (!found) next.push(line);
    return next;
  }

  function cartSetQty(cart, key, qty) {
    return cart.map(function (l) { return l.key === key ? Object.assign({}, l, { qty: clampQty(qty) }) : l; });
  }

  function cartRemove(cart, key) { return cart.filter(function (l) { return l.key !== key; }); }

  function cartReplace(menu, cart, key, item) {
    var line = makeLine(menu, item), out = [], merged = false;
    cart.forEach(function (l) {
      if (l.key === key) return;
      if (l.key === line.key) { out.push(Object.assign({}, l, { qty: clampQty(l.qty + line.qty) })); merged = true; return; }
      out.push(l);
    });
    if (!merged) {
      var idx = cart.findIndex(function (l) { return l.key === key; });
      out.splice(idx < 0 ? out.length : Math.min(idx, out.length), 0, line);
    }
    return out;
  }

  function lineTotal(menu, line) {
    var p = getProduct(menu, line.productId);
    return p ? unitPrice(menu, p, line.selection) * line.qty : 0;
  }

  function cartTotals(menu, cart, mode) {
    var subtotal = 0, count = 0;
    (cart || []).forEach(function (l) { subtotal += lineTotal(menu, l); count += l.qty; });
    var d = menu.store.delivery, isDelivery = mode === 'entrega';
    var fee = isDelivery && count > 0 ? d.fee : 0;
    var minimum = isDelivery ? d.minimum : 0;
    var missing = Math.max(0, minimum - subtotal);
    return { count: count, subtotal: subtotal, fee: fee, total: subtotal + fee, minimum: minimum, missing: missing, meetsMinimum: missing === 0 };
  }

  function revalidateCart(menu, raw) {
    var cart = [], dropped = 0;
    if (!Array.isArray(raw)) return { cart: cart, dropped: 0 };
    raw.forEach(function (item) {
      try { cart = cartAdd(menu, cart, item); } catch (e) { dropped++; }
    });
    return { cart: cart, dropped: dropped };
  }

  function cartHasAlcohol(menu, cart) {
    return (cart || []).some(function (l) { var p = getProduct(menu, l.productId); return !!(p && p.alcohol); });
  }

  /* ---------- horário ---------- */

  function toMinutes(hhmm) { var p = hhmm.split(':'); return Number(p[0]) * 60 + Number(p[1]); }

  function formatHour(hhmm) {
    var p = hhmm.split(':'), h = String(Number(p[0]));
    return p[1] === '00' ? h + 'h' : h + 'h' + p[1];
  }

  function at(hhmm) { var h = Number(hhmm.split(':')[0]); return (h <= 1 ? 'à ' : 'às ') + formatHour(hhmm); }

  function localParts(date, tz) {
    var f = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var parts = {};
    f.formatToParts(date).forEach(function (x) { parts[x.type] = x.value; });
    var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
    return { day: day, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  }

  function storeStatus(store, date) {
    var now = localParts(date || new Date(), store.timezone || 'America/Sao_Paulo');
    var hours = store.hours, prev = (now.day + 6) % 7;
    var i, s;
    for (i = 0; i < (hours[prev] || []).length; i++) {
      s = hours[prev][i];
      if (toMinutes(s[1]) <= toMinutes(s[0]) && now.minutes < toMinutes(s[1])) return { open: true, text: 'Aberto agora', detail: 'fecha ' + at(s[1]) };
    }
    for (i = 0; i < (hours[now.day] || []).length; i++) {
      s = hours[now.day][i];
      var o = toMinutes(s[0]), c = toMinutes(s[1]), cross = c <= o;
      if (now.minutes >= o && (cross || now.minutes < c)) return { open: true, text: 'Aberto agora', detail: 'fecha ' + at(s[1]) };
    }
    for (i = 0; i < (hours[now.day] || []).length; i++) {
      s = hours[now.day][i];
      if (toMinutes(s[0]) > now.minutes) return { open: false, text: 'Fechado agora', detail: 'abre hoje ' + at(s[0]) };
    }
    for (var d = 1; d <= 7; d++) {
      var day = (now.day + d) % 7, list = hours[day] || [];
      if (list.length) {
        var when = d === 1 ? 'amanhã' : WEEKDAYS[day];
        return { open: false, text: 'Fechado agora', detail: 'abre ' + when + ' ' + at(list[0][0]) };
      }
    }
    return { open: false, text: 'Fechado', detail: '' };
  }

  function weekSchedule(store) {
    var order = [1, 2, 3, 4, 5, 6, 0], names = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    return order.map(function (d) {
      var list = store.hours[d] || [];
      return { day: d, name: names[d], text: list.length ? list.map(function (s) { return formatHour(s[0]) + ' às ' + formatHour(s[1]); }).join(', ') : 'Fechado' };
    });
  }

  /* ---------- fechamento ---------- */

  function digits(s) { return String(s == null ? '' : s).replace(/\D+/g, ''); }

  function validatePhone(s) {
    var d = digits(s);
    if (d.length !== 10 && d.length !== 11) return false;
    if (d[0] === '0' || d[1] === '0') return false;
    if (d.length === 11 && d[2] !== '9') return false;
    if (d.length === 10 && !/[2-5]/.test(d[2])) return false;
    return true;
  }

  function formatPhone(s) {
    var d = digits(s).slice(0, 11);
    if (!d) return '';
    if (d.length <= 2) return '(' + d;
    var ddd = d.slice(0, 2), rest = d.slice(2);
    if (rest.length <= 4) return '(' + ddd + ') ' + rest;
    var split = d.length === 11 ? 5 : 4;
    return '(' + ddd + ') ' + rest.slice(0, split) + '-' + rest.slice(split);
  }

  function parseMoney(s) {
    var t = String(s == null ? '' : s).replace(/R\$|\s/g, '');
    if (!t) return null;
    if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+(\.\d{1,2})?$/.test(t)) return NaN;
    var n = /,/.test(t) ? t.replace(/\./g, '').replace(',', '.') : (/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
    return Math.round(Number(n) * 100);
  }

  function validateCheckout(menu, cart, form) {
    var f = form || {}, e = {};
    var mode = f.mode === 'entrega' || f.mode === 'retirada' ? f.mode : null;
    var totals = cartTotals(menu, cart, mode || 'retirada');
    if (!cart || !cart.length) e.cart = 'Sua sacola está vazia.';
    if (!mode) e.mode = 'Escolha entrega ou retirada.';
    var name = sanitizeNote(f.name);
    if (name.length < 2) e.name = 'Diga seu nome para a gente chamar.';
    if (!validatePhone(f.phone)) e.phone = 'Informe um WhatsApp com DDD, por exemplo (16) 99123-4567.';
    if (mode === 'entrega') {
      if (sanitizeNote(f.street).length < 3) e.street = 'Informe a rua e o número.';
      if (sanitizeNote(f.district).length < 2) e.district = 'Informe o bairro.';
      if (cart && cart.length && !totals.meetsMinimum) e.minimum = 'O pedido mínimo para entrega é ' + formatBRL(totals.minimum) + '. Faltam ' + formatBRL(totals.missing) + '.';
    }
    var pay = (menu.store.payments || []).some(function (p) { return p.id === f.payment; }) ? f.payment : null;
    if (!pay) e.payment = 'Escolha a forma de pagamento.';
    if (pay === 'dinheiro') {
      var change = parseMoney(f.change);
      if (change !== null && (Number.isNaN(change) || change < totals.total)) e.change = 'O troco precisa ser para um valor igual ou maior que ' + formatBRL(totals.total) + '.';
    }
    if (cartHasAlcohol(menu, cart) && f.adult !== true) e.adult = 'Confirme que você tem 18 anos ou mais para pedir chopp.';
    return { ok: Object.keys(e).length === 0, errors: e, totals: totals };
  }

  function buildTicket(menu, cart, form, code) {
    var f = form || {}, mode = f.mode === 'entrega' ? 'entrega' : 'retirada';
    var t = cartTotals(menu, cart, mode), L = [];
    L.push(menu.store.name.toUpperCase() + ' · PEDIDO ' + code);
    L.push(mode === 'entrega' ? 'Entrega' : 'Retirada no balcão');
    L.push('Cliente: ' + sanitizeNote(f.name) + ' · ' + formatPhone(f.phone));
    if (mode === 'entrega') {
      L.push('Endereço: ' + sanitizeNote(f.street) + ' · ' + sanitizeNote(f.district));
      if (sanitizeNote(f.reference)) L.push('Referência: ' + sanitizeNote(f.reference));
    }
    L.push('--------------------------------');
    cart.forEach(function (l) {
      var p = getProduct(menu, l.productId);
      if (!p) return;
      L.push(l.qty + 'x ' + p.name + '  ' + formatBRL(lineTotal(menu, l)));
      describeSelection(menu, p, l.selection, true).forEach(function (d) { L.push('   ' + d); });
      if (l.note) L.push('   Obs.: ' + l.note);
    });
    L.push('--------------------------------');
    L.push('Subtotal: ' + formatBRL(t.subtotal));
    if (t.fee) L.push('Taxa de entrega: ' + formatBRL(t.fee));
    L.push('Total: ' + formatBRL(t.total));
    var pay = (menu.store.payments || []).find(function (p) { return p.id === f.payment; });
    var payLine = 'Pagamento: ' + (pay ? pay.label : '-');
    if (f.payment === 'dinheiro') {
      var ch = parseMoney(f.change);
      payLine += ch ? ' · troco para ' + formatBRL(ch) : ' · sem troco';
    }
    L.push(payLine);
    if (sanitizeNote(f.note)) L.push('Obs. do pedido: ' + sanitizeNote(f.note));
    return L.join('\n');
  }

  function makeOrderCode(rand) {
    var abc = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', out = '';
    var bytes = new Uint8Array(5);
    if (rand) bytes = rand(5);
    else if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (var i = 0; i < 5; i++) bytes[i] = Math.floor(Math.random() * 256);
    for (var j = 0; j < 5; j++) out += abc[bytes[j] % abc.length];
    return 'BP-' + out;
  }

  return {
    QTY_MIN: QTY_MIN, QTY_MAX: QTY_MAX, NOTE_MAX: NOTE_MAX,
    formatBRL: formatBRL, escapeHTML: escapeHTML, normalize: normalize, slug: slug, clampQty: clampQty, sanitizeNote: sanitizeNote,
    allProducts: allProducts, getProduct: getProduct, categoryOf: categoryOf, resolveGroups: resolveGroups,
    defaultSelection: defaultSelection, normalizeSelection: normalizeSelection, validateSelection: validateSelection,
    unitPrice: unitPrice, describeSelection: describeSelection, searchProducts: searchProducts,
    lineKey: lineKey, cartAdd: cartAdd, cartSetQty: cartSetQty, cartRemove: cartRemove, cartReplace: cartReplace,
    lineTotal: lineTotal, cartTotals: cartTotals, revalidateCart: revalidateCart, cartHasAlcohol: cartHasAlcohol,
    formatHour: formatHour, storeStatus: storeStatus, weekSchedule: weekSchedule,
    validatePhone: validatePhone, formatPhone: formatPhone, parseMoney: parseMoney,
    validateCheckout: validateCheckout, buildTicket: buildTicket, makeOrderCode: makeOrderCode
  };
});
