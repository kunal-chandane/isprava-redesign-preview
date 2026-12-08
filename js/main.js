/* ==========================================================================
   Isprava — interaction layer
   · scroll-driven header (transparent → white, logo #A18F60, nav #48371F)
   · hero parallax without jitter (transform-only, lerped, one rAF loop)
   · Longevity: scrubbed text fade, image reveal, fixed-slot count-up numbers
   · destinations accordion, carousels (buttons + drag), stories, footer
   ========================================================================== */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement, body = doc.body;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  var easeIO = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  var vh = window.innerHeight, vw = window.innerWidth;

  /* ---------------------------------------------------------------- header */
  var hdr = $('#hdr'), hero = $('[data-hero]');
  var heroH = hero.offsetHeight;
  function updateHeader(y) {
    var solid = y > heroH - 89;
    if (hdr.classList.contains('solid') !== solid) hdr.classList.toggle('solid', solid);
  }

  /* ----------------------------------------------------- mobile menu / nav */
  var burger = $('#burger'), menu = $('#menu');
  function setMenu(open) {
    body.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.setAttribute('aria-hidden', !open);
  }
  burger.addEventListener('click', function () { setMenu(!body.classList.contains('menu-open')); });

  /* ------------------------------------------------------- smooth anchoring */
  var scrolling = null;
  function scrollToY(target, dur) {
    var start = window.pageYOffset, dist = target - start;
    if (reduce || Math.abs(dist) < 2) { window.scrollTo(0, target); return; }
    var t0 = performance.now(); dur = dur || clamp(Math.abs(dist) / 2.2, 700, 1500);
    cancelAnimationFrame(scrolling);
    (function step(now) {
      var t = clamp((now - t0) / dur, 0, 1);
      window.scrollTo(0, start + dist * easeIO(t));
      if (t < 1) scrolling = requestAnimationFrame(step);
    })(t0);
  }
  ['wheel', 'touchstart', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function () { cancelAnimationFrame(scrolling); }, { passive: true });
  });
  doc.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href');
    if (id.length < 2) return;
    var el = id === '#top' ? hero : $(id);
    if (!el) return;
    e.preventDefault();
    if (body.classList.contains('menu-open')) setMenu(false);
    var y = id === '#top' ? 0 : el.getBoundingClientRect().top + window.pageYOffset;
    scrollToY(y);
  });

  /* ------------------------------------------------------------ reveal on in */
  var revealEls = $$('[data-reveal]');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else revealEls.forEach(function (el) { el.classList.add('in'); });

  var foot = $('#footer');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en, o) {
      if (en[0].isIntersecting) { foot.classList.add('in'); o.disconnect(); }
    }, { threshold: .18 }).observe(foot);
  } else foot.classList.add('in');

  /* ------------------------------------------------------------ count-up
     Every character gets a slot whose width is the width of its FINAL glyph,
     so the layout never changes while digits tick: no jitter, no reflow, and
     the resting state is identical to the static design. */
  function buildCounter(el) {
    var finalText = el._text || el.textContent.trim();
    el._text = finalText;
    el.setAttribute('aria-label', finalText);
    el.innerHTML = '';
    var slots = [];
    finalText.split('').forEach(function (ch) {
      var s = doc.createElement('span');
      s.className = 'ch'; s.textContent = ch; s.setAttribute('aria-hidden', 'true');
      el.appendChild(s); slots.push({ el: s, ch: ch, digit: /\d/.test(ch), comma: ch === ',' });
    });
    el._slots = slots;
    el._final = parseInt(finalText.replace(/[^\d]/g, ''), 10);
    el._nd = slots.filter(function (s) { return s.digit; }).length;
    el._cur = el._final;
    measureCounter(el);
  }
  /* measure each glyph at its FINAL width, then freeze it. Re-run on resize
     because the font-size changes between breakpoints. */
  function measureCounter(el) {
    var keep = el._cur;
    el._slots.forEach(function (s) { s.el.style.width = ''; s.el.style.opacity = 1; s.el.textContent = s.ch; });
    el._slots.forEach(function (s) { s.w = s.el.getBoundingClientRect().width; });
    el._slots.forEach(function (s) { s.el.style.width = s.w + 'px'; if (s.digit) s.el.classList.add('d'); });
    paintCounter(el, keep);
  }
  function paintCounter(el, x) {
    el._cur = x;
    var str = String(x), n = el._nd, j = 0, i, s;
    var visible = [];
    for (i = 0; i < el._slots.length; i++) {
      s = el._slots[i];
      if (s.digit) {
        var idx = str.length - (n - j), v = idx >= 0 ? str.charAt(idx) : '';
        s.el.textContent = v || s.ch;
        s.el.style.opacity = v ? 1 : 0;
        visible[i] = !!v; j++;
      } else if (s.comma) {
        // a comma shows only when the digit to its left is on screen
        var left = i - 1; while (left >= 0 && !el._slots[left].digit) left--;
        s.el.style.opacity = visible[left] ? 1 : 0; visible[i] = visible[left];
      } else { s.el.style.opacity = 1; visible[i] = true; }
    }
  }
  function runCounter(el, delay) {
    if (el._ran) return; el._ran = true;
    if (reduce) { paintCounter(el, el._final); return; }
    var dur = 2400, t0 = null;
    setTimeout(function () {
      requestAnimationFrame(function frame(now) {
        if (t0 === null) t0 = now;
        var t = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - t, 4);
        paintCounter(el, Math.round(el._final * e));
        if (t < 1) requestAnimationFrame(frame); else paintCounter(el, el._final);
      });
    }, delay || 0);
  }
  function initCounters() {
    var counters = $$('[data-count]');
    counters.forEach(buildCounter);
    if (reduce) { counters.forEach(function (c) { c._ran = true; }); return; }
    counters.forEach(function (c, k) {
      c._delay = c.closest('[data-stats]') ? (k % 2) * 140 : 0;   // 2-column grid → stagger by column
      paintCounter(c, 0);                                          // start at 0 so nothing flashes the final value
    });
    // Each number triggers on its own as soon as it is on screen (works for
    // any layout: 2-col desktop, stacked tablet, phone), with a scroll check
    // as a safety net in case IntersectionObserver is unavailable.
    var pending = counters.slice();
    function check() {
      var h = window.innerHeight;
      pending = pending.filter(function (c) {
        var r = c.getBoundingClientRect();
        if (r.bottom > 0 && r.top < h * .92) { runCounter(c, c._delay); return false; }
        return true;
      });
      if (!pending.length) { window.removeEventListener('scroll', check); }
    }
    if ('IntersectionObserver' in window) {
      var cio = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          cio.unobserve(en.target); runCounter(en.target, en.target._delay);
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
      counters.forEach(function (c) { cio.observe(c); });
    }
    window.addEventListener('scroll', check, { passive: true });
    setTimeout(check, 400);
    var rt;
    window.addEventListener('resize', function () {
      clearTimeout(rt); rt = setTimeout(function () { counters.forEach(measureCounter); }, 120);
    });
  }

  /* --------------------------------------------- scroll-linked (lerped) fx */
  var scrubs = $$('[data-scrub]').map(function (el) {
    return { el: el, delay: parseFloat(el.getAttribute('data-scrub-delay') || 0), cur: 0 };
  });
  var photo = $('[data-photo]'), photoImg = photo && $('img', photo);
  var photoState = { cur: 0, par: 0 };
  var parallax = $$('[data-parallax]').map(function (el) {
    return { el: el, k: parseFloat(el.getAttribute('data-parallax')), sec: el.parentElement, cur: 0 };
  });
  var heroMedia = $('[data-hero-media]'), heroContent = $('[data-hero-content]');
  var heroCur = 0;
  var lifeSection = $('[data-life]');

  var rafId = 0, lastY = -1;
  function frame() {
    rafId = 0;
    var y = window.pageYOffset, moving = false;
    var k = reduce ? 1 : .11;

    updateHeader(y);

    /* hero — media drifts and gently scales from its bottom edge so the top
       never uncovers; text rises & fades. At scrollY 0 the framing is exactly
       the design (1440 × 900, scale 1). */
    var target = clamp(y, 0, heroH * 1.1);
    heroCur = lerp(heroCur, target, k);
    if (Math.abs(heroCur - target) < .05) heroCur = target; else moving = true;
    if (heroCur <= heroH * 1.1) {
      var ty = heroCur * .28, sc = 1 + (ty / heroH) * 1.05;
      heroMedia.style.transform = 'translate3d(0,' + ty.toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ')';
      heroContent.style.transform = 'translate3d(0,' + (-heroCur * .14).toFixed(2) + 'px,0)';
      heroContent.style.opacity = clamp(1 - heroCur / (heroH * .5), 0, 1).toFixed(3);
    }

    /* Longevity text — opacity 0 → 100 % scrubbed to scroll */
    scrubs.forEach(function (s) {
      var r = s.el.getBoundingClientRect();
      var t = clamp((vh * .94 - r.top - s.delay * vh) / (vh * .3), 0, 1);
      s.cur = lerp(s.cur, t, k * 1.2);
      if (Math.abs(s.cur - t) < .002) s.cur = t; else moving = true;
      var e = easeOut(s.cur);
      s.el.style.opacity = e.toFixed(3);
      s.el.style.transform = 'translate3d(0,' + ((1 - e) * 30).toFixed(2) + 'px,0)';
    });

    /* Longevity photo — rises into view: clip + scale + inner drift */
    if (photo) {
      var pr = photo.getBoundingClientRect();
      var pt = clamp((vh * .98 - pr.top) / (vh * .62), 0, 1);
      var pp = clamp((vh / 2 - (pr.top + pr.height / 2)) / (vh / 2 + pr.height / 2), -1, 1);
      photoState.cur = lerp(photoState.cur, pt, k);
      photoState.par = lerp(photoState.par, pp, k);
      if (Math.abs(photoState.cur - pt) < .002) photoState.cur = pt; else moving = true;
      if (Math.abs(photoState.par - pp) < .002) photoState.par = pp; else moving = true;
      var pe = easeOut(photoState.cur);
      photo.style.opacity = clamp(pe * 1.6, 0, 1).toFixed(3);
      photo.style.clipPath = 'inset(' + ((1 - pe) * 16).toFixed(2) + '% 0 0 0)';
      var drift = -photoState.par * 34;
      photoImg.style.transform = 'translate3d(0,' + drift.toFixed(2) + 'px,0) scale(' + (1 + (1 - pe) * .16 + .06).toFixed(4) + ')';
    }

    /* generic section parallax (zero offset when the section is centred) */
    parallax.forEach(function (p) {
      var r = p.sec.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var pp2 = clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2), -1, 1);
      p.cur = lerp(p.cur, pp2, k);
      if (Math.abs(p.cur - pp2) < .002) p.cur = pp2; else moving = true;
      var amp = p.k * r.height * .5, t = -p.cur * amp;
      var sc = p.el.classList.contains('dest__bg') ? 1 : 1 + (Math.abs(t) * 2) / r.height + .002;
      p.el.style.transform = 'translate3d(0,' + t.toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ')';
    });

    if (moving || y !== lastY) { lastY = y; if (moving) rafId = requestAnimationFrame(frame); }
  }
  function kick() { if (!rafId) rafId = requestAnimationFrame(frame); }
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', function () {
    vh = window.innerHeight; vw = window.innerWidth; heroH = hero.offsetHeight; kick();
    carousels.forEach(function (c) { c.update(true); });
  });

  /* --------------------------------------------------- destinations accordion */
  var dests = $('#dests');
  if (dests) {
    var cards = $$('.dc', dests);
    var setActive = function (c) {
      cards.forEach(function (x) { x.classList.toggle('is-active', x === c); });
      dests.classList.toggle('has-active', !!c);
    };
    cards.forEach(function (c) {
      c.addEventListener('mouseenter', function () { if (window.matchMedia('(min-width:1101px)').matches) setActive(c); });
      c.addEventListener('focus', function () { setActive(c); });
    });
    dests.addEventListener('mouseleave', function () { setActive(null); });
    dests.addEventListener('focusout', function (e) { if (!dests.contains(e.relatedTarget)) setActive(null); });
  }

  /* ----------------------------------------------------------------- carousels */
  var carousels = [];
  var narrow = window.matchMedia('(max-width:1100px)');   // native scroll-snap rows at this size and below

  /* Desktop mouse: drag a native scroller like a touch swipe (touch already scrolls natively). */
  function mouseDragScroll(el) {
    var d = null;
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0 || !narrow.matches) return;
      d = { x: e.clientX, left: el.scrollLeft, moved: false };
    });
    window.addEventListener('pointermove', function (e) {
      if (!d) return;
      var dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 5) { d.moved = true; el.classList.add('is-dragging'); }
      if (d.moved) el.scrollLeft = d.left - dx;
    });
    function end(e) {
      if (!d) return;
      var moved = d.moved, dx = e.clientX - d.x; d = null;
      if (!moved) return;
      // glide to the neighbouring card the way a touch fling would, then let snap settle
      var kids = Array.prototype.slice.call(el.querySelectorAll('.dc,.hv,.dcard')), pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
      var er = el.getBoundingClientRect(), best = null, bd = 1e9;
      kids.forEach(function (k) {
        var x = el.scrollLeft + k.getBoundingClientRect().left - er.left - pad, dist = Math.abs(x - (el.scrollLeft + (dx < -40 ? 80 : dx > 40 ? -80 : 0)));
        if (dist < bd) { bd = dist; best = x; }
      });
      el.classList.remove('is-dragging');
      if (best !== null) el.scrollTo({ left: best, behavior: 'smooth' });
    }
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    el.addEventListener('dragstart', function (e) { e.preventDefault(); });
  }
  ['#dests'].forEach(function (sel) { var n = $(sel); if (n) mouseDragScroll(n); });

  function makeCarousel(o) {
    var track = $(o.track), view = $(o.view), prev = $(o.prev), next = $(o.next);
    if (!track) return;
    var items = $$(o.item, track), i = 0, step = 0, drag = null, tick = 0;
    function measure() { step = items.length > 1 ? items[1].offsetLeft - items[0].offsetLeft : items[0].offsetWidth; }
    function padLeft() { return parseFloat(getComputedStyle(view).scrollPaddingLeft) || parseFloat(getComputedStyle(view).paddingLeft) || 0; }
    function itemX(n) { return view.scrollLeft + items[n].getBoundingClientRect().left - view.getBoundingClientRect().left - padLeft(); }
    function sync() {
      if (prev) prev.disabled = i === 0;
      if (next) next.disabled = i === items.length - 1;
      if (o.onChange) o.onChange(i, items.length);
    }
    function render(skip) {
      if (narrow.matches) { track.style.transform = ''; syncNative(); return; }
      if (view.scrollLeft) view.scrollLeft = 0;
      if (skip) track.style.transition = 'none';
      track.style.transform = 'translate3d(' + (-i * step) + 'px,0,0)';
      if (skip) { track.offsetHeight; track.style.transition = ''; }
      sync();
    }
    /* native mode: index follows the scroll position */
    function syncNative() {
      var x = view.scrollLeft, best = 0, bd = 1e9, max = view.scrollWidth - view.clientWidth;
      items.forEach(function (it, n) { var d = Math.abs(itemX(n) - x); if (d < bd) { bd = d; best = n; } });
      i = x >= max - 2 ? items.length - 1 : best;
      sync();
    }
    function go(n) {
      i = clamp(n, 0, items.length - 1);
      if (narrow.matches) { view.scrollTo({ left: itemX(i), behavior: 'smooth' }); sync(); return; }
      render();
    }
    view.addEventListener('scroll', function () {
      if (!narrow.matches || tick) return;
      tick = requestAnimationFrame(function () { tick = 0; syncNative(); });
    }, { passive: true });
    mouseDragScroll(view);
    prev && prev.addEventListener('click', function () { go(i - 1); });
    next && next.addEventListener('click', function () { go(i + 1); });
    view.addEventListener('pointerdown', function (e) {
      if (narrow.matches) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, base: -i * step, moved: false, id: e.pointerId };
    });
    view.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - drag.y)) {
        drag.moved = true; view.classList.add('drag'); track.style.transition = 'none';
        try { view.setPointerCapture(drag.id); } catch (_) {}
      }
      if (drag.moved) {
        var edge = (i === 0 && dx > 0) || (i === items.length - 1 && dx < 0);
        track.style.transform = 'translate3d(' + (drag.base + dx * (edge ? .35 : 1)) + 'px,0,0)';
      }
    });
    function end(e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, moved = drag.moved; drag = null;
      view.classList.remove('drag'); track.style.transition = '';
      if (moved) {
        if (Math.abs(dx) > Math.min(90, step * .16)) go(i + (dx < 0 ? 1 : -1)); else render();
        view.addEventListener('click', function stop(ev) { ev.preventDefault(); ev.stopPropagation(); }, { capture: true, once: true });
      }
    }
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    items.forEach(function (it) { $$('img', it).forEach(function (im) { im.addEventListener('dragstart', function (e) { e.preventDefault(); }); }); });
    var api = { update: function (skip) { measure(); render(skip); } };
    carousels.push(api); measure(); render(true);
    return api;
  }
  var homesCur = $('#homesCur'), homesFill = $('#homesFill');
  makeCarousel({
    track: '#homesTrack', view: '.homes__view', item: '.hv', prev: '#homesPrev', next: '#homesNext',
    onChange: function (i, n) {
      homesCur.textContent = ('0' + (i + 1)).slice(-2);
      homesFill.style.width = (120 * (i + 1) / n) + 'px';
    }
  });
  makeCarousel({ track: '#diffTrack', view: '.diff__view', item: '.dcard', prev: '#diffPrev', next: '#diffNext' });

  /* ----------------------------------------------------------------- lifestyle */
  if (lifeSection) {
    var inds = $$('#lifeInd button'), lifeImg = $('.life__media img', lifeSection), li = 0, lifeTimer;
    var views = [
      ['50% 50%', 1, '50% 50%'], ['28% 40%', 1.14, '28% 40%'], ['72% 58%', 1.18, '72% 58%'],
      ['50% 22%', 1.12, '50% 22%'], ['50% 80%', 1.16, '50% 80%']
    ];
    var setLife = function (n) {
      li = (n + inds.length) % inds.length;
      inds.forEach(function (b, k) { b.classList.toggle('on', k === li); });
      lifeSection.classList.add('swap');
      clearTimeout(lifeTimer);
      lifeTimer = setTimeout(function () { lifeSection.classList.remove('swap'); }, 380);
      var v = views[li % views.length];
      lifeImg.style.objectPosition = v[0]; lifeImg.style.transformOrigin = v[2]; lifeImg.style.transform = 'scale(' + v[1] + ')';
    };
    inds.forEach(function (b, k) { b.addEventListener('click', function () { setLife(k); }); });
    $('#lifePrev').addEventListener('click', function () { setLife(li - 1); });
    $('#lifeNext').addEventListener('click', function () { setLife(li + 1); });
  }

  /* ------------------------------------------------------------------ stories
     Click (or Enter / Space / arrow keys) activates any story. The left
     column is intentionally static, as in the design. */
  var slist = $('#slist');
  if (slist) {
    var rows = $$('li', slist);
    var activate = function (row) {
      rows.forEach(function (r) { var on = r === row; r.classList.toggle('on', on); r.setAttribute('aria-pressed', on); });
    };
    rows.forEach(function (r, k) {
      r.addEventListener('click', function () { activate(r); });
      r.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(r); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault(); var n = rows[clamp(k + (e.key === 'ArrowDown' ? 1 : -1), 0, rows.length - 1)]; n.focus(); activate(n);
        }
      });
    });
  }

  /* ------------------------------------------------------------------- boot */
  function boot() {
    initCounters();
    body.classList.remove('is-loading');
    requestAnimationFrame(function () { body.classList.add('is-ready'); });
    carousels.forEach(function (c) { c.update(true); });
    heroH = hero.offsetHeight; kick();
  }
  var fontsReady = (doc.fonts && doc.fonts.ready) ? doc.fonts.ready : Promise.resolve();
  var heroImg = $('.hero__img');
  var imgReady = heroImg.complete ? Promise.resolve() : new Promise(function (r) { heroImg.addEventListener('load', r); heroImg.addEventListener('error', r); });
  Promise.race([Promise.all([fontsReady, imgReady]), new Promise(function (r) { setTimeout(r, 2200); })]).then(boot);
  if (window.location.hash === '' ) window.scrollTo(0, 0);
  kick();
})();
