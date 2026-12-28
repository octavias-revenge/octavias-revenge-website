// Page behaviour. initSite() runs once per page (and after each page swap in the single-file preview).
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* Mobile menu */
  function setMenu(open) {
    const t = $('.menu-toggle');
    if (!t) return;
    t.setAttribute('aria-expanded', String(open));
    t.textContent = open ? 'Close' : 'Menu';
    $('#site-nav').toggleAttribute('data-open', open);
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('.menu-toggle');
    if (t) return setMenu(t.getAttribute('aria-expanded') !== 'true');
    if (!e.target.closest('#site-nav') || e.target.closest('#site-nav a')) setMenu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('.menu-toggle[aria-expanded=true]')) { setMenu(false); $('.menu-toggle').focus(); }
  });

  /* Sticky purchase bar: after the hero, not over the final call to action */
  function updateBar() {
    const bar = $('.buybar');
    if (!bar) return;
    const hero = $('[data-hero]');
    const final = $('.final');
    const past = hero && hero.getBoundingClientRect().bottom < 80;
    const atEnd = final && final.getBoundingClientRect().top < innerHeight * 0.7;
    const show = Boolean(past && !atEnd);
    bar.toggleAttribute('data-show', show);
    bar.inert = !show;
  }
  addEventListener('scroll', updateBar, { passive: true });
  addEventListener('resize', updateBar);

  /* Calculator */
  function initCalc() {
    const root = $('[data-calc]');
    if (!root) return;
    const C = window.OstrichCalc;
    const spend = $('#calc-spend'), spendR = $('#calc-spend-range'), cut = $('#calc-cut'), cutR = $('#calc-cut-range');
    const out = (k, v) => { $(`[data-out=${k}]`, root).textContent = v; };
    let timer;
    const fill = (r) => r.style.setProperty('--fill', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
    function err(input, text) {
      const p = document.getElementById(input.id + '-err');
      if (p.textContent !== text) p.textContent = text;
      input.setAttribute('aria-invalid', String(Boolean(text)));
    }
    function render() {
      const m = C.parseSpend(spend.value), r = C.parseCut(cut.value);
      err(spend, m === null ? 'Enter an amount from £0 to £1,000,000.' : '');
      err(cut, r === null ? 'Enter a whole number from 0 to 30.' : '');
      if (m !== null) spendR.value = m;
      if (r !== null) cutR.value = r;
      if (m !== null) spendR.setAttribute('aria-valuetext', C.money(Number(spendR.value)));
      if (r !== null) cutR.setAttribute('aria-valuetext', r + '%');
      fill(spendR); fill(cutR);
      clearTimeout(timer);
      if (m === null || r === null) {
        ['saving', 'annual', 'after', 'net', 'payback'].forEach((k) => out(k, '–'));
        $('[data-calc-live]', root).textContent = '';
        $('[data-bar=before]', root).style.width = $('[data-bar=after]', root).style.width = '0';
        return;
      }
      const x = C.calculate(m, r);
      out('annual', C.money(x.annual)); out('saving', C.money(x.saving)); out('after', C.money(x.after));
      out('net', C.netText(x.net)); out('payback', C.paybackText(x.payback));
      const b = $('[data-bar=before]', root), a = $('[data-bar=after]', root);
      b.style.width = x.annual ? '100%' : '0';
      a.style.width = x.annual ? (x.after / x.annual) * 100 + '%' : '0';
      timer = setTimeout(() => {
        $('[data-calc-live]', root).textContent =
          `Hypothetical annual saving ${C.money(x.saving)}. After the audit fee: ${C.netText(x.net)}. Payback: ${C.paybackText(x.payback)}.`;
      }, 700);
    }
    const tidy = () => {
      const m = C.parseSpend(spend.value);
      if (m !== null) spend.value = m.toLocaleString('en-GB', { maximumFractionDigits: 2 });
    };
    spend.addEventListener('input', render);
    spend.addEventListener('blur', tidy);
    cut.addEventListener('input', render);
    spendR.addEventListener('input', () => { spend.value = Number(spendR.value).toLocaleString('en-GB'); render(); });
    cutR.addEventListener('input', () => { cut.value = cutR.value; render(); });
    const form = $('form', root);
    form.addEventListener('submit', (e) => { e.preventDefault(); tidy(); });
    form.addEventListener('reset', () => setTimeout(render));
    render();
    $('[data-calc-live]', root).textContent = '';
    clearTimeout(timer);
  }

  /* Credentials: hover, focus or tap shows the note underneath */
  function initCreds() {
    const root = $('[data-creds]');
    if (!root) return;
    const note = $('#cred-note');
    const buttons = $$('button', root);
    const show = (b) => {
      buttons.forEach((x) => x.setAttribute('aria-expanded', String(x === b)));
      note.textContent = b.dataset.note;
    };
    buttons.forEach((b) => {
      b.addEventListener('click', () => show(b));
      b.addEventListener('mouseenter', () => show(b));
      b.addEventListener('focus', () => show(b));
    });
    const tick = $('[data-ticker]', root);
    if (calm.matches || !('IntersectionObserver' in window)) return;
    let turn = 0;
    const io = new IntersectionObserver((entries) => {
      // Counts up every time it comes back on screen, and resets once it has left.
      const run = ++turn;
      if (!entries[entries.length - 1].isIntersecting) { tick.textContent = '0'; return; }
      const start = performance.now();
      (function step(now) {
        if (run !== turn) return;
        const p = Math.min(1, Math.max(0, now - start) / 1100);
        tick.textContent = Math.round(25 * (1 - (1 - p) ** 2));
        if (p < 1) requestAnimationFrame(step);
      })(start);
    });
    io.observe(tick);
  }

  /* Testimonials: a scrollable row, with buttons */
  function initCarousel() {
    const root = $('[data-carousel]');
    if (!root) return;
    const track = $('.clients__track', root), prev = $('[data-prev]', root), next = $('[data-next]', root);
    const step = () => track.children[1].offsetLeft - track.children[0].offsetLeft;
    const go = (d) => track.scrollBy({ left: d * step(), behavior: calm.matches ? 'auto' : 'smooth' });
    const update = () => {
      prev.disabled = track.scrollLeft < 4;
      next.disabled = track.scrollLeft > track.scrollWidth - track.clientWidth - 4;
      root.toggleAttribute('data-fits', track.scrollWidth <= track.clientWidth + 4);
    };
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);
    update();
  }

  /* Monthly audit slots. Once Stripe is connected they refresh every 30 seconds while the page is being looked at. */
  let fallback = null, shown = '', polling = false, busy = false;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text || ''; return n; };
  const mail = (text) => { const a = el('a', '', text); a.href = 'mailto:wink@octaviasrevenge.co.uk'; return a; };

  let live = false;
  function drawSlots(data, demo = false) {
    const box = $('[data-slots]'), line = $('[data-slots-line]'), S = window.OstrichSlots;
    if (!box) return;
    const v = data && S.view(data, new Date(), demo);
    const key = JSON.stringify(v);
    if (key === shown) return; // unchanged: leave the buttons alone so nobody loses their place
    shown = key;
    if (!v || !v.cards.length) {
      box.replaceChildren(...fallback.map((n) => n.cloneNode(true)));
      if (line) line.hidden = true;
      return;
    }
    const list = el('ul', 'slots__list');
    v.cards.forEach((m) => {
      const li = el('li', m.slots ? 'slot' : 'slot slot--full');
      li.id = 'month-' + m.key;
      const words = el('div');
      words.append(el('b', 'slot__month', `${m.name} ${m.year}`), el('span', 'slot__left', S.slotText(m.slots, 'audit slot')));
      li.append(words);
      if (m.slots && live) {
        // A real booking: the server holds the slot, then hands over to Stripe.
        const f = el('form');
        f.method = 'post';
        f.action = '/api/checkout';
        const month = el('input');
        month.type = 'hidden'; month.name = 'month'; month.value = m.key;
        const b = el('button', 'btn btn--small', `Book ${m.name}`);
        b.type = 'submit';
        f.append(month, b);
        f.addEventListener('submit', () => { b.disabled = true; b.textContent = 'Opening checkout…'; });
        li.append(f);
      } else if (m.slots) {
        const a = el('a', 'btn btn--small', `Book ${m.name}`);
        a.href = window.PREVIEW_BUNDLE ? '#/book/' : '/book/';
        li.append(a);
      } else if (m.next) {
        const a = el('a', 'slot__next', `See ${m.next.name} availability`);
        a.href = '#month-' + m.next.key;
        li.append(a);
      } else {
        const a = mail('Email for next availability');
        a.className = 'slot__next';
        li.append(a);
      }
      list.append(li);
    });
    const had = box.contains(document.activeElement) && document.activeElement.textContent;
    box.replaceChildren(list);
    if (had) ($$('a, button', box).find((a) => a.textContent === had) || $('a, button', box) || box).focus({ preventScroll: true });
    if (line) {
      line.hidden = !v.headline;
      if (v.headline) line.textContent = `${v.headline.name} availability: ${S.slotText(v.headline.slots, 'audit slot')}`;
    }
  }

  async function refreshSlots() {
    if (busy || !$('[data-slots]')) return;
    busy = true;
    try {
      const res = await fetch('/api/availability', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error();
      drawSlots(window.OstrichSlots.check(await res.json()));
    } catch (e) {
      drawSlots(null); // shows "email to reserve" rather than a number that might be wrong
    } finally { busy = false; }
  }

  function initSlots() {
    const tag = document.getElementById('slots-data'), box = $('[data-slots]');
    if (!tag || !box) return;
    fallback = [...box.childNodes].map((n) => n.cloneNode(true));
    shown = '';
    live = tag.hasAttribute('data-live');
    if (!live) {
      const draw = () => { const t = document.getElementById('slots-data'); if (t && !document.hidden) drawSlots(JSON.parse(t.textContent), true); };
      draw();
      // A tab left open over the end of a month drops the old month too.
      if (!polling) { polling = true; document.addEventListener('visibilitychange', draw); setInterval(draw, 60000); }
      return;
    }
    bookingNotice();
    refreshSlots();
    if (polling) return;
    polling = true;
    const look = () => { if (!document.hidden) refreshSlots(); };
    addEventListener('pageshow', (e) => { if (e.persisted) look(); });
    document.addEventListener('visibilitychange', look);
    setInterval(look, 30000);
  }

  /* Coming back from checkout: free a cancelled hold straight away, and explain a refused one */
  function bookingNotice() {
    const q = new URLSearchParams(location.search);
    const cancelled = q.get('cancelled'), why = q.get('booking');
    if (!cancelled && !why) return;
    if (cancelled) fetch('/api/release', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: cancelled }) })
      .catch(() => {}).finally(refreshSlots);
    const text = {
      full: 'Sorry, someone has just taken that slot. Please choose another month.',
      closed: 'That month isn’t open for booking. Please choose another month.',
      error: 'Sorry, checkout couldn’t be opened just now. Please try again, or email me to book.',
    }[why] || (cancelled ? 'Your checkout was cancelled and you haven’t been charged.' : '');
    const box = $('#slots .slots__body');
    if (text && box) {
      const p = el('p', 'slots__notice', text);
      p.setAttribute('role', 'status');
      box.prepend(p);
    }
    history.replaceState(null, '', location.pathname + location.hash);
  }

  /* Confirmation page: only says "booked" once Stripe confirms the payment */
  async function initBooked() {
    const root = $('[data-booked]');
    if (!root) return;
    const show = (state, month) => {
      $$('[data-state]', root).forEach((d) => { d.hidden = d.dataset.state !== state; });
      if (month) $('[data-month]', root).textContent = ` for ${month}`;
    };
    const id = new URLSearchParams(location.search).get('session_id');
    if (!id || window.PREVIEW_BUNDLE) return show(window.PREVIEW_BUNDLE ? 'paid' : 'unknown');
    try {
      const res = await fetch('/api/booking-status?session_id=' + encodeURIComponent(id), { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      const r = await res.json();
      show(['paid', 'processing'].includes(r.status) ? r.status : 'unknown', r.month);
    } catch (e) { show('unknown'); }
  }

  /* Gentle entrances: things fade up as they scroll into view. Skipped for reduced motion. */
  function initReveal() {
    if (calm.matches || !('IntersectionObserver' in window)) return;
    const groups = [
      '.hero__copy > *', '.hero__photo',
      '.section h2', '.arches li', '.savings li', '.pillars li', '.steps li', '.deliver li',
      '.sample', '.shout', '.pull', '.feathers > *', '.posts--home li', '.faqs__group', '.slots',
    ];
    const items = [];
    groups.forEach((sel) => $$(sel).forEach((el) => {
      if (el.closest('[hidden]') || el.classList.contains('rv')) return;
      const i = [...el.parentElement.children].indexOf(el);
      el.style.setProperty('--d', `${Math.min(i, 6) * 0.08}s`);
      el.classList.add('rv');
      items.push(el);
    }));
    const show = (el) => {
      if (!el.classList.contains('rv') || el.classList.contains('rv--in')) return;
      el.classList.add('rv--in');
      io.unobserve(el);
      setTimeout(() => { el.classList.remove('rv', 'rv--in'); el.style.removeProperty('--d'); }, 1600);
    };
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) show(e.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    items.forEach((el) => io.observe(el));
    // Safety net: anything already scrolled past (fast scrolling, jump links) is shown too.
    let queued = false;
    const sweep = () => {
      queued = false;
      items.forEach((el) => { if (el.getBoundingClientRect().top < innerHeight) show(el); });
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(sweep); } }, { passive: true });
    setTimeout(sweep, 2500);
  }

  /* Header: slimmer once the page has scrolled */
  const slim = () => { const h = $('.head'); if (h) h.toggleAttribute('data-slim', scrollY > 40); };
  addEventListener('scroll', slim, { passive: true });

  /* Logo intro. The movement is in site.css; this starts it once the artwork has loaded, throws the sand, then leaves the finished logo. */
  let introDone = false;
  async function initLogo() {
    const logo = $('.logo[data-intro]');
    if (!logo) return;
    const finish = () => { logo.removeAttribute('data-intro'); logo.removeAttribute('data-play'); $$('.logo__stage, .logo__grains', logo).forEach((n) => n.remove()); };
    if (introDone || calm.matches) return finish();
    introDone = true;
    try {
      await Promise.race([
        Promise.all($$('img', logo).map((i) => i.decode())),
        new Promise((ok, no) => setTimeout(no, 4000)),
      ]);
    } catch (e) { return finish(); }
    logo.setAttribute('data-play', '');
    throwSand($('.logo__grains', logo));
    setTimeout(finish, 4400);
  }

  function throwSand(canvas) {
    const g = canvas.getContext('2d'), W = 640, H = 560, floor = H - 128;
    const shades = ['#e3c08f', '#cfa36d', '#f0d6ae', '#b98a55', '#F2A49A'];
    const grains = [];
    const burst = (n, power, spread) => { for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * spread, v = power * (0.35 + Math.random() * 0.75);
      grains.push({ x: W / 2 + (Math.random() - 0.5) * 90, y: floor, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.2 + Math.random() * 3.6, c: shades[i % shades.length], life: 1 });
    } };
    const start = performance.now();
    let last = start, popped = 0;
    (function frame(now) {
      const t = now - start, dt = Math.min(40, now - last) / 16.7;
      last = now;
      if (t > 250 && t < 850 && Math.random() < 0.5) burst(2, 5, 1.6); // the ground stirs
      if (t > 880 && popped === 0) { popped = 1; burst(150, 19, 2.3); } // up she comes
      if (t > 1000 && popped === 1) { popped = 2; burst(60, 12, 2.9); }
      g.clearRect(0, 0, W, H);
      for (const p of grains) {
        p.vy += 0.62 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > floor + 26) p.life -= 0.08 * dt;
        if (p.life <= 0) continue;
        g.globalAlpha = p.life; g.fillStyle = p.c;
        g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
      }
      if (t < 3600 && canvas.isConnected) requestAnimationFrame(frame); else g.clearRect(0, 0, W, H);
    })(start);
  }

  /* Dunes: the edge between sections rolls as you scroll, and swells when you scroll fast */
  let dunes = [], swell = 0, lastY = 0, duneBusy = false;
  function dunePath(p, power, shift, base) {
    let d = 'M0 121V';
    for (let i = 0; i <= 24; i++) {
      const x = i / 24;
      const y = base - power * (0.62 * Math.sin(x * 5.2 + shift + p * 4.2) + 0.38 * Math.sin(x * 9.1 - shift * 1.7 - p * 3));
      d += (i ? 'L' : '') + (i ? (x * 1200).toFixed(0) + ' ' : '') + y.toFixed(1);
    }
    return d + 'V121z';
  }
  function rollDunes() {
    duneBusy = false;
    swell += (Math.min(1, Math.abs(scrollY - lastY) / 90) - swell) * 0.18;
    lastY = scrollY;
    dunes.forEach((d) => {
      const y = d.el.getBoundingClientRect().bottom;
      if (y < -20 || y > innerHeight + 140) return;
      const p = 1 - y / innerHeight, rise = 20 + 16 * Math.sin(Math.PI * Math.min(1, Math.max(0, p))) + 16 * swell;
      d.back.setAttribute('d', dunePath(p * 1.5, rise, d.n * 1.3 + 1.2, 58));
      d.front.setAttribute('d', dunePath(p, rise * 0.85, d.n * 1.3, 72));
    });
    if (swell > 0.02) queueDunes();
  }
  const queueDunes = () => { if (!duneBusy && dunes.length) { duneBusy = true; requestAnimationFrame(rollDunes); } };
  addEventListener('scroll', queueDunes, { passive: true });
  addEventListener('resize', queueDunes);
  function initDunes() {
    dunes = calm.matches ? [] : $$('[data-dune]').map((el, n) => ({ el, n, back: $('.dune__back', el), front: $('.dune__front', el) }));
    queueDunes();
  }

  /* Things that play each time they come on screen: the wing, and Octavia rising out of the sand */
  function initEntrances() {
    if (calm.matches || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((es) => es.forEach((x) => x.target.toggleAttribute('data-wait', !x.isIntersecting)), { rootMargin: '0px 0px -12% 0px' });
    $$('[data-wing], .peek').forEach((n) => { n.setAttribute('data-wait', ''); io.observe(n); });
  }

  /* A purple feather drifts down when someone books, or ruffles the plume */
  function dropFeather(x, y, delay = 0) {
    if (calm.matches || $$('.feather-fall').length > 6) return;
    const f = new Image();
    f.src = PLUME(); f.alt = ''; f.className = 'feather-fall';
    const size = 70 + Math.random() * 50, dir = Math.random() < 0.5 ? -1 : 1, sway = 60 + Math.random() * 60, speed = 95 + Math.random() * 35;
    f.style.width = size + 'px';
    f.style.opacity = 0;
    document.body.append(f);
    const start = performance.now() + delay;
    (function drift(now) {
      const t = Math.max(0, now - start) / 1000, w = t * 1.9;
      const down = y + t * speed + Math.sin(w * 2) * 10;
      const across = Math.min(innerWidth - size, Math.max(0, x - size / 2 + dir * Math.sin(w) * sway * Math.min(1, t)));
      f.style.opacity = now < start ? 0 : Math.min(1, t * 5);
      f.style.transform = `translate3d(${across}px, ${down}px, 0) rotate(${dir * (Math.cos(w) * 38 + 62)}deg) rotateY(${Math.sin(w * 0.8) * 42}deg)`;
      if (down < innerHeight + 220) requestAnimationFrame(drift); else f.remove();
    })(start);
  }
  const PLUME = () => { const p = $('[data-feather] img'); return window.PREVIEW_BUNDLE && p ? p.src : '/assets/feather-small.webp'; };
  document.addEventListener('click', (e) => {
    const plume = e.target.closest('[data-feather]');
    if (plume) {
      const r = plume.getBoundingClientRect();
      plume.removeAttribute('data-shake'); void plume.offsetWidth; plume.setAttribute('data-shake', '');
      [0, 260, 620].forEach((d, i) => dropFeather(r.left + 50 + i * 55, r.top + 10, d));
      return;
    }
    if (e.target.closest('a[href$="#book"]')) dropFeather(e.clientX || innerWidth / 2, Math.max(-60, (e.clientY || 200) - 160));
  });

  function init() {
    initLogo(); slim(); initDunes(); initEntrances();
    $$('[data-year]').forEach((n) => { n.textContent = new Date().getFullYear(); });
    initSlots(); initCalc(); initCreds(); initCarousel(); initBooked(); initReveal();
    updateBar();
  }
  window.initSite = init;
  if (!window.PREVIEW_BUNDLE) init();
})();
