(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  var ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
  function today() {
    var n = new Date();
    return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
  }
  function noMotion() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /* ---------- Sign-in details: kept in this browser only ---------- */
  var KEY = 'portfolio-admin-v1';
  function readStore() {
    var out = null;
    [sessionStorage, localStorage].forEach(function (s) {
      try { var v = s.getItem(KEY); if (v && !out) out = JSON.parse(v); } catch (e) { /* storage may be blocked */ }
    });
    return out;
  }
  function writeStore(cfg, keep) {
    try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    try { (keep ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ }
  }
  function clearStore() {
    try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }

  var cfg = null;
  var origin = guessRepo();
  function guessRepo() {
    var h = location.hostname, seg = location.pathname.split('/').filter(Boolean);
    if (/\.github\.io$/i.test(h)) {
      var owner = h.split('.')[0];
      var repo = seg.length > 1 || (seg.length === 1 && seg[0] !== 'admin') ? seg[0] : owner + '.github.io';
      return { owner: owner, repo: repo };
    }
    return { owner: '', repo: '' };
  }

  /* ---------- GitHub API ---------- */
  function repoBase() { return '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo); }
  function branchRef() { return cfg.branch.split('/').map(encodeURIComponent).join('/'); }
  async function gh(path, opts) {
    opts = opts || {};
    var res;
    try {
      res = await fetch('https://api.github.com' + path, {
        method: opts.method || 'GET',
        headers: Object.assign({
          'Accept': 'application/vnd.github+json',
          'Authorization': 'Bearer ' + cfg.token,
          'X-GitHub-Api-Version': '2022-11-28'
        }, opts.body ? { 'Content-Type': 'application/json' } : {}),
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        cache: 'no-store'
      });
    } catch (e) {
      var ne = new Error('Could not reach GitHub. Check your connection.'); ne.status = 0; throw ne;
    }
    if (!res.ok) {
      var msg = '';
      try { msg = (await res.json()).message || ''; } catch (e) { /* no body */ }
      var err = new Error(msg || ('GitHub returned ' + res.status)); err.status = res.status; throw err;
    }
    return res.status === 204 ? null : res.json();
  }
  function b64ToText(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function blobToB64(blob) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result).split(',')[1]); };
      fr.onerror = function () { reject(new Error('read')); };
      fr.readAsDataURL(blob);
    });
  }

  /* ---------- State ---------- */
  var items = [], about = null, orig = { items: [], about: null };
  var staged = {};        /* file path -> { blob, url } for photos not yet saved */
  var dirty = false, busy = false, typeTimer = 0, dragK = -1, jumping = false;
  var statusEl = $('#abarStatus'), saveBtn = $('#saveBtn'), discardBtn = $('#discardBtn'), addBtn = $('#addBtn');
  var fileInput = $('#fileInput'), clearBtn = $('#clearSamples'), tray = $('#tray'), bar = $('#adminBar'), adminSec = $('#editor');

  function say(msg) { statusEl.textContent = msg || ''; }
  function rand8() {
    var a = new Uint8Array(8); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function srcFor(file) { return staged[file] ? staged[file].url : '../' + file; }
  function syncBar() {
    saveBtn.disabled = !dirty || busy;
    discardBtn.disabled = !dirty || busy;
    addBtn.disabled = busy;
    clearBtn.hidden = !items.some(function (it) { return /^images\/sample\//.test(it.file); });
    clearBtn.disabled = busy;
    $('#aboutPick').disabled = busy;
    $('#aboutClear').disabled = busy || !about;
    document.body.classList.toggle('has-bar', !bar.hidden);
  }
  function touch() { dirty = true; syncBar(); }

  /* ---------- Sign in and load ---------- */
  function showSignin(msg, isErr) {
    $('#signin').hidden = false; $('#editor').hidden = true; bar.hidden = true; $('#signOut').hidden = true;
    var m = $('#signinMsg'); m.textContent = msg || ''; m.classList.toggle('err', !!isErr);
    document.body.classList.remove('has-bar');
  }
  async function loadRemote() {
    var repo = await gh(repoBase());
    if (!repo.permissions || !repo.permissions.push) {
      var e = new Error('This token can read the repository but not change it. Give it Contents: Read and write.'); e.status = 403; throw e;
    }
    var data = { v: 1, about: null, items: [] };
    try {
      var f = await gh(repoBase() + '/contents/photos.json?ref=' + encodeURIComponent(cfg.branch));
      data = JSON.parse(b64ToText(f.content));
    } catch (e2) {
      if (e2.status !== 404) throw e2;
    }
    orig = { items: (data.items || []).map(cleanItem).filter(Boolean), about: typeof data.about === 'string' ? data.about : null };
    resetDraft();
  }
  function cleanItem(it) {
    if (!it || typeof it.file !== 'string' || !/^images\/[A-Za-z0-9_\-\/.]+$/.test(it.file) || it.file.indexOf('..') >= 0) return null;
    var o = { id: String(it.id || 'p' + rand8()).slice(0, 40), file: it.file, w: it.w > 0 ? Math.round(it.w) : 1500, h: it.h > 0 ? Math.round(it.h) : 1000,
      t: String(it.t || '').slice(0, 80), c: String(it.c || '').slice(0, 40),
      d: ISO_DAY.test(String(it.d || '')) ? String(it.d) : '', film: String(it.film || '').slice(0, 40), note: String(it.note || '').slice(0, 240) };
    ['cam', 'lens', 'ap', 'sh', 'iso'].forEach(function (k) { if (it[k]) o[k] = String(it[k]).slice(0, 60); });
    return o;
  }
  function resetDraft() {
    Object.keys(staged).forEach(function (k) { URL.revokeObjectURL(staged[k].url); });
    staged = {};
    items = JSON.parse(JSON.stringify(orig.items));
    about = orig.about;
    dirty = false;
    renderAbout();
    renderTray();
    syncBar();
  }
  function enter() {
    $('#signin').hidden = true; $('#editor').hidden = false; bar.hidden = false; $('#signOut').hidden = false;
    syncBar();
  }
  async function begin(c, keep) {
    cfg = c;
    var btn = $('#signinBtn'); btn.disabled = true;
    showSignin('Checking with GitHub…');
    try {
      await loadRemote();
      writeStore(cfg, keep);
      enter();
      say(items.length ? items.length + ' photographs loaded.' : 'No photographs yet. Choose Add photos to upload your first ones.');
    } catch (err) {
      cfg = null;
      var s = err.status;
      showSignin(s === 401 ? 'GitHub did not accept that token. Check it and try again.' :
        s === 404 ? 'Repository or branch not found, or the token has no access to it. Check the names and the token\'s repository access.' :
        err.message, true);
      if (s === 401) clearStore();
    }
    btn.disabled = false;
  }
  $('#signinForm').addEventListener('submit', function (e) {
    e.preventDefault();
    begin({
      owner: $('#fOwner').value.trim(), repo: $('#fRepo').value.trim(),
      branch: $('#fBranch').value.trim() || 'main', token: $('#fToken').value.trim()
    }, $('#fKeep').checked);
    $('#fToken').value = '';
  });
  $('#signOut').addEventListener('click', function () {
    clearStore(); cfg = null; items = []; dirty = false;
    showSignin('Signed out.');
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- About photo ---------- */
  function renderAbout() {
    var th = $('#aboutThumb');
    th.innerHTML = about ? '<img src="' + esc(srcFor(about)) + '" alt="" width="72" height="90">' : '<div class="about-none">No photo</div>';
    $('#aboutNote').textContent = about ? 'Shown across the top of the page.' : 'The top of the page is a plain colour until you add one.';
  }
  $('#aboutPick').addEventListener('click', function () { $('#aboutFile').click(); });
  $('#aboutFile').addEventListener('change', async function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    busy = true; syncBar(); say('Preparing the top image…');
    try {
      var prep = await prepare(f, 2400);
      var file = 'images/about-' + rand8() + '.jpg';
      staged[file] = { blob: prep.blob, url: URL.createObjectURL(prep.blob) };
      about = file;
      renderAbout(); touch();
      say('Top image chosen. Save changes to publish.');
    } catch (e) { say('That file could not be read as an image.'); }
    busy = false; syncBar();
  });
  $('#aboutClear').addEventListener('click', function () { about = null; renderAbout(); touch(); say('Top image removed. Save changes to publish.'); });

  /* ---------- Tray ---------- */
  /* ---------- Subject, Date and Film type: dropdowns built from what the gallery already uses ---------- */
  var addState = { c: '', d: '', film: '' }, fixState = { c: '', d: '', film: '' };
  var pending = [];
  var addPanel = $('#addPanel'), fixPanel = $('#fixPanel'), addAttrs = $('#addAttrs'), fixAttrs = $('#fixAttrs');
  var addGo = $('#addGo'), pickInfo = $('#pickInfo'), addMsg = $('#addMsg');
  var LABEL = { c: 'Subject', film: 'Film type' };
  function isIncomplete(it) { return !it.c || !ISO_DAY.test(it.d || '') || !it.film; }
  function missingOf(it) {
    var m = [];
    if (!it.c) m.push('Subject');
    if (!ISO_DAY.test(it.d || '')) m.push('Date');
    if (!it.film) m.push('Film type');
    return m;
  }
  function attrValues(kind, extra) {
    var out = [];
    items.forEach(function (it) { var v = it[kind]; if (v && out.indexOf(v) < 0) out.push(v); });
    (extra || []).forEach(function (v) { if (v && out.indexOf(v) < 0) out.push(v); });
    if (kind === 'c') ['Landscape', 'Portrait', 'Street'].forEach(function (v) { if (out.indexOf(v) < 0) out.push(v); });
    if (kind === 'film') ['Digital'].forEach(function (v) { if (out.indexOf(v) < 0) out.push(v); });
    return out.sort(function (x, y) { return x.localeCompare(y); });
  }
  function attrBlock(kind, value, own, id, extra, missing) {
    var vals = attrValues(kind, (extra || []).concat([value]));
    var tag = ' data-kind="' + kind + '" data-own="' + own + '" data-id="' + esc(id || '') + '"';
    var h = '<div class="attr' + (missing ? ' missing' : '') + '"><span class="attr-l" aria-hidden="true">' + LABEL[kind] + '</span><span class="attr-sel">' +
      '<select class="a-sel"' + tag + ' aria-label="' + LABEL[kind] + '">';
    if (!value) h += '<option value="" selected disabled>Choose…</option>';
    vals.forEach(function (v) { h += '<option value="' + esc(v) + '"' + (v === value ? ' selected' : '') + '>' + esc(v) + '</option>'; });
    h += '<option value="__new__">+ New…</option></select>' +
      '<input type="text" class="a-new"' + tag + ' maxlength="40" placeholder="New ' + LABEL[kind].toLowerCase() + '" aria-label="New ' + LABEL[kind].toLowerCase() + '" hidden>' +
      '<button type="button" class="small-btn a-ok" hidden>Add</button><button type="button" class="small-btn a-x" aria-label="Cancel new ' + LABEL[kind].toLowerCase() + '" hidden>Cancel</button>' +
      '</span></div>';
    return h;
  }
  function dateBlock(value, own, id, missing) {
    return '<div class="attr' + (missing ? ' missing' : '') + '"><span class="attr-l" aria-hidden="true">Date</span>' +
      '<input type="date" class="a-date" data-kind="d" data-own="' + own + '" data-id="' + esc(id || '') + '" value="' + esc(ISO_DAY.test(value || '') ? value : '') + '" max="' + today() + '" aria-label="Date"></div>';
  }
  function attrSet(own, st) {
    return attrBlock('c', st.c, own, '', [st.c], false) + dateBlock(st.d, own, '', false) + attrBlock('film', st.film, own, '', [st.film], false);
  }
  function canAdd() { return pending.length > 0 && !!addState.c && ISO_DAY.test(addState.d) && !!addState.film; }
  function syncAddGo() { addGo.disabled = busy || !canAdd(); }
  function renderAttrPanels() {
    addAttrs.innerHTML = attrSet('add', addState);
    var bad = items.filter(isIncomplete);
    fixPanel.hidden = !bad.length;
    if (bad.length) {
      $('#fixMsg').textContent = bad.length + (bad.length === 1 ? ' photograph is' : ' photographs are') + ' missing a Subject, Date or Film type, and saving is on hold until they have all three. Choose what to fill in below, or edit each photograph in the list.';
      fixAttrs.innerHTML = attrSet('fix', fixState);
      $('#fixGo').textContent = 'Apply to ' + bad.length + (bad.length === 1 ? ' photograph' : ' photographs');
    }
    syncAddGo();
  }
  function refreshRow(id) {
    var k = -1;
    items.forEach(function (it, i) { if (it.id === id) k = i; });
    var li = k < 0 ? null : tray.querySelector('.tray-item[data-k="' + k + '"]');
    if (!li) return;
    var it = items[k], m = missingOf(it), msg = li.querySelector('.miss'), dt = li.querySelector('.a-date');
    li.classList.toggle('incomplete', m.length > 0);
    dt.parentNode.classList.toggle('missing', m.indexOf('Date') >= 0);
    msg.hidden = !m.length;
    msg.textContent = m.length ? 'Needs: ' + m.join(', ') : '';
  }
  function commitAttr(el, v) {
    v = String(v || '').trim();
    var own = el.getAttribute('data-own'), id = el.getAttribute('data-id'), kind = el.getAttribute('data-kind');
    if (kind === 'd' && v > today()) v = today();
    if (own === 'add') addState[kind] = v;
    else if (own === 'fix') fixState[kind] = v;
    else {
      var it = items.filter(function (x) { return x.id === id; })[0];
      if (!it) return;
      it[kind] = v;
      touch();
    }
    if (own === 'item') {
      if (kind === 'd') { refreshRow(id); renderAttrPanels(); } else renderTray();
    } else if (kind === 'd') syncAddGo();
    else renderAttrPanels();
  }
  function cancelNew(inp) {
    inp.hidden = true;
    inp.value = '';
    if (inp.getAttribute('data-own') === 'item') renderTray(); else renderAttrPanels();
  }
  adminSec.addEventListener('change', function (e) {
    var t = e.target;
    if (t.classList.contains('a-sel')) {
      if (t.value === '__new__') {
        var wrap = t.parentNode, inp = wrap.querySelector('.a-new');
        t.hidden = true; inp.hidden = false;
        wrap.querySelector('.a-ok').hidden = false; wrap.querySelector('.a-x').hidden = false;
        wrap.classList.add('adding');
        inp.setAttribute('data-shown', String(Date.now()));
        /* Phones close the dropdown after this event and would take focus with it, so focus a moment later. */
        setTimeout(function () { inp.focus(); }, 120);
        return;
      }
      commitAttr(t, t.value);
    } else if (t.classList.contains('a-date')) {
      commitAttr(t, t.value);
    }
  });
  adminSec.addEventListener('keydown', function (e) {
    if (!e.target.classList.contains('a-new')) return;
    if (e.key === 'Enter') { e.preventDefault(); var v = e.target.value.trim(); if (v) { e.target.hidden = true; commitAttr(e.target, v); } }
    else if (e.key === 'Escape') { e.preventDefault(); cancelNew(e.target); }
  });
  adminSec.addEventListener('focusout', function (e) {
    var t = e.target;
    if (!t.classList || !t.classList.contains('a-new') || t.hidden) return;
    /* A blur right after opening is the phone closing its dropdown, not the person leaving. */
    if (Date.now() - Number(t.getAttribute('data-shown') || 0) < 700) { setTimeout(function () { if (!t.hidden) t.focus(); }, 0); return; }
    var to = e.relatedTarget;
    if (to && to.classList && (to.classList.contains('a-x') || to.classList.contains('a-ok'))) return;
    /* Leaving the box empty keeps it open; Cancel closes it. */
    var v = t.value.trim();
    if (!v) return;
    t.hidden = true;
    commitAttr(t, v);
  });
  adminSec.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.a-ok, .a-x');
    if (!b) return;
    var inp = b.parentNode.querySelector('.a-new');
    if (b.classList.contains('a-x')) { cancelNew(inp); return; }
    var v = inp.value.trim();
    if (!v) { inp.focus(); return; }
    inp.hidden = true;
    commitAttr(inp, v);
  });
  $('#fixGo').addEventListener('click', function () {
    var n = 0;
    items.forEach(function (it) {
      if (!isIncomplete(it)) return;
      if (!it.c && fixState.c) it.c = fixState.c;
      if (!ISO_DAY.test(it.d || '') && fixState.d) it.d = fixState.d;
      if (!it.film && fixState.film) it.film = fixState.film;
      n++;
    });
    if (!n) return;
    touch();
    renderTray();
    var left = items.filter(isIncomplete).length;
    say(left ? left + (left === 1 ? ' photograph still needs' : ' photographs still need') + ' details. Choose the missing ones above.' : 'Details filled in. Save changes to publish.');
  });

  function renderTray() {
    renderAttrPanels();
    if (!items.length) {
      tray.innerHTML = '<li class="tray-empty">No photographs yet. Choose Add photos to upload your first ones.</li>';
      return;
    }
    var chev = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    tray.innerHTML = items.map(function (p, i) {
      return '<li class="tray-item' + (isIncomplete(p) ? ' incomplete' : '') + '" data-k="' + i + '">' +
        '<span class="grip" title="Drag to move" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></span>' +
        '<img src="' + esc(srcFor(p.file)) + '" alt="" width="72" height="72" loading="lazy" decoding="async">' +
        '<div class="tray-fields">' +
          '<div class="attr"><span class="attr-l" aria-hidden="true">File name</span><input type="text" class="f-t" id="ft-' + esc(p.id) + '" value="' + esc(p.t) + '" maxlength="80" placeholder="File name" aria-label="File name, photograph ' + (i + 1) + '"></div>' +
          '<div class="tray-attrs">' + attrBlock('c', p.c, 'item', p.id, [], !p.c) + dateBlock(p.d, 'item', p.id, !ISO_DAY.test(p.d || '')) + attrBlock('film', p.film, 'item', p.id, [], !p.film) + '</div>' +
          '<p class="miss"' + (isIncomplete(p) ? '' : ' hidden') + '>' + (isIncomplete(p) ? 'Needs: ' + missingOf(p).join(', ') : '') + '</p>' +
          '<textarea class="f-n" id="fn-' + esc(p.id) + '" rows="2" maxlength="240" aria-label="Note, photograph ' + (i + 1) + '">' + esc(p.note) + '</textarea>' +
        '</div>' +
        '<div class="tray-actions">' +
          '<label class="pos" for="fp-' + esc(p.id) + '">Position <input type="number" class="f-p" id="fp-' + esc(p.id) + '" min="1" max="' + items.length + '" value="' + (i + 1) + '" inputmode="numeric"> of ' + items.length + '</label>' +
          '<span class="row">' +
            '<button type="button" class="small-btn mv" data-d="-1" aria-label="Move earlier"' + (i === 0 ? ' disabled' : '') + '>' + chev('M15 5l-7 7 7 7') + '</button>' +
            '<button type="button" class="small-btn mv" data-d="1" aria-label="Move later"' + (i === items.length - 1 ? ' disabled' : '') + '>' + chev('M9 5l7 7-7 7') + '</button>' +
            '<button type="button" class="small-btn rm">Remove</button>' +
          '</span>' +
        '</div></li>';
    }).join('');
  }
  function moveItem(from, to) {
    if (from === to || to < 0 || to >= items.length) return null;
    var it = items.splice(from, 1)[0];
    items.splice(to, 0, it);
    touch(); renderTray();
    return it;
  }
  tray.addEventListener('input', function (e) {
    var li = e.target.closest('.tray-item');
    if (!li) return;
    var it = items[Number(li.getAttribute('data-k'))];
    if (!it) return;
    if (e.target.classList.contains('f-t')) it.t = e.target.value;
    else if (e.target.classList.contains('f-n')) it.note = e.target.value;
    else return;
    touch();
  });
  tray.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var li = b.closest('.tray-item'), k = Number(li.getAttribute('data-k'));
    if (b.classList.contains('mv')) {
      var d = Number(b.getAttribute('data-d'));
      moveItem(k, k + d);
      var nl = tray.querySelector('.tray-item[data-k="' + (k + d) + '"]');
      var nb = nl && (nl.querySelector('.mv[data-d="' + d + '"]:not(:disabled)') || nl.querySelector('.mv:not(:disabled)'));
      if (nb) nb.focus();
    } else if (b.classList.contains('rm')) {
      if (b.getAttribute('data-armed') === '1') {
        var gone = items.splice(k, 1)[0];
        if (gone && staged[gone.file]) { URL.revokeObjectURL(staged[gone.file].url); delete staged[gone.file]; }
        touch(); renderTray();
        say('Photograph removed. Save changes to publish.');
      } else {
        b.setAttribute('data-armed', '1');
        b.textContent = 'Confirm remove';
        setTimeout(function () { b.removeAttribute('data-armed'); b.textContent = 'Remove'; }, 4000);
      }
    }
  });
  function jumpTo(input, refocus) {
    if (jumping) return;
    var li = input.closest('.tray-item');
    if (!li) return;
    var k = Number(li.getAttribute('data-k')), n = items.length;
    var want = parseInt(input.value, 10);
    if (isNaN(want)) { input.value = k + 1; return; }
    want = Math.max(1, Math.min(n, want));
    if (want - 1 === k) { input.value = k + 1; return; }
    jumping = true;
    try { moveItem(k, want - 1); } finally { jumping = false; }
    say('Moved to position ' + want + ' of ' + n + '. Save changes to publish.');
    if (refocus) {
      var f = tray.querySelector('.tray-item[data-k="' + (want - 1) + '"] .f-p');
      if (f) { f.focus(); f.select(); }
    }
  }
  tray.addEventListener('change', function (e) { if (e.target.classList.contains('f-p')) jumpTo(e.target, false); });
  tray.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.classList.contains('f-p')) { e.preventDefault(); jumpTo(e.target, true); }
  });
  function endDrag() {
    dragK = -1;
    Array.prototype.forEach.call(tray.querySelectorAll('.tray-item'), function (c) { c.classList.remove('drop', 'dragging'); c.draggable = false; });
  }
  tray.addEventListener('pointerdown', function (e) { var g = e.target.closest('.grip'); if (g) g.closest('.tray-item').draggable = true; });
  document.addEventListener('pointerup', function () { if (dragK < 0) endDrag(); });
  tray.addEventListener('dragstart', function (e) {
    var li = e.target.closest && e.target.closest('.tray-item');
    if (!li || !li.draggable) return;
    dragK = Number(li.getAttribute('data-k'));
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragK)); } catch (err) { /* some browsers refuse */ }
    li.classList.add('dragging');
  });
  tray.addEventListener('dragover', function (e) {
    if (dragK < 0) return;
    e.preventDefault();
    var li = e.target.closest('.tray-item');
    Array.prototype.forEach.call(tray.children, function (c) { c.classList.remove('drop'); });
    if (li) li.classList.add('drop');
  });
  tray.addEventListener('drop', function (e) {
    if (dragK < 0) return;
    e.preventDefault();
    var li = e.target.closest('.tray-item');
    var from = dragK, to = li ? Number(li.getAttribute('data-k')) : -1;
    endDrag();
    if (to >= 0) moveItem(from, to);
  });
  tray.addEventListener('dragend', endDrag);

  /* ---------- Adding photos: shrunk in the browser, saved to the repository on Save ---------- */
  function prepare(file, maxEdge) {
    maxEdge = maxEdge || 2400;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        var k = Math.min(1, maxEdge / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
        var cv = document.createElement('canvas');
        cv.width = cw; cv.height = ch;
        var cx = cv.getContext('2d');
        cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, cw, ch);
        cx.drawImage(img, 0, 0, cw, ch);
        var q = 0.88;
        (function enc() {
          cv.toBlob(function (blob) {
            if (!blob) { URL.revokeObjectURL(url); reject(new Error('encode')); return; }
            if (blob.size > 1600000 && q > 0.6) { q -= 0.08; enc(); return; }
            URL.revokeObjectURL(url);
            resolve({ blob: blob, w: cw, h: ch });
          }, 'image/jpeg', q);
        })();
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('read')); };
      img.src = url;
    });
  }
  function niceName(name) {
    var n = String(name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'Untitled';
  }
  async function addFiles(files, attrs) {
    if (!files.length) return 0;
    busy = true; syncBar(); syncAddGo();
    var failed = [], added = 0;
    for (var n = 0; n < files.length; n++) {
      say('Preparing ' + (n + 1) + ' of ' + files.length + ': ' + files[n].name);
      try {
        var prep = await prepare(files[n]);
        var file = 'images/' + rand8() + '.jpg';
        staged[file] = { blob: prep.blob, url: URL.createObjectURL(prep.blob) };
        items.push({ id: 'p' + rand8(), file: file, w: prep.w, h: prep.h, t: niceName(files[n].name), c: attrs.c, d: attrs.d, film: attrs.film, note: '' });
        added++;
      } catch (err) { failed.push(files[n].name); }
    }
    busy = false;
    if (added) { touch(); renderTray(); }
    syncBar(); syncAddGo();
    say((added ? added + (added === 1 ? ' photograph' : ' photographs') + ' added at the end. Save changes to publish.' : 'Nothing was added.') +
      (failed.length ? ' Could not add: ' + failed.join(', ') + '.' : ''));
    return added;
  }
  addBtn.addEventListener('click', function () {
    pending = []; fileInput.value = ''; pickInfo.textContent = 'No photos chosen'; addMsg.textContent = '';
    addPanel.hidden = false;
    renderAttrPanels();
    addPanel.scrollIntoView({ behavior: noMotion() ? 'auto' : 'smooth', block: 'center' });
  });
  $('#pickBtn').addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    pending = Array.prototype.slice.call(fileInput.files).filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name); });
    pickInfo.textContent = pending.length ? pending.length + (pending.length === 1 ? ' photo chosen' : ' photos chosen') : 'No photos chosen';
    syncAddGo();
  });
  $('#addCancel').addEventListener('click', function () { addPanel.hidden = true; pending = []; fileInput.value = ''; });
  addPanel.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy || !canAdd()) return;
    addFiles(pending.slice(), { c: addState.c, d: addState.d, film: addState.film }).then(function (n) {
      if (n) { addPanel.hidden = true; pending = []; fileInput.value = ''; }
      syncAddGo();
    });
  });

  clearBtn.addEventListener('click', function () {
    if (clearBtn.getAttribute('data-armed') !== '1') {
      clearBtn.setAttribute('data-armed', '1');
      clearBtn.textContent = 'Confirm: remove all samples';
      setTimeout(function () { clearBtn.removeAttribute('data-armed'); clearBtn.textContent = 'Remove sample photos'; }, 4000);
      return;
    }
    clearBtn.removeAttribute('data-armed');
    clearBtn.textContent = 'Remove sample photos';
    items = items.filter(function (it) { return !/^images\/sample\//.test(it.file); });
    if (about && /^images\/sample\//.test(about)) about = null;
    touch(); renderAbout(); renderTray();
    say('Sample photographs removed. Save changes to publish.');
  });
  discardBtn.addEventListener('click', function () { resetDraft(); say('Changes discarded.'); });

  /* ---------- Save: one commit with every change ---------- */
  function ownedFile(f) { return typeof f === 'string' && /^images\/[A-Za-z0-9_\-\/.]+$/.test(f) && f.indexOf('..') < 0; }
  async function save() {
    if (busy || !dirty) return;
    var bad = items.filter(isIncomplete).length;
    if (bad) { say('Saving is on hold: ' + bad + (bad === 1 ? ' photograph is' : ' photographs are') + ' missing a Subject, Date or Film type. See Details needed above.'); renderAttrPanels(); fixPanel.scrollIntoView({ behavior: 'auto', block: 'center' }); return; }
    busy = true; syncBar();
    try {
      say('Connecting to GitHub…');
      var ref = await gh(repoBase() + '/git/ref/heads/' + branchRef());
      var headSha = ref.object.sha;
      var commit = await gh(repoBase() + '/git/commits/' + headSha);
      var tree = await gh(repoBase() + '/git/trees/' + commit.tree.sha + '?recursive=1');
      var existing = {};
      (tree.tree || []).forEach(function (t) { if (t.type === 'blob') existing[t.path] = true; });

      var entries = [];
      var wanted = items.map(function (it) { return it.file; });
      if (about) wanted.push(about);
      var newFiles = wanted.filter(function (f) { return staged[f]; });
      for (var n = 0; n < newFiles.length; n++) {
        say('Uploading photo ' + (n + 1) + ' of ' + newFiles.length + '…');
        var b = await gh(repoBase() + '/git/blobs', { method: 'POST', body: { content: await blobToB64(staged[newFiles[n]].blob), encoding: 'base64' } });
        entries.push({ path: newFiles[n], mode: '100644', type: 'blob', sha: b.sha });
      }
      var out = {
        v: 1, about: about,
        items: items.map(function (it) {
          var o = { id: it.id, file: it.file, w: it.w, h: it.h, t: it.t || '', c: it.c || '', d: it.d || '', film: it.film || '', note: it.note || '' };
          ['cam', 'lens', 'ap', 'sh', 'iso'].forEach(function (k) { if (it[k]) o[k] = it[k]; });
          return o;
        })
      };
      say('Saving the new order…');
      var jb = await gh(repoBase() + '/git/blobs', { method: 'POST', body: { content: JSON.stringify(out, null, 1) + '\n', encoding: 'utf-8' } });
      entries.push({ path: 'photos.json', mode: '100644', type: 'blob', sha: jb.sha });

      var before = orig.items.map(function (it) { return it.file; });
      if (orig.about) before.push(orig.about);
      before.forEach(function (f) {
        if (wanted.indexOf(f) < 0 && ownedFile(f) && existing[f] && entries.every(function (e) { return e.path !== f; })) {
          entries.push({ path: f, mode: '100644', type: 'blob', sha: null });
        }
      });

      var nt = await gh(repoBase() + '/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: entries } });
      var nc = await gh(repoBase() + '/git/commits', { method: 'POST', body: { message: 'Update gallery (' + items.length + ' photographs)', tree: nt.sha, parents: [headSha] } });
      await gh(repoBase() + '/git/refs/heads/' + branchRef(), { method: 'PATCH', body: { sha: nc.sha, force: false } });

      Object.keys(staged).forEach(function (k) { URL.revokeObjectURL(staged[k].url); });
      staged = {};
      orig = { items: JSON.parse(JSON.stringify(items)), about: about };
      dirty = false;
      renderAbout(); renderTray();
      say('Saved. GitHub will update the live site in about a minute.');
    } catch (err) {
      var s = err.status;
      say(s === 401 ? 'GitHub no longer accepts the token. Sign out and sign in again.' :
        s === 403 || s === 404 ? 'The token cannot write to this repository. It needs Contents: Read and write.' :
        s === 422 ? 'The repository changed while you were editing. Reload this page and make your changes again.' :
        'Saving failed: ' + err.message + ' Your changes are still here. Try again.');
    }
    busy = false; syncBar();
  }
  saveBtn.addEventListener('click', save);

  /* ---------- Start ---------- */
  $('#fOwner').value = origin.owner; $('#fRepo').value = origin.repo;
  var saved = readStore();
  if (saved && saved.token) {
    $('#fOwner').value = saved.owner; $('#fRepo').value = saved.repo; $('#fBranch').value = saved.branch;
    var keep = false; try { keep = !!localStorage.getItem(KEY); } catch (e) { /* ignore */ }
    begin(saved, keep);
  } else {
    showSignin('');
  }
})();
