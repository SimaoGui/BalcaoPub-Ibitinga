/* Interface do cardápio: renderiza o catálogo e liga os eventos.
 * Toda a regra de preço e validação vem de Core (src/core.js); aqui só há tela. */
(function () {
  'use strict';
  const M = window.MENU;
  const C = window.Core;
  const doc = document;
  const root = doc.documentElement;
  const PROTO = root.dataset.proto || 'proto';
  const STORE_KEY = 'balcaopub:' + PROTO + ':v1';
  // O visual de boteco (look "remaster") troca cartões por linhas de cardápio, destaques por cartazes e marca na lousa o que já está na sacola.
  const REM = root.dataset.look === 'remaster';
  const esc = C.escapeHTML;
  const brl = C.formatBRL;
  const $ = (s, r) => (r || doc).querySelector(s);
  const $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => (typeof window.__NOW__ === 'number' ? new Date(window.__NOW__) : new Date());
  const icon = (name, cls) => `<svg class="ico ${cls || ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

  const state = { cart: [], mode: 'entrega', product: null, editKey: null, qty: 1, confirmed: false };
  const openers = new WeakMap();
  const ART = {
    'onion-bbq-duplo': 'burger', 'duplo-cheddar-bacon': 'burger', 'batata-catupiry-bacon-cheddar': 'fries',
    'panceta-tiras-guacamole': 'panceta', 'bolinhas-sortidas': 'bolinhas', 'chopp-hazy': 'mug'
  };
  const ART_BOX = { burger: [200, 150, 146, 92], mug: [170, 170, 165, 94], fries: [120, 150, 145, 92], bolinhas: [200, 110, 105, 72], panceta: [200, 110, 105, 72] };

  /* ---------- utilidades ---------- */

  function hashKey(key) {
    let h = 5381;
    for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0;
    return 'l' + h.toString(36);
  }
  function catOf(id) { return C.categoryOf(M, id); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, mode: state.mode, cart: state.cart.map((l) => ({ productId: l.productId, selection: l.selection, note: l.note, qty: l.qty })) }));
    } catch (e) { /* armazenamento indisponível: a sacola vale só nesta visita */ }
  }
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return 0;
      if (raw.mode === 'retirada' || raw.mode === 'entrega') state.mode = raw.mode;
      const r = C.revalidateCart(M, raw.cart);
      state.cart = r.cart;
      if (r.dropped) save();
      return r.dropped;
    } catch (e) { return 0; }
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.dataset.show = 'true';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.dataset.show = 'false'; }, 3200);
  }

  /* ---------- janelas ---------- */

  function openDialog(dlg, opener) {
    openers.set(dlg, opener || doc.activeElement);
    if (!dlg.open) dlg.showModal();
    root.classList.add('modal-open');
  }
  function onDialogClose(dlg, fallback) {
    const stillOpen = $('dialog[open]');
    if (!stillOpen) root.classList.remove('modal-open');
    let target = openers.get(dlg);
    openers.delete(dlg);
    if (target === 'skip') return;
    if (!target || !target.isConnected || target.closest('[hidden]') || (stillOpen && !stillOpen.contains(target))) {
      if (stillOpen) target = $('[data-line-edit], [data-checkout], [data-close]', stillOpen);
      else target = typeof fallback === 'function' ? fallback() : null;
    }
    if (target && target.focus) target.focus({ preventScroll: !!stillOpen });
  }
  function wireDialog(dlg, fallback) {
    dlg.addEventListener('close', () => onDialogClose(dlg, fallback));
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
  }

  /* ---------- topo ---------- */

  function renderInfo() {
    const s = M.store, d = s.delivery, p = s.pickup;
    $$('[data-info="delivery"]').forEach((el) => { el.textContent = `${d.etaMin}–${d.etaMax} min · taxa ${brl(d.fee)}`; });
    $$('[data-info="pickup"]').forEach((el) => { el.textContent = `${p.etaMin}–${p.etaMax} min · sem taxa`; });
    $$('[data-info="minimum"]').forEach((el) => { el.textContent = `${brl(d.minimum)} na entrega`; });
    $$('[data-info="payments"]').forEach((el) => { el.textContent = 'Pix, cartão ou dinheiro'; });
    $('[data-footer="address"]').textContent = `${s.address}, ${s.cityLine}`;
    $('[data-footer="cnpj"]').textContent = s.cnpj;
  }

  function renderStatus() {
    const st = C.storeStatus(M.store, now());
    const el = $('#status');
    el.dataset.statusOpen = String(st.open);
    $('.status-text', el).textContent = st.text;
    $('.status-detail', el).textContent = st.detail;
  }

  function renderInfoDialog() {
    const s = M.store;
    const today = new Intl.DateTimeFormat('en-US', { timeZone: s.timezone, weekday: 'short' }).format(now());
    const todayIdx = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(today);
    const rows = C.weekSchedule(s).map((r) => {
      const isToday = r.day === todayIdx;
      return `<div class="flex justify-between gap-4 py-2.5 border-b border-line last:border-0${isToday ? ' font-bold text-ink' : ''}"><dt>${esc(r.name)}${isToday ? ' <span class="tag tag-soft ml-1">hoje</span>' : ''}</dt><dd class="text-right whitespace-nowrap">${esc(r.text)}</dd></div>`;
    }).join('');
    const pays = s.payments.map((p) => `<li class="flex gap-3 py-1.5">${icon('check', 'text-accent mt-0.5')}<span><strong>${esc(p.label)}</strong><span class="block text-sm text-muted">${esc(p.hint)}</span></span></li>`).join('');
    $('#info-body').innerHTML = `
      <p class="text-sm p-3 rounded-card bg-raised">Protótipo: horários, tempos, taxas e contatos abaixo são exemplos e serão trocados pelos dados reais do pub.</p>
      <section aria-labelledby="ih-hours"><h3 id="ih-hours" class="font-bold text-lg">Horário de funcionamento</h3><dl class="mt-1">${rows}</dl></section>
      <section aria-labelledby="ih-addr"><h3 id="ih-addr" class="font-bold text-lg">Endereço</h3>
        <p class="mt-1">${esc(s.address)}</p><p class="text-muted">${esc(s.cityLine)}</p>
        <a class="btn btn-ghost mt-3" data-maps href="${esc(s.mapsUrl)}" target="_blank" rel="noopener noreferrer">${icon('pin')}Como chegar (abre o mapa)</a></section>
      <section aria-labelledby="ih-contact"><h3 id="ih-contact" class="font-bold text-lg">Contato</h3>
        <ul class="mt-1"><li class="flex gap-3 py-1.5">${icon('chat', 'text-accent')}<span>WhatsApp ${esc(s.whatsapp)}</span></li><li class="flex gap-3 py-1.5">${icon('camera', 'text-accent')}<span>Instagram ${esc(s.instagram)}</span></li></ul>
        <p class="text-sm text-muted mt-1">Contatos de exemplo. No site final, viram botões que abrem a conversa e o perfil oficiais.</p></section>
      <section aria-labelledby="ih-pay"><h3 id="ih-pay" class="font-bold text-lg">Formas de pagamento</h3><ul class="mt-1">${pays}</ul></section>
      <section aria-labelledby="ih-legal"><h3 id="ih-legal" class="font-bold text-lg">Dados da empresa</h3>
        <p class="mt-1 text-muted">Razão social: ${esc(s.legalName)}<br>CNPJ ${esc(s.cnpj)}</p></section>`;
  }

  /* ---------- cardápio ---------- */

  /** Preço de cartaz: centavos menores, mas o texto lido continua "R$ 58,00". */
  function priceHTML(cents) {
    const s = brl(cents);
    const i = s.lastIndexOf(',');
    return REM && i > 0 ? `${s.slice(0, i)}<span class="cents">${s.slice(i)}</span>` : s;
  }

  function tagsFor(p) {
    if (REM) {
      let r = '';
      if (p.promo) r += '<span class="sticker">Promoção</span>';
      if (p.tag) r += `<span class="hand tag-hand">${esc(p.tag)}!</span>`;
      if (p.alcohol) r += '<span class="tag-box">+18</span>';
      return r;
    }
    let t = '';
    if (p.promo) t += '<span class="tag tag-promo">Promoção</span>';
    if (p.tag) t += `<span class="tag tag-soft">${esc(p.tag)}</span>`;
    if (p.alcohol) t += '<span class="tag tag-soft">+18</span>';
    return t;
  }

  function productItem(p, cat, level) {
    const id = esc(p.id);
    if (REM) {
      const tags = tagsFor(p);
      return `<li data-product-li="${id}">
      <article class="card menu-row" data-product="${id}">
        <span class="tick" data-tick="${id}" aria-hidden="true"></span>
        <div class="min-w-0">
          <div class="row-line">
            <h${level} class="row-name"><button type="button" class="stretched" data-open-product="${id}" aria-describedby="d-${id} pr-${id}">${esc(p.name)}</button></h${level}>
            <span class="leader" aria-hidden="true"></span>
            <span id="pr-${id}" class="price">${priceHTML(p.price)}</span>
          </div>
          <p id="d-${id}" class="row-desc">${esc(p.desc)}</p>
          ${tags ? `<p class="row-tags">${tags}</p>` : ''}
        </div>
      </article></li>`;
    }
    return `<li data-product-li="${id}">
      <article class="card flex gap-3 p-3 sm:p-4 h-full" data-product="${id}">
        <div class="thumb" aria-hidden="true">${icon(cat.icon, 'size-7')}</div>
        <div class="flex-1 min-w-0">
          <h${level} class="display text-ink" style="font-size:var(--t-h3-size)"><button type="button" class="stretched" data-open-product="${id}" aria-describedby="d-${id} pr-${id}">${esc(p.name)}</button></h${level}>
          <p id="d-${id}" class="text-sm text-muted clamp-2">${esc(p.desc)}</p>
          <p class="mt-2 flex flex-wrap items-center gap-2"><span id="pr-${id}" class="price">${brl(p.price)}</span>${tagsFor(p)}</p>
        </div>
        <span class="add-badge self-end" aria-hidden="true">${icon('plus', 'size-5')}</span>
      </article></li>`;
  }

  function renderMenu() {
    $('#cats-list').innerHTML = M.categories.map((c) =>
      `<a class="chip" href="#cat-${esc(c.id)}" data-cat="${esc(c.id)}">${REM ? '' : icon(c.icon, 'size-5')}${esc(c.name)}</a>`).join('');
    if (REM) { renderMenuRemaster(); return; }

    $('#menu-sections').innerHTML = M.categories.map((c) => {
      const subs = [];
      c.products.forEach((p) => {
        const key = p.sub || '';
        let g = subs.find((s) => s.key === key);
        if (!g) { g = { key, items: [] }; subs.push(g); }
        g.items.push(p);
      });
      const hasSubs = subs.some((s) => s.key);
      const lists = subs.map((s) => {
        const head = hasSubs && s.key ? `<h3 class="font-bold text-lg mt-5 mb-3">${esc(s.key)}</h3>` : '';
        return `${head}<ul class="grid gap-3 sm:grid-cols-2" role="list">${s.items.map((p) => productItem(p, c, hasSubs ? 4 : 3)).join('')}</ul>`;
      }).join('');
      return `<section id="cat-${esc(c.id)}" data-category="${esc(c.id)}" class="pt-9 px-4 lg:px-0" aria-labelledby="h-${esc(c.id)}">
        <div class="flex items-center gap-3"><span class="text-accent" aria-hidden="true">${icon(c.icon, 'size-7')}</span><h2 id="h-${esc(c.id)}" class="display" tabindex="-1" style="font-size:var(--t-h2-size)">${esc(c.name)}</h2></div>
        <p class="text-muted mt-1 mb-4">${esc(c.blurb)}</p>${lists}</section>`;
    }).join('');

    const feats = C.allProducts(M).filter((p) => p.featured);
    $('#featured-list').innerHTML = feats.map((p) => {
      const id = esc(p.id);
      const art = ART[p.id] || 'burger';
      const [w, h, base, H] = ART_BOX[art];
      const W = (H * w) / h, x = (280 - W) / 2, y = 98 - (H * base) / h;
      return `<li><article class="card h-full flex flex-col" data-feature="${id}">
        <svg class="feat-art" viewBox="0 0 280 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
          <rect width="280" height="120" style="fill:var(--pic-wall)"/><rect class="wall-brick" width="280" height="98" fill="url(#p-brick)" opacity=".7"/><rect class="wall-tile" width="280" height="98" fill="url(#p-tile)" opacity=".7"/>
          <ellipse cx="140" cy="40" rx="150" ry="90" fill="url(#g-glow)"/>
          <rect y="96" width="280" height="24" fill="url(#g-wood)"/><rect y="96" width="280" height="2" style="fill:var(--pic-wood-edge)" opacity=".75"/>
          <use href="#art-${art}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${W.toFixed(1)}" height="${H}"/>
        </svg>
        <div class="p-4 flex-1 flex flex-col">
          <h3 class="display text-ink" style="font-size:var(--t-h3-size)"><button type="button" class="stretched" data-open-product="${id}" aria-describedby="fd-${id} fp-${id}">${esc(p.name)}</button></h3>
          <p id="fd-${id}" class="text-sm text-muted clamp-2">${esc(p.desc)}</p>
          <p class="mt-auto pt-3 flex flex-wrap items-center justify-between gap-2"><span id="fp-${id}" class="price">${brl(p.price)}</span>${tagsFor(p)}</p>
        </div></article></li>`;
    }).join('');
  }

  function renderMenuRemaster() {
    $('#menu-sections').innerHTML = M.categories.map((c) => {
      const subs = [];
      c.products.forEach((p) => {
        const key = p.sub || '';
        let g = subs.find((s) => s.key === key);
        if (!g) { g = { key, items: [] }; subs.push(g); }
        g.items.push(p);
      });
      const hasSubs = subs.some((s) => s.key);
      const lists = subs.map((s) => {
        const head = hasSubs && s.key ? `<h3 class="sub-title">${esc(s.key)}</h3>` : '';
        return `${head}<ul class="menu-list" role="list">${s.items.map((p) => productItem(p, c, hasSubs ? 4 : 3)).join('')}</ul>`;
      }).join('');
      return `<section id="cat-${esc(c.id)}" data-category="${esc(c.id)}" class="menu-sec px-4 lg:px-0" aria-labelledby="h-${esc(c.id)}">
        <div class="sec-head"><h2 id="h-${esc(c.id)}" class="display sec-title" tabindex="-1">${esc(c.name)}</h2>
        <p class="hand sec-note">${esc(c.blurb)}</p></div>${lists}</section>`;
    }).join('');

    // Destaques como cartazes de papel presos na parede: lista simples, sem carrossel.
    const list = $('#featured-list');
    list.classList.remove('rail');
    list.classList.add('posters');
    list.removeAttribute('tabindex');
    const feats = C.allProducts(M).filter((p) => p.featured);
    list.innerHTML = feats.map((p, i) => {
      const id = esc(p.id);
      return `<li class="poster-li"><article class="card poster${i % 3 === 1 ? ' poster-yellow' : ''}" data-feature="${id}">
        <h3 class="poster-name"><button type="button" class="stretched" data-open-product="${id}" aria-describedby="fd-${id} fp-${id}">${esc(p.name)}</button></h3>
        <p id="fd-${id}" class="poster-desc">${esc(p.desc)}</p>
        <p class="poster-foot"><span id="fp-${id}" class="poster-price">${priceHTML(p.price)}</span>${tagsFor(p)}</p>
      </article></li>`;
    }).join('');
  }

  /** Na lousa, o quadradinho de cada item mostra quantos já estão na sacola. */
  function renderTicks() {
    if (!REM) return;
    const counts = {};
    state.cart.forEach((l) => { counts[l.productId] = (counts[l.productId] || 0) + l.qty; });
    $$('[data-tick]').forEach((t) => {
      const n = counts[t.dataset.tick] || 0;
      t.textContent = n ? String(n) : '';
      t.dataset.on = String(n > 0);
    });
  }

  /* ---------- categorias fixas e marcação da atual ---------- */

  let spyLock = { cat: null, until: 0 };
  function setCurrentCat(cat) {
    $$('#cats a[data-cat]').forEach((a) => {
      if (a.dataset.cat === cat) {
        if (a.getAttribute('aria-current') !== 'true') {
          a.setAttribute('aria-current', 'true');
          const list = $('#cats-list');
          if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: a.offsetLeft - 16, behavior: reduceMotion() ? 'auto' : 'smooth' });
        }
      } else a.removeAttribute('aria-current');
    });
  }
  function spy() {
    const navBottom = $('#cats').getBoundingClientRect().bottom;
    const sections = $$('section[data-category]').filter((s) => !s.hidden);
    if (!sections.length) return;
    if (spyLock.cat && Date.now() < spyLock.until) return setCurrentCat(spyLock.cat);
    const atBottom = window.innerHeight + window.scrollY >= doc.scrollingElement.scrollHeight - 4;
    if (atBottom && spyLock.cat) {
      const s = $('#cat-' + spyLock.cat);
      const r = s && s.getBoundingClientRect();
      if (r && r.top < window.innerHeight && r.bottom > navBottom) return setCurrentCat(spyLock.cat);
    }
    let current = null;
    sections.forEach((s) => { if (s.getBoundingClientRect().top <= navBottom + 48) current = s.dataset.category; });
    if (atBottom && !spyLock.cat) current = sections[sections.length - 1].dataset.category;
    if (current) setCurrentCat(current);
    else $$('#cats a[data-cat]').forEach((a) => a.removeAttribute('aria-current'));
  }
  function measureNav() {
    root.style.setProperty('--nav-h', Math.ceil($('#cats').getBoundingClientRect().height + 8) + 'px');
  }

  /* ---------- painel do item ---------- */

  function ruleText(g) {
    if (g.defaultIds.length || g.min === 0) return g.max < g.options.length && g.kind === 'multi' ? `Opcional · até ${g.max}` : 'Opcional';
    if (g.kind === 'single') return 'Obrigatório · escolha 1';
    return g.min === g.max ? `Obrigatório · escolha ${g.min}` : `Obrigatório · ${g.min} a ${g.max}`;
  }

  function groupHTML(g, sel) {
    const picked = sel[g.id] || [];
    const type = g.kind === 'single' ? 'radio' : 'checkbox';
    const req = !(g.defaultIds.length || g.min === 0);
    let lastSection = null, open = false, html = '';
    g.options.forEach((o) => {
      if (o.section && o.section !== lastSection) {
        if (open) html += '</div>';
        const sid = `sh-${g.id}-${C.slug(o.section)}`;
        html += `<div role="group" aria-labelledby="${sid}"><p class="subhead" id="${sid}">${esc(o.section)}</p>`;
        open = true; lastSection = o.section;
      }
      html += `<label class="opt"><input type="${type}" name="${esc(g.id)}" value="${esc(o.id)}"${picked.includes(o.id) ? ' checked' : ''}><span class="opt-label">${esc(o.label)}</span>${o.price ? `<span class="opt-price">+ ${brl(o.price)}</span>` : ''}</label>`;
    });
    if (open) html += '</div>';
    return `<fieldset class="group" data-group="${esc(g.id)}" aria-describedby="gr-${esc(g.id)} ge-${esc(g.id)}">
      <legend><span class="group-head"><span class="font-bold text-lg text-ink">${esc(g.title)}</span><span class="rule${req ? ' req' : ''}" id="gr-${esc(g.id)}">${ruleText(g)}</span></span></legend>
      ${g.hint ? `<p class="text-sm text-muted mt-1 mb-1">${esc(g.hint)}</p>` : ''}
      <p class="group-error" id="ge-${esc(g.id)}" data-group-error="${esc(g.id)}" hidden>${icon('alert')}<span></span></p>
      ${html}</fieldset>`;
  }

  function readSelection() {
    const sel = {};
    C.resolveGroups(M, state.product).forEach((g) => {
      sel[g.id] = $$(`#item-body input[name="${g.id}"]:checked`).map((i) => i.value);
    });
    return sel;
  }

  function refreshItem() {
    const p = state.product;
    const sel = readSelection();
    C.resolveGroups(M, p).forEach((g) => {
      if (g.kind !== 'multi' || g.max >= g.options.length) return;
      const inputs = $$(`#item-body input[name="${g.id}"]`);
      const full = inputs.filter((i) => i.checked).length >= g.max;
      inputs.forEach((i) => { i.disabled = full && !i.checked; });
    });
    const v = C.validateSelection(M, p, sel);
    $$('#item-body fieldset[data-invalid="true"]').forEach((fs) => {
      if (!v.errors[fs.dataset.group]) clearGroupError(fs.dataset.group);
    });
    $('#item-qty-value').textContent = String(state.qty);
    $('#item-qty-minus').disabled = state.qty <= C.QTY_MIN;
    $('#item-qty-plus').disabled = state.qty >= C.QTY_MAX;
    const total = C.unitPrice(M, p, sel) * state.qty;
    $('#item-add').textContent = `${state.editKey ? 'Salvar' : 'Adicionar'} · ${brl(total)}`;
    const note = $('#item-note');
    $('#item-note-count').textContent = `${note.value.length} de ${C.NOTE_MAX} caracteres`;
  }

  function clearGroupError(gid) {
    const fs = $(`#item-body fieldset[data-group="${gid}"]`);
    if (!fs) return;
    fs.dataset.invalid = 'false';
    $('[data-group-error]', fs).hidden = true;
    $$('input', fs).forEach((i) => i.removeAttribute('aria-invalid'));
  }

  function openProduct(id, opener, editKey) {
    const p = C.getProduct(M, id);
    if (!p) return;
    const line = editKey ? state.cart.find((l) => l.key === editKey) : null;
    state.product = p;
    state.editKey = line ? line.key : null;
    state.qty = line ? line.qty : 1;
    const sel = line ? line.selection : C.defaultSelection(M, p);
    const cat = catOf(p.id);
    $('#item-thumb').innerHTML = icon(cat ? cat.icon : 'plate', 'size-7');
    $('#item-title').textContent = p.name;
    $('#item-base-price').textContent = brl(p.price);
    const notice = p.alcohol ? `<p class="mt-3 flex gap-2 items-center text-sm font-semibold">${icon('alert', 'text-accent')}Venda proibida para menores de 18 anos.</p>` : '';
    const tags = tagsFor(p);
    $('#item-body').innerHTML = `
      <p class="text-muted">${esc(p.desc)}</p>${tags ? `<p class="mt-2 flex flex-wrap gap-2">${tags}</p>` : ''}${notice}
      <div class="mt-5">${C.resolveGroups(M, p).map((g) => groupHTML(g, sel)).join('')}</div>
      <div class="group"><label class="field-label" for="item-note">Alguma observação? <span class="font-normal text-muted">(opcional)</span></label>
        <textarea class="field" id="item-note" maxlength="${C.NOTE_MAX}" rows="2" placeholder="Ex.: molho à parte, bem passado na chapa" aria-describedby="item-note-count"></textarea>
        <p class="text-sm text-muted mt-1 text-right" id="item-note-count"></p></div>`;
    $('#item-note').value = line ? line.note : '';
    refreshItem();
    $('#item-body').scrollTop = 0;
    openDialog($('#item-dialog'), opener);
  }

  function submitItem(e) {
    e.preventDefault();
    const p = state.product;
    const sel = readSelection();
    const v = C.validateSelection(M, p, sel);
    if (!v.ok) {
      let first = null;
      C.resolveGroups(M, p).forEach((g) => {
        const msg = v.errors[g.id];
        const fs = $(`#item-body fieldset[data-group="${g.id}"]`);
        if (!fs) return;
        if (msg) {
          fs.dataset.invalid = 'true';
          const err = $('[data-group-error]', fs);
          $('span', err).textContent = msg;
          err.hidden = false;
          $$('input', fs).forEach((i) => i.setAttribute('aria-invalid', 'true'));
          if (!first) first = fs;
        } else clearGroupError(g.id);
      });
      if (first) {
        const input = $('input:not(:disabled)', first);
        first.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
        if (input) input.focus({ preventScroll: true });
      }
      return;
    }
    const item = { productId: p.id, selection: sel, note: $('#item-note').value, qty: state.qty };
    const wasEdit = !!state.editKey;
    state.cart = wasEdit ? C.cartReplace(M, state.cart, state.editKey, item) : C.cartAdd(M, state.cart, item);
    save();
    renderBag();
    toast(wasEdit ? `${p.name}: alterações salvas` : `${state.qty}x ${p.name} adicionado à sacola`);
    $('#item-dialog').close();
    bump();
  }

  /* ---------- sacola ---------- */

  function bump() {
    const b = $('#bag-bar-btn');
    b.classList.remove('bump');
    void b.offsetWidth;
    b.classList.add('bump');
  }

  function bagPanelHTML() {
    const t = C.cartTotals(M, state.cart, 'entrega');
    if (!state.cart.length) {
      return `<div class="text-center py-6"><span class="thumb mx-auto" aria-hidden="true">${icon('bag', 'size-7')}</span>
        <p class="font-bold mt-3">Sua sacola está vazia</p><p class="text-muted text-sm mt-1">Escolha um lanche e ele aparece aqui.</p></div>`;
    }
    const lines = state.cart.map((l) => {
      const p = C.getProduct(M, l.productId);
      const lid = hashKey(l.key);
      const details = C.describeSelection(M, p, l.selection).map((d) => `<li>${esc(d)}</li>`).join('') + (l.note ? `<li>Obs.: ${esc(l.note)}</li>` : '');
      const name = esc(p.name);
      return `<li class="line" data-line="${lid}">
        <div class="flex justify-between gap-3 items-start"><p class="font-bold">${l.qty}x ${name}</p><p class="price">${brl(C.lineTotal(M, l))}</p></div>
        ${details ? `<ul class="line-details mt-1">${details}</ul>` : ''}
        <div class="mt-2 flex items-center gap-2 flex-wrap">
          <div class="stepper" role="group" aria-label="Quantidade de ${name}">
            <button type="button" class="icon-btn" data-line-minus="${lid}" aria-label="Diminuir quantidade de ${name}"${l.qty <= C.QTY_MIN ? ' disabled' : ''}>${icon('minus')}</button>
            <span class="min-w-[2ch] text-center font-bold tabular-nums">${l.qty}</span>
            <button type="button" class="icon-btn" data-line-plus="${lid}" aria-label="Aumentar quantidade de ${name}"${l.qty >= C.QTY_MAX ? ' disabled' : ''}>${icon('plus')}</button>
          </div>
          <button type="button" class="btn btn-ghost btn-line" data-line-edit="${lid}" aria-label="Editar ${name}">${icon('edit')}<span>Editar</span></button>
          <button type="button" class="btn btn-ghost btn-line" data-line-remove="${lid}" aria-label="Remover ${name}">${icon('trash')}<span>Remover</span></button>
        </div></li>`;
    }).join('');
    const inCart = new Set(state.cart.map((l) => l.productId));
    const ups = M.upsell.filter((id) => !inCart.has(id)).slice(0, 3).map((id) => C.getProduct(M, id)).filter(Boolean);
    const upsHTML = ups.length ? `<div class="mt-6"><h3 class="font-bold text-lg">Peça também</h3><ul class="mt-2 space-y-2">${ups.map((p) =>
      `<li><button type="button" class="btn btn-ghost w-full justify-between text-left font-semibold" data-upsell="${esc(p.id)}"><span class="flex items-center gap-2">${icon('plus', 'text-accent')}<span><span class="sr-only">Adicionar </span>${esc(p.name)}</span></span><span class="price">${brl(p.price)}</span></button></li>`).join('')}</ul></div>` : '';
    const minNote = !t.meetsMinimum ? `<p class="mt-4 text-sm p-3 rounded-card bg-raised">Faltam <strong class="text-price">${brl(t.missing)}</strong> para o pedido mínimo de entrega (${brl(t.minimum)}). Na retirada não tem mínimo.</p>` : '';
    return `<ul aria-label="Itens na sacola">${lines}</ul>${minNote}
      <dl class="mt-4 pt-3 border-t border-line space-y-1">
        <div class="flex justify-between gap-3"><dt class="font-bold">Subtotal</dt><dd class="price">${brl(t.subtotal)}</dd></div>
        <div class="flex justify-between gap-3 text-sm text-muted"><dt>Taxa de entrega</dt><dd class="text-right">${brl(M.store.delivery.fee)} · grátis na retirada</dd></div>
      </dl>
      <button type="button" class="btn btn-primary w-full mt-4" data-checkout>Continuar · ${brl(t.subtotal)}</button>${upsHTML}`;
  }

  function renderBag() {
    const active = doc.activeElement;
    let restore = null;
    if (active && active.closest && active.closest('[data-bag-panel]')) {
      const attr = ['data-line-minus', 'data-line-plus', 'data-line-edit', 'data-line-remove', 'data-upsell', 'data-checkout'].find((a) => active.hasAttribute(a));
      if (attr) restore = { panel: active.closest('[data-bag-panel]').dataset.bagPanel, attr, val: active.getAttribute(attr) };
    }
    const html = bagPanelHTML();
    $$('[data-bag-panel]').forEach((el) => { el.innerHTML = html; });
    renderTicks();
    const t = C.cartTotals(M, state.cart, 'entrega');
    const btn = $('#bag-bar-btn');
    btn.dataset.empty = String(t.count === 0);
    const count = $('[data-bag-count]', btn);
    count.textContent = String(t.count);
    count.dataset.bagCount = String(t.count);
    $('[data-bag-label]', btn).textContent = t.count ? 'Ver sacola' : 'Sua sacola está vazia';
    $('[data-bag-total]', btn).textContent = t.count ? brl(t.subtotal) : '';
    $('[data-bag-count-label]', btn).textContent = t.count === 1 ? ' item na sacola.' : ' itens na sacola.';
    if (restore) {
      const panel = $(`[data-bag-panel="${restore.panel}"]`);
      let el = restore.val ? $(`[${restore.attr}="${restore.val}"]`, panel) : $(`[${restore.attr}]`, panel);
      if (!el || el.disabled) el = $('[data-line-edit], [data-checkout]', panel) || panel.closest('dialog, aside');
      if (el) { if (!el.hasAttribute('tabindex') && el.tagName === 'ASIDE') el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); }
    }
  }

  function onBagClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const findLine = (lid) => state.cart.find((l) => hashKey(l.key) === lid);
    if (b.hasAttribute('data-line-plus') || b.hasAttribute('data-line-minus')) {
      const l = findLine(b.getAttribute(b.hasAttribute('data-line-plus') ? 'data-line-plus' : 'data-line-minus'));
      if (!l) return;
      state.cart = C.cartSetQty(state.cart, l.key, l.qty + (b.hasAttribute('data-line-plus') ? 1 : -1));
    } else if (b.hasAttribute('data-line-remove')) {
      const l = findLine(b.getAttribute('data-line-remove'));
      if (!l) return;
      state.cart = C.cartRemove(state.cart, l.key);
      toast(`${C.getProduct(M, l.productId).name} saiu da sacola`);
    } else if (b.hasAttribute('data-line-edit')) {
      const l = findLine(b.getAttribute('data-line-edit'));
      if (l) openProduct(l.productId, b, l.key);
      return;
    } else if (b.hasAttribute('data-upsell')) {
      const p = C.getProduct(M, b.getAttribute('data-upsell'));
      state.cart = C.cartAdd(M, state.cart, { productId: p.id, selection: {}, qty: 1 });
      toast(`${p.name} adicionado à sacola`);
      bump();
    } else if (b.hasAttribute('data-checkout')) {
      const bagDlg = $('#bag-dialog');
      const fromDialog = !!b.closest('#bag-dialog');
      if (fromDialog) { openers.set(bagDlg, 'skip'); bagDlg.close(); }
      openCheckout(fromDialog ? $('#bag-bar-btn') : b);
      return;
    } else return;
    save();
    renderBag();
  }

  /* ---------- fechamento ---------- */

  function formData() {
    const f = $('#checkout-form');
    const val = (n) => (f.elements[n] ? f.elements[n].value : '');
    const radio = (n) => { const c = $(`#checkout-form input[name="${n}"]:checked`); return c ? c.value : ''; };
    return { mode: radio('mode'), name: val('name'), phone: val('phone'), street: val('street'), district: val('district'), reference: val('reference'), payment: radio('payment'), change: val('change'), note: val('note'), adult: $('#co-adult').checked };
  }

  function renderCheckout() {
    const fd = formData();
    state.mode = fd.mode || state.mode;
    const delivery = state.mode === 'entrega';
    $('#address-fields').hidden = !delivery;
    $('#change-field').hidden = fd.payment !== 'dinheiro';
    $('#adult-field').hidden = !C.cartHasAlcohol(M, state.cart);
    const t = C.cartTotals(M, state.cart, state.mode);
    const items = state.cart.map((l) => {
      const p = C.getProduct(M, l.productId);
      return `<li class="flex justify-between gap-3"><span>${l.qty}x ${esc(p.name)}</span><span class="whitespace-nowrap tabular-nums">${brl(C.lineTotal(M, l))}</span></li>`;
    }).join('');
    $('#checkout-summary').innerHTML = `<h3 class="font-bold text-lg mb-2">Resumo</h3><ul class="space-y-1 text-sm">${items}</ul>
      <dl class="mt-3 pt-3 border-t border-line space-y-1">
        <div class="flex justify-between gap-3"><dt>Subtotal</dt><dd class="tabular-nums">${brl(t.subtotal)}</dd></div>
        <div class="flex justify-between gap-3"><dt>${delivery ? 'Taxa de entrega' : 'Retirada no balcão'}</dt><dd class="tabular-nums">${delivery ? brl(t.fee) : 'grátis'}</dd></div>
        <div class="flex justify-between gap-3 text-lg font-bold"><dt>Total</dt><dd class="price">${brl(t.total)}</dd></div>
      </dl>`;
    $('#co-submit').textContent = `Enviar pedido · ${brl(t.total)}`;
  }

  function clearFieldError(key) {
    const err = $(`#checkout-dialog [data-error-for="${key}"]`);
    if (err) { err.hidden = true; err.textContent = ''; }
    const map = { mode: 'input[name="mode"]', payment: 'input[name="payment"]', name: '#co-name', phone: '#co-phone', street: '#co-street', district: '#co-district', change: '#co-change', adult: '#co-adult' };
    if (map[key]) $$(map[key]).forEach((i) => i.removeAttribute('aria-invalid'));
  }

  function openCheckout(opener) {
    state.confirmed = false;
    $('#checkout-form').hidden = false;
    $('#confirmation').hidden = true;
    const modeInput = $(`#checkout-form input[name="mode"][value="${state.mode}"]`);
    if (modeInput) modeInput.checked = true;
    ['cart', 'mode', 'name', 'phone', 'street', 'district', 'payment', 'change', 'adult', 'minimum'].forEach(clearFieldError);
    renderCheckout();
    const dlg = $('#checkout-dialog');
    $('.sheet-body', dlg).scrollTop = 0;
    openDialog(dlg, opener);
  }

  function submitCheckout(e) {
    e.preventDefault();
    const fd = formData();
    const v = C.validateCheckout(M, state.cart, fd);
    const order = ['cart', 'mode', 'name', 'phone', 'street', 'district', 'payment', 'change', 'adult', 'minimum'];
    const focusFor = { mode: 'input[name="mode"]', payment: 'input[name="payment"]', name: '#co-name', phone: '#co-phone', street: '#co-street', district: '#co-district', change: '#co-change', adult: '#co-adult' };
    let first = null;
    order.forEach((k) => {
      const msg = v.errors[k];
      if (!msg) return clearFieldError(k);
      const err = $(`#checkout-dialog [data-error-for="${k}"]`);
      if (err) { err.textContent = msg; err.hidden = false; }
      if (focusFor[k]) $$(focusFor[k]).forEach((i) => i.setAttribute('aria-invalid', 'true'));
      if (!first) first = focusFor[k] ? $(focusFor[k]) : err;
    });
    if (!v.ok) {
      if (first) {
        if (!first.matches('input, textarea, button')) first.setAttribute('tabindex', '-1');
        first.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
        first.focus({ preventScroll: true });
      }
      return;
    }
    const code = C.makeOrderCode();
    $('#order-code').textContent = code;
    $('#ticket').textContent = C.buildTicket(M, state.cart, fd, code);
    $('#checkout-form').hidden = true;
    $('#confirmation').hidden = false;
    $('#confirmation').scrollTop = 0;
    state.confirmed = true;
    $('#confirmation-title').focus();
  }

  function resetAfterOrder() {
    state.cart = [];
    state.confirmed = false;
    save();
    renderBag();
    $('#checkout-form').reset();
    $('#checkout-form').hidden = false;
    $('#confirmation').hidden = true;
  }

  /* ---------- busca ---------- */

  let searchTimer = 0;
  function applySearch() {
    const q = $('#search').value;
    const hasQ = C.normalize(q) !== '';
    const ids = new Set(C.searchProducts(M, q));
    $$('[data-product-li]').forEach((li) => { li.hidden = hasQ && !ids.has(li.dataset.productLi); });
    $$('section[data-category]').forEach((s) => { s.hidden = hasQ && !$('[data-product-li]:not([hidden])', s); });
    $$('section[data-category] ul').forEach((ul) => {
      const head = ul.previousElementSibling;
      if (head && head.tagName === 'H3') head.hidden = hasQ && !$('[data-product-li]:not([hidden])', ul);
    });
    $('#featured').hidden = hasQ;
    $('#search-clear').hidden = !q;
    const n = hasQ ? ids.size : 0;
    $('#search-empty').hidden = !(hasQ && n === 0);
    if (hasQ && n === 0) $('#search-empty-title').textContent = `Nada encontrado para “${q.trim().slice(0, 40)}”`;
    $('#search-status').textContent = hasQ ? (n ? `${n} ${n === 1 ? 'item encontrado' : 'itens encontrados'}` : 'Nenhum item encontrado') : '';
    spy();
  }
  function clearSearch() {
    $('#search').value = '';
    applySearch();
    $('#search').focus();
  }

  /* ---------- início ---------- */

  function init() {
    renderInfo();
    renderStatus();
    setInterval(renderStatus, 60000);
    renderInfoDialog();
    renderMenu();
    $('#payment-options').innerHTML = M.store.payments.map((p) =>
      `<label class="opt"><input type="radio" name="payment" value="${esc(p.id)}"><span class="opt-label"><span class="block">${esc(p.label)}</span><span class="block text-sm text-muted font-normal">${esc(p.hint)}</span></span></label>`).join('');
    const dropped = load();
    renderBag();
    if (dropped) toast(`Atualizamos sua sacola: ${plural(dropped, 'item saiu', 'itens saíram')} do cardápio.`);

    // abrir itens (lista e destaques)
    doc.addEventListener('click', (e) => {
      const b = e.target.closest('[data-open-product]');
      if (b) openProduct(b.dataset.openProduct, b, null);
    });

    // painel do item
    const itemDlg = $('#item-dialog');
    wireDialog(itemDlg, () => $('#bag-bar-btn').offsetParent ? $('#bag-bar-btn') : $('#cardapio'));
    $('#item-close').addEventListener('click', () => itemDlg.close());
    $('#item-form').addEventListener('submit', submitItem);
    $('#item-form').addEventListener('change', refreshItem);
    $('#item-form').addEventListener('input', (e) => { if (e.target.id === 'item-note') refreshItem(); });
    $('#item-qty-minus').addEventListener('click', () => { state.qty = C.clampQty(state.qty - 1); refreshItem(); if ($('#item-qty-minus').disabled) $('#item-qty-plus').focus(); });
    $('#item-qty-plus').addEventListener('click', () => { state.qty = C.clampQty(state.qty + 1); refreshItem(); if ($('#item-qty-plus').disabled) $('#item-qty-minus').focus(); });

    // sacola
    const bagDlg = $('#bag-dialog');
    wireDialog(bagDlg, () => $('#bag-bar-btn'));
    $('#bag-bar-btn').addEventListener('click', (e) => openDialog(bagDlg, e.currentTarget));
    $$('[data-bag-panel]').forEach((p) => p.addEventListener('click', onBagClick));

    // fechamento
    const coDlg = $('#checkout-dialog');
    coDlg.addEventListener('close', () => { if (state.confirmed) { resetAfterOrder(); openers.set(coDlg, null); } });
    wireDialog(coDlg, () => ($('#bag-bar-btn').offsetParent ? $('#bag-bar-btn') : $('#bag-aside [data-checkout]') || $('#cardapio')));
    $('#checkout-form').addEventListener('submit', submitCheckout);
    $('#checkout-form').addEventListener('change', (e) => {
      const n = e.target.name;
      if (n === 'mode') { state.mode = e.target.value; save(); clearFieldError('mode'); clearFieldError('minimum'); ['street', 'district'].forEach(clearFieldError); }
      if (n === 'payment') clearFieldError('payment');
      if (n === 'adult') clearFieldError('adult');
      renderCheckout();
    });
    $('#checkout-form').addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'co-phone') {
        const atEnd = t.selectionStart === t.value.length;
        const f = C.formatPhone(t.value);
        if (f !== t.value && (atEnd || t.value.replace(/\D/g, '').length >= 10)) t.value = f;
      }
      if (t.name && t.name !== 'mode' && t.name !== 'payment') clearFieldError(t.name);
    });
    // Zera a sacola antes de fechar: quem volta ao cardápio já encontra a sacola vazia, sem esperar o evento de fechamento.
    $('#new-order').addEventListener('click', () => { if (state.confirmed) { resetAfterOrder(); openers.set(coDlg, null); } coDlg.close(); });

    // informações
    const infoDlg = $('#info-dialog');
    wireDialog(infoDlg, () => $('#open-info'));
    $('#open-info').addEventListener('click', (e) => openDialog(infoDlg, e.currentTarget));

    // busca
    $('#search-form').addEventListener('submit', (e) => { e.preventDefault(); applySearch(); });
    $('#search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(applySearch, 120); });
    $('#search').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#search').value) { e.preventDefault(); clearSearch(); } });
    $('#search-clear').addEventListener('click', clearSearch);
    $('#search-empty-clear').addEventListener('click', clearSearch);

    // categorias
    $('#cats').addEventListener('click', (e) => {
      const a = e.target.closest('a[data-cat]');
      if (!a) return;
      e.preventDefault();
      const sec = $('#cat-' + a.dataset.cat);
      if (!sec) return;
      if (sec.hidden) clearSearch();
      spyLock = { cat: a.dataset.cat, until: Date.now() + 1200 };
      setCurrentCat(a.dataset.cat);
      sec.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
      $('h2', sec).focus({ preventScroll: true });
    });
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => { ticking = false; spy(); });
    }, { passive: true });
    const release = () => { spyLock = { cat: null, until: 0 }; };
    window.addEventListener('wheel', release, { passive: true });
    window.addEventListener('touchstart', release, { passive: true });
    window.addEventListener('resize', measureNav);
    measureNav();
    spy();

    // destaques: botões e setas do teclado
    const rail = $('#featured-list');
    const step = () => (rail.firstElementChild ? rail.firstElementChild.getBoundingClientRect().width + 14 : 280);
    $$('[data-rail]').forEach((b) => b.addEventListener('click', () => rail.scrollBy({ left: Number(b.dataset.rail) * step(), behavior: reduceMotion() ? 'auto' : 'smooth' })));
    rail.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      rail.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * step(), behavior: reduceMotion() ? 'auto' : 'smooth' });
    });

    root.dataset.ready = 'true';
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
