(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  var photos = [];

  /* ---------- Gallery: horizontal accordion and filters ---------- */
  var rail = $('#grid'), filters = $('#filters'), count = $('#count');
  var prevBtn = $('#railPrev'), nextBtn = $('#railNext');
  var current = 'All', active = 0, raf = 0;

  function noMotion() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function categories() {
    var out = [];
    photos.forEach(function (p) { if (out.indexOf(p.c) < 0) out.push(p.c); });
    return out;
  }
  function visible() {
    var out = [];
    photos.forEach(function (p, i) { if (current === 'All' || p.c === current) out.push(i); });
    return out;
  }
  function sliceEl(i) { return rail.querySelector('.slice[data-i="' + i + '"]'); }

  /* Keep the open panel centred while it grows, so the scroller follows it. */
  function centerOn(i, instant) {
    var el = sliceEl(i);
    if (!el) return;
    var item = el.closest('.slice-item');
    cancelAnimationFrame(raf);
    function place() { rail.scrollLeft = item.offsetLeft + item.offsetWidth / 2 - rail.clientWidth / 2; }
    if (instant || noMotion()) { place(); return; }
    var t0 = performance.now();
    (function tick(now) {
      place();
      if (now - t0 < 700) raf = requestAnimationFrame(tick);
    })(t0);
  }

  function activate(i, opts) {
    opts = opts || {};
    active = i;
    Array.prototype.forEach.call(rail.querySelectorAll('.slice'), function (b) {
      var idx = Number(b.getAttribute('data-i')), on = idx === i, p = photos[idx];
      b.setAttribute('aria-expanded', String(on));
      b.setAttribute('tabindex', on ? '0' : '-1');
      b.setAttribute('aria-label', (on ? 'Open ' : 'Show ') + p.t + (on ? ' in the viewer' : ''));
    });
    centerOn(i, opts.instant);
    var v = visible(), k = v.indexOf(i);
    prevBtn.disabled = k <= 0;
    nextBtn.disabled = k >= v.length - 1;
  }

  function step(d) {
    var v = visible(), k = v.indexOf(active) + d;
    if (k < 0 || k >= v.length) return;
    activate(v[k]);
  }

  function applyFilter(keep) {
    Array.prototype.forEach.call(rail.children, function (li) {
      li.hidden = !(current === 'All' || li.getAttribute('data-cat') === current);
    });
    Array.prototype.forEach.call(filters.children, function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-f') === current));
    });
    var v = visible(), n = v.length;
    count.textContent = n ? n + (n === 1 ? ' photograph' : ' photographs') + (current === 'All' ? '' : ' in ' + current.toLowerCase()) : 'No photographs yet.';
    if (!n) { prevBtn.disabled = true; nextBtn.disabled = true; return; }
    activate(keep >= 0 && v.indexOf(keep) >= 0 ? keep : v[0], { instant: true });
  }

  function renderGallery(keepId) {
    var cats = categories();
    if (current !== 'All' && cats.indexOf(current) < 0) current = 'All';
    rail.innerHTML = photos.map(function (p, i) {
      return '<li class="slice-item" data-cat="' + esc(p.c) + '" style="--ar:' + (p.w / p.h).toFixed(4) + '">' +
        '<button type="button" class="slice" data-i="' + i + '" aria-expanded="false" tabindex="-1" aria-label="Show ' + esc(p.t) + '">' +
        '<img src="' + esc(p.src) + '" width="' + p.iw + '" height="' + p.ih + '" alt="' + esc(p.alt) + '" decoding="async">' +
        '<span class="v-title" aria-hidden="true">' + esc(p.t) + '</span>' +
        '<span class="cap" aria-hidden="true"><span class="cap-t">' + esc(p.t) + '</span><span class="cap-c">' + esc(p.c) + '</span></span>' +
        '<span class="zoom" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></span>' +
        '</button></li>';
    }).join('');
    filters.innerHTML = ['All'].concat(cats).map(function (c) {
      var n = c === 'All' ? photos.length : photos.filter(function (p) { return p.c === c; }).length;
      return '<button type="button" class="chip" data-f="' + esc(c) + '" aria-pressed="false">' + esc(c) + '<span class="n">' + n + '</span></button>';
    }).join('');
    filters.hidden = cats.length < 2;
    var ids = photos.map(function (p) { return p.id; });
    applyFilter(keepId ? ids.indexOf(keepId) : -1);
  }

  filters.addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    current = b.getAttribute('data-f');
    applyFilter(-1);
  });
  rail.addEventListener('click', function (e) {
    var b = e.target.closest('.slice');
    if (!b) return;
    var i = Number(b.getAttribute('data-i'));
    if (i === active) openLb(i, b); else activate(i);
  });
  rail.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Home' && k !== 'End') return;
    if (!e.target.closest('.slice')) return;
    e.preventDefault();
    var v = visible(), cur = v.indexOf(active);
    var next = k === 'ArrowLeft' ? cur - 1 : k === 'ArrowRight' ? cur + 1 : k === 'Home' ? 0 : v.length - 1;
    next = Math.max(0, Math.min(v.length - 1, next));
    activate(v[next]);
    sliceEl(v[next]).focus({ preventScroll: true });
  });
  prevBtn.addEventListener('click', function () { step(-1); });
  nextBtn.addEventListener('click', function () { step(1); });


  /* ---------- Lightbox ---------- */
  var lb = $('#lb'), lbWin = $('#lbWindow'), lbBackdrop = $('#lbBackdrop');
  var lbImg = $('#lbImg'), lbStage = $('#lbStage');
  var lbClose = $('#lbClose'), lbPrev = $('#lbPrev'), lbNext = $('#lbNext');
  var list = [], pos = 0, opener = null, closing = false;
  var canAnimate = typeof lbWin.animate === 'function';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var EASE_OUT = 'cubic-bezier(.16, 1, .3, 1)';
  var EASE_IN = 'cubic-bezier(.6, 0, .2, 1)';

  function show(dir) {
    var p = photos[list[pos]];
    lbImg.src = p.src;
    lbImg.alt = p.alt;
    $('#lbPos').textContent = (pos + 1) + ' of ' + list.length;
    $('#lbTitle').textContent = p.t;
    $('#lbNote').textContent = p.note;
    var rows = [['Subject', p.c], ['Camera', p.cam], ['Lens', p.lens], ['Aperture', p.ap], ['Shutter', p.sh], [p.film ? 'Film' : 'Sensitivity', p.film || p.iso]];
    $('#lbExif').innerHTML = rows.filter(function (r) { return r[1]; }).map(function (r) {
      return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>';
    }).join('');
    if (dir && canAnimate && !reduce.matches) {
      lbImg.animate(
        [{ opacity: 0, transform: 'translateX(' + (dir * 36) + 'px)' }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: EASE_OUT }
      );
    }
  }

  function onScreen(r) {
    return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }
  function thumbFor(idx) {
    var t = rail.querySelector('.slice[data-i="' + idx + '"]');
    return t && !t.closest('.slice-item').hidden ? t : null;
  }
  /* A transform that shrinks the window onto a rectangle on the page. */
  function squashTo(rect) {
    var w = lbWin.getBoundingClientRect();
    var dx = (rect.left + rect.width / 2) - (w.left + w.width / 2);
    var dy = (rect.top + rect.height / 2) - (w.top + w.height / 2);
    var s = Math.max(rect.width / w.width, 0.12);
    return 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')';
  }

  function openLb(i, el) {
    list = visible();
    pos = list.indexOf(i);
    if (pos < 0) { list = photos.map(function (_, k) { return k; }); pos = i; }
    opener = el || null;
    closing = false;
    lb.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    show(0);
    lbClose.focus({ preventScroll: true });
    if (!canAnimate) return;
    if (reduce.matches) {
      lbBackdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      lbWin.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });
      return;
    }
    var r = el ? el.getBoundingClientRect() : null;
    var from = r && onScreen(r) ? squashTo(r) : 'scale(.92)';
    lbBackdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    lbWin.animate(
      [{ transform: from, opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }],
      { duration: 520, easing: EASE_OUT }
    );
    lbImg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, delay: 200, easing: 'ease-out', fill: 'backwards' });
  }

  function finishClose() {
    lb.hidden = true;
    document.documentElement.style.overflow = '';
    closing = false;
    var t = thumbFor(list[pos]) || (opener && document.contains(opener) ? opener : null);
    if (t) t.focus();
  }
  function closeLb() {
    if (lb.hidden || closing) return;
    closing = true;
    if (!canAnimate) { finishClose(); return; }
    var back = lbBackdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    var win;
    if (reduce.matches) {
      win = lbWin.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' });
    } else {
      var t = thumbFor(list[pos]);
      var r = t ? t.getBoundingClientRect() : null;
      var to = r && onScreen(r) ? squashTo(r) : 'scale(.94)';
      win = lbWin.animate(
        [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: to, opacity: 0 }],
        { duration: 380, easing: EASE_IN, fill: 'forwards' }
      );
    }
    win.onfinish = function () { finishClose(); win.cancel(); back.cancel(); };
  }
  function go(d) {
    pos = (pos + d + list.length) % list.length;
    show(d);
    activate(list[pos]);
  }

  lbClose.addEventListener('click', closeLb);
  lbBackdrop.addEventListener('click', closeLb);
  lbPrev.addEventListener('click', function () { go(-1); });
  lbNext.addEventListener('click', function () { go(1); });

  document.addEventListener('keydown', function (e) {
    if (lb.hidden || closing) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLb(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    else if (e.key === 'Tab') {
      var first = lbClose, last = lbNext;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  var startX = null;
  lbStage.addEventListener('pointerdown', function (e) { startX = e.clientX; });
  lbStage.addEventListener('pointercancel', function () { startX = null; });
  lbStage.addEventListener('pointerup', function (e) {
    if (startX === null) return;
    var dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  });

  /* ---------- Contact ---------- */
  var addr = $('#mailAddr'), note = $('#copyNote');
  $('#copyBtn').addEventListener('click', function () {
    var text = addr.textContent;
    function fallback() {
      try {
        var range = document.createRange();
        range.selectNodeContents(addr);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      } catch (err) { /* selection is optional */ }
      note.textContent = 'The address is selected. Copy it with your keyboard or the share menu.';
    }
    try {
      navigator.clipboard.writeText(text).then(function () {
        note.textContent = 'Email address copied.';
      }, fallback);
    } catch (err) { fallback(); }
  });


  /* ---------- Load photos.json and draw the page ---------- */
  function safeFile(f) { return typeof f === 'string' && /^images\/[A-Za-z0-9_\-\/.]+$/.test(f) && f.indexOf('..') < 0; }
  fetch('photos.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('photos.json ' + r.status); return r.json(); })
    .then(function (d) {
      (d.items || []).forEach(function (it) {
        if (!it || !safeFile(it.file)) return;
        var w = it.w > 0 ? it.w : 1500, h = it.h > 0 ? it.h : 1000;
        var p = { id: String(it.id), src: it.file, w: w, h: h, iw: w, ih: h, t: it.t || 'Untitled', c: it.c || 'Uncategorized', note: it.note || '',
          cam: it.cam, lens: it.lens, ap: it.ap, sh: it.sh, film: it.film, iso: it.iso };
        p.alt = p.t + ', ' + p.c.toLowerCase() + ' photograph';
        photos.push(p);
      });
      var about = $('#aboutImg');
      if (safeFile(d.about)) { about.src = d.about; about.hidden = false; }
      else { about.closest('.about').classList.add('no-img'); }
      renderGallery();
    })
    .catch(function () {
      count.textContent = 'The gallery could not be loaded. Please try again shortly.';
      prevBtn.disabled = true; nextBtn.disabled = true;
    });

  $('#year').textContent = new Date().getFullYear();
})();
