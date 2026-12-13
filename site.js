(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  var photos = [];
  var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
  function fmtDate(d) {
    if (!ISO_DAY.test(d || '')) return '';
    var q = d.split('-'), dt = new Date(Number(q[0]), Number(q[1]) - 1, Number(q[2]));
    return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  }

  /* ---------- Gallery: horizontal accordion and filters ---------- */
  var rail = $('#grid'), filters = $('#filters'), count = $('#count');
  var prevBtn = $('#railPrev'), nextBtn = $('#railNext');
  var flt = { c: 'All', y: 'All', film: 'All' }, sortKey = 'custom', active = 0, raf = 0;
  var selS = $('#fSubject'), selD = $('#fDate'), selF = $('#fFilm'), selO = $('#fSort'), resetBtn = $('#fReset');

  function noMotion() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function categories() {
    var out = [];
    photos.forEach(function (p) { if (p.c && out.indexOf(p.c) < 0) out.push(p.c); });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function films() {
    var out = [];
    photos.forEach(function (p) { if (p.film && out.indexOf(p.film) < 0) out.push(p.film); });
    return out.sort(function (a, b) { return a.localeCompare(b); });
  }
  function years() {
    var out = [];
    photos.forEach(function (p) { var y = (p.d || '').slice(0, 4); if (y && out.indexOf(y) < 0) out.push(y); });
    return out.sort().reverse();
  }
  function matches(p) {
    return (flt.c === 'All' || p.c === flt.c) && (flt.film === 'All' || p.film === flt.film) && (flt.y === 'All' || (p.d || '').slice(0, 4) === flt.y);
  }
  function order() {
    var idx = photos.map(function (p, i) { return i; });
    function cmp(a, b) {
      var A = photos[a], B = photos[b], r = 0;
      if (sortKey === 'new' || sortKey === 'old') {
        if (!A.d && !B.d) r = 0; else if (!A.d) return 1; else if (!B.d) return -1;
        else r = A.d < B.d ? -1 : A.d > B.d ? 1 : 0;
        if (sortKey === 'new') r = -r;
      } else if (sortKey === 'subject') r = A.c.localeCompare(B.c) || (A.d < B.d ? -1 : A.d > B.d ? 1 : 0);
      else if (sortKey === 'film') r = A.film.localeCompare(B.film) || (A.d < B.d ? -1 : A.d > B.d ? 1 : 0);
      return r || a - b;
    }
    if (sortKey !== 'custom') idx.sort(cmp);
    return idx;
  }
  function visible() {
    return order().filter(function (i) { return matches(photos[i]); });
  }
  function gridOn() { return rail.getAttribute('data-view') === 'grid'; }
  function sliceEl(i) { return rail.querySelector('.slice[data-i="' + i + '"]'); }

  /* Keep the open panel centred while it grows, so the scroller follows it. */
  function centerOn(i, instant) {
    var el = sliceEl(i);
    if (!el || gridOn()) return;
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
      var open = on || gridOn();
      b.setAttribute('tabindex', open ? '0' : '-1');
      b.setAttribute('aria-label', (open ? 'Open ' : 'Show ') + (p.t || p.c.toLowerCase() + ' photograph') + (open ? ' in the viewer' : ''));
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

  function summary(n) {
    var bits = [];
    if (flt.c !== 'All') bits.push(flt.c.toLowerCase());
    if (flt.film !== 'All') bits.push(flt.film);
    if (flt.y !== 'All') bits.push('from ' + flt.y);
    return n + (n === 1 ? ' photograph' : ' photographs') + (bits.length ? ', ' + bits.join(', ') : '');
  }
  function applyFilter(keep) {
    Array.prototype.forEach.call(rail.children, function (li) {
      li.hidden = !matches(photos[Number(li.getAttribute('data-i'))]);
    });
    selS.className = flt.c !== 'All' ? 'on' : '';
    selD.className = flt.y !== 'All' ? 'on' : '';
    selF.className = flt.film !== 'All' ? 'on' : '';
    selO.className = sortKey !== 'custom' ? 'on' : '';
    resetBtn.hidden = flt.c === 'All' && flt.y === 'All' && flt.film === 'All' && sortKey === 'custom';
    var v = visible(), n = v.length;
    count.textContent = n ? summary(n) : (photos.length ? 'No photographs match these choices.' : 'No photographs yet.');
    if (!n) { prevBtn.disabled = true; nextBtn.disabled = true; return; }
    activate(keep >= 0 && v.indexOf(keep) >= 0 ? keep : v[0], { instant: true });
  }

  function renderGallery(keepId) {
    var cats = categories(), fl = films(), ys = years();
    if (flt.c !== 'All' && cats.indexOf(flt.c) < 0) flt.c = 'All';
    if (flt.film !== 'All' && fl.indexOf(flt.film) < 0) flt.film = 'All';
    if (flt.y !== 'All' && ys.indexOf(flt.y) < 0) flt.y = 'All';
    rail.innerHTML = order().map(function (i) {
      var p = photos[i];
      return '<li class="slice-item" data-i="' + i + '" data-cat="' + esc(p.c) + '" style="--ar:' + (p.w / p.h).toFixed(4) + '">' +
        '<button type="button" class="slice" data-i="' + i + '" aria-expanded="false" tabindex="-1" aria-label="Show ' + esc(p.t || p.c.toLowerCase() + ' photograph') + '">' +
        '<img src="' + esc(p.src) + '" width="' + p.iw + '" height="' + p.ih + '" alt="' + esc(p.alt) + '" decoding="async">' +
        '<span class="v-title" aria-hidden="true">' + esc(p.t) + '</span>' +
        '<span class="cap" aria-hidden="true"><span class="cap-t">' + esc(p.t) + '</span><span class="cap-c">' + esc(p.c) + '</span></span>' +
        '<span class="zoom" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg></span>' +
        '</button></li>';
    }).join('');
    function fill(sel, label, vals, cur, key) {
      sel.innerHTML = '<option value="All">' + label + '</option>' + vals.map(function (v) {
        var n = photos.filter(function (p) { return key(p) === v; }).length;
        return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(v) + ' (' + n + ')</option>';
      }).join('');
      sel.value = cur;
    }
    fill(selS, 'All subjects', cats, flt.c, function (p) { return p.c; });
    fill(selD, 'All years', ys, flt.y, function (p) { return (p.d || '').slice(0, 4); });
    fill(selF, 'All film types', fl, flt.film, function (p) { return p.film; });
    selO.value = sortKey;
    var ids = photos.map(function (p) { return p.id; });
    applyFilter(keepId ? ids.indexOf(keepId) : -1);
  }

  function onPick() {
    flt.c = selS.value; flt.y = selD.value; flt.film = selF.value; sortKey = selO.value;
    var keep = photos[active] ? photos[active].id : null;
    renderGallery(keep);
  }
  [selS, selD, selF, selO].forEach(function (el) { el.addEventListener('change', onPick); });
  resetBtn.addEventListener('click', function () {
    flt = { c: 'All', y: 'All', film: 'All' }; sortKey = 'custom';
    renderGallery(photos[active] ? photos[active].id : null);
  });
  rail.addEventListener('click', function (e) {
    var b = e.target.closest('.slice');
    if (!b) return;
    var i = Number(b.getAttribute('data-i'));
    if (gridOn()) { active = i; openLb(i, b); } else if (i === active) openLb(i, b); else activate(i);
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

  /* ---------- Layout toggle: accordion or standard grid, swapped in place without reloading the page ---------- */
  var VIEW_KEY = 'portfolio-view';
  var viewBtns = Array.prototype.slice.call(document.querySelectorAll('.vt'));
  var stepsEl = $('.steps');
  function setView(v, init) {
    function apply() {
      rail.setAttribute('data-view', v);
      rail.setAttribute('aria-label', v === 'grid' ? 'Photographs' : 'Photographs, scroll sideways');
      viewBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === v)); });
      stepsEl.hidden = v === 'grid';
      var vis = visible();
      if (vis.length && rail.querySelector('.slice')) {
        rail.scrollLeft = 0;
        activate(vis.indexOf(active) >= 0 ? active : vis[0], { instant: true });
      }
    }
    if (!init) { try { localStorage.setItem(VIEW_KEY, v); } catch (e) { /* storage may be blocked */ } }
    if (!init && document.startViewTransition && !noMotion()) document.startViewTransition(apply); else apply();
  }
  viewBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-view');
      if (rail.getAttribute('data-view') !== v) setView(v, false);
    });
  });
  var savedView = null;
  try { savedView = localStorage.getItem(VIEW_KEY); } catch (e) { /* ignore */ }
  setView(savedView === 'grid' ? 'grid' : 'accordion', true);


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
    $('#lbTitle').hidden = !p.t;
    $('#lbWindow').setAttribute('aria-label', p.t || p.c + ' photograph');
    $('#lbNote').textContent = p.note;
    var rows = [['Subject', p.c], ['Date', fmtDate(p.d)], ['Film type', p.film], ['Camera', p.cam], ['Lens', p.lens], ['Aperture', p.ap], ['Shutter', p.sh], ['Sensitivity', p.iso]];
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


  /* ---------- Load photos.json and draw the page ---------- */
  function safeFile(f) { return typeof f === 'string' && /^images\/[A-Za-z0-9_\-\/.]+$/.test(f) && f.indexOf('..') < 0; }
  fetch('photos.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('photos.json ' + r.status); return r.json(); })
    .then(function (d) {
      (d.items || []).forEach(function (it) {
        if (!it || !safeFile(it.file)) return;
        var w = it.w > 0 ? it.w : 1500, h = it.h > 0 ? it.h : 1000;
        var p = { id: String(it.id), src: it.file, w: w, h: h, iw: w, ih: h, t: it.t != null ? String(it.t) : '', c: it.c || 'Uncategorized', note: it.note || '',
          d: ISO_DAY.test(it.d || '') ? it.d : '', film: it.film || '',
          cam: it.cam, lens: it.lens, ap: it.ap, sh: it.sh, iso: it.iso };
        p.alt = (p.t ? p.t + ', ' : '') + p.c.toLowerCase() + ' photograph';
        photos.push(p);
      });
      var about = $('#aboutImg');
      if (safeFile(d.about)) { about.src = d.about; about.hidden = false; } else { about.hidden = true; }
      renderGallery();
    })
    .catch(function () {
      count.textContent = 'The gallery could not be loaded. Please try again shortly.';
      prevBtn.disabled = true; nextBtn.disabled = true;
    });

  $('#year').textContent = new Date().getFullYear();
})();
