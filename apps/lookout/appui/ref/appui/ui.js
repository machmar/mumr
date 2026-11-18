/* Lookout app UI. Renders the app's snapshot (from core/app.js). Two ways in:
   - embedded in the desktop simulator: snapshots arrive by postMessage, taps go back by postMessage;
   - on a phone over the Wi-Fi (serve.py): snapshots by Server-Sent Events (/api/stream), taps by POST /api/cmd.
   Nothing is redrawn unless it changed: notifications are kept by id, other blocks compare their HTML first. */
(function () {
  const L = window.Lookout;
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const embed = new URLSearchParams(location.search).has('embed') && window.parent !== window;
  if (embed) document.body.classList.add('embed');
  const viewer = new URLSearchParams(location.search).has('view');   // phone.html: copies the presenting phone, sends nothing
  if (viewer) document.body.classList.add('mirror');   // not 'viewer': that class is the photo viewer
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  let lang = store.get('lookout.lang', 'en');
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const SP = (id) => L.SPECIES_BY_ID[id] || { en: id === 'squirrel' ? 'Squirrel' : id, cz: id === 'squirrel' ? 'veverka' : id, la: '' };
  const name = (id) => (lang === 'cz' ? cap(SP(id).cz) : SP(id).en);
  const other = (id) => (lang === 'cz' ? SP(id).en : cap(SP(id).cz));
  // bird names inside sentences written by the app (longest names first, so "House sparrow" wins over "sparrow")
  const ALL = [...L.SPECIES, ...L.HEARD_ONLY].sort((a, b) => b.en.length - a.en.length);
  const tr = (text) => {
    if (lang !== 'cz' || !text) return text;
    let s = text;
    for (const sp of ALL) s = s.split(sp.en).join(cap(sp.cz)).split(sp.en.toLowerCase()).join(sp.cz);
    return s;
  };
  const fmtT = (t) => { const s = ((t % 86400) + 86400) % 86400; return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`; };
  const hex = (n) => '#' + (n ?? 0x999999).toString(16).padStart(6, '0');
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const setHTML = (el, html) => { if (el._h !== html) { el.innerHTML = html; el._h = html; } };
  let snap = null, img = null, gotAt = 0, tab = 'live', seenNote = 0, fatSp = null, lastCharts = 0;

  /* a small bird portrait from the species' colours */
  const avCache = {};
  function avatar(id, size = 44) {
    const key = id + size + (document.documentElement.dataset.theme || '');
    if (avCache[key]) return avCache[key];
    const s = L.SPECIES_BY_ID[id];
    const bg = 'var(--bg)';
    if (!s || !s.look) return `<svg width="${size}" height="${size}" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="${bg}"/></svg>`;
    const k = s.look;
    const face = k.face ? `<ellipse cx="33" cy="${s.id === 'robin' ? 26 : 20}" rx="${s.id === 'robin' ? 8 : 5}" ry="${s.id === 'robin' ? 9 : 4}" fill="${hex(k.face)}"/>` : '';
    const cheek = k.cheek !== k.head ? `<ellipse cx="31" cy="19" rx="5" ry="3.6" fill="${hex(k.cheek)}"/>` : '';
    const stripe = k.stripe ? `<path d="M26 16 L38 18" stroke="${hex(k.stripe)}" stroke-width="2"/>` : '';
    const bib = k.bib ? `<ellipse cx="33" cy="25" rx="3.5" ry="4" fill="${hex(k.bib)}"/>` : '';
    return (avCache[key] = `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="${bg}"/>
      <path d="M8 30 L2 36 L12 33 Z" fill="${hex(k.wing)}"/><ellipse cx="21" cy="29" rx="13" ry="10" fill="${hex(k.back)}"/><ellipse cx="25" cy="32" rx="10" ry="7" fill="${hex(k.belly)}"/>
      <path d="M12 26 Q20 22 27 30 Q19 33 12 26Z" fill="${hex(k.wing)}"/><circle cx="31" cy="18" r="8" fill="${hex(k.head)}"/>${cheek}${face}${stripe}${bib}
      <circle cx="33.5" cy="16.5" r="1.4" fill="#111"/><path d="M38.5 18 L44 19.3 L38.5 20.6Z" fill="${hex(k.beak)}"/>
      <path d="M20 38 L19 43 M24 38 L25 43" stroke="#6a5a4a" stroke-width="1.2"/></svg>`);
  }
  const ICON = {
    food: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16l-2 8H6z"/><path d="M8 12c0-3 2-5 4-5s4 2 4 5"/></svg>',
    alarm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>',
    device: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.5"/></svg>',
  };
  function noteNode(n) {
    const d = document.createElement('div');
    d.className = `note ${n.level}`; d.dataset.id = n.id;
    d.innerHTML = `<div class="ic">${ICON[n.level] || ICON.info}</div><div><h4>${tr(n.title)}<time>${fmtT(n.t)}</time></h4><p>${tr(n.text)}</p></div>`;
    return d;
  }
  /* keep a list of notifications in step with the snapshot: add new ones at the top, drop old ones, touch nothing else */
  function syncNotes(el, notes, limit) {
    const want = notes.slice(0, limit);
    if (el._lang !== lang) { el.innerHTML = ''; el._lang = lang; }
    const have = new Map([...el.children].map((c) => [+c.dataset.id, c]));
    want.forEach((n, i) => {
      const at = el.children[i];
      if (at && +at.dataset.id === n.id) return;                 // already in place: untouched
      const node = have.get(n.id) || noteNode(n);                  // moved, or new (only new ones animate)
      el.insertBefore(node, at || null);
    });
    while (el.children.length > want.length) el.lastChild.remove();
  }

  /* "Singing now": one row per species, the latest heard on top. A row stays SING_HOLD sim-seconds after the bird's last
     detection (and at least SING_MIN_MS on screen, so it can be read at high speeds), then folds away. A bird heard
     again moves up. Rows keep their nodes; moves slide (FLIP), new rows open, old ones close. */
  const SING_HOLD = 15, SING_MIN_MS = 2500, SING_MAX = 6;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function syncSinging(el, s) {
    const latest = new Map();                                       // sp -> its newest detection
    for (const x of s.sounds) if (!latest.has(x.sp) || x.t > latest.get(x.sp).t) latest.set(x.sp, x);
    const nowWall = Date.now();
    const rows = el._rows || (el._rows = new Map());
    // update or create the rows of birds heard recently
    for (const [sp, x] of latest) {
      const age = s.t - x.t;
      let r = rows.get(sp);
      if (age > SING_HOLD && !(r && r.t === x.t && nowWall - r.wall < SING_MIN_MS)) continue;
      if (!r) {
        const node = document.createElement('div'); node.className = 'sing in'; node.dataset.sp = sp;
        node.innerHTML = `${avatar(sp, 26)}<b></b><span class="chip"></span><time></time>`;
        setTimeout(() => node.classList.remove('in'), 360);         // not on animationend: a hidden page never finishes it, and a moved node would replay it
        r = { node, t: -1, wall: 0 }; rows.set(sp, r);
      }
      if (r.t !== x.t) { r.t = x.t; r.wall = nowWall; }
      r.type = x.type; r.age = age;
    }
    // rows whose bird has gone quiet: fold away
    for (const [sp, r] of rows) {
      const x = latest.get(sp);
      const fresh = x && (s.t - x.t <= SING_HOLD || nowWall - r.wall < SING_MIN_MS);
      if (!fresh && !r.out) fold(sp, r);
      else if (fresh && r.out && r.t > r.foldT) { r.out = false; r.node.classList.remove('out'); r.node.style.height = ''; }
    }
    const live = [...rows.values()].filter((r) => !r.out).sort((a, b) => b.t - a.t);
    for (const r of live.slice(SING_MAX)) fold(r.node.dataset.sp, r);   // too many: the oldest fold away
    const order = live.slice(0, SING_MAX);
    function fold(sp, r) {
      r.out = true; r.foldT = r.t; const n = r.node;            // it comes back only if heard again after this
      if (reduced || !n.isConnected) { n.remove(); rows.delete(sp); return; }
      n.style.height = n.offsetHeight + 'px'; void n.offsetHeight;
      n.classList.add('out'); n.style.height = '0px';
      setTimeout(() => { if (!r.out) return; n.remove(); if (rows.get(sp) === r) rows.delete(sp); }, 320);
    }
    // text (also follows the language switch)
    for (const r of order) {
      const n = r.node, nm = name(n.dataset.sp), ago = r.age < 3 ? 'now' : `${Math.round(r.age)} s ago`;
      if (n.children[1].textContent !== nm) n.children[1].textContent = nm;
      const chip = n.children[2];
      if (chip.textContent !== r.type) { chip.textContent = r.type; chip.className = `chip ${r.type}`; }
      if (n.children[3].textContent !== ago) n.children[3].textContent = ago;
    }
    // FLIP: remember where each row was, put them in order, then slide each from its old place to the new one
    const animate = !reduced && el.offsetParent !== null;
    const before = new Map(); if (animate) for (const c of el.children) if (c.classList.contains('sing')) before.set(c, c.getBoundingClientRect().top);
    const empty = el.querySelector('.muted');
    if (order.length && empty) empty.remove();
    // folding rows stay where they are; the live ones are put in order around them
    order.forEach((r, i) => {
      const cur = [...el.children].filter((c) => c.classList.contains('sing') && !c.classList.contains('out'));
      if (cur[i] !== r.node) el.insertBefore(r.node, cur[i] || null);
    });
    if (!order.length && !el.querySelector('.muted') && ![...rows.values()].length) el.insertAdjacentHTML('beforeend', '<span class="muted">Nobody singing right now.</span>');
    if (animate) for (const [n, top] of before) {
      const dy = top - n.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) continue;
      n.style.transition = 'none'; n.style.transform = `translateY(${dy}px)`; void n.offsetHeight;
      n.style.transition = ''; n.style.transform = '';
    }
  }

  /* ---------- commands: feedback on the button and a status bar ---------- */
  const pending = [];
  let snackTimer = 0;
  function snack(text, ok = false) {
    const s = $('#snack'); s.querySelector('span').textContent = text; s.classList.toggle('ok', ok); s.classList.add('on');
    clearTimeout(snackTimer); snackTimer = setTimeout(() => s.classList.remove('on'), ok ? 2200 : 6000);
  }
  function send(cmd, el, label) {
    if (el) { el.classList.remove('sent'); void el.offsetWidth; el.classList.add('sent', 'busy'); }
    snack(`Sending to the feeder: ${label}…`);
    pending.push({ cmd, el, label, at: Date.now(), t: snap ? snap.t : 0 });
    if (embed) parent.postMessage({ type: 'cmd', cmd }, '*');
    else fetch('api/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) }).catch(() => snack('Could not reach the laptop. Is the simulator running?'));
  }
  function confirmPending() {
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      const d = snap.device || {};
      let done = snap.t > p.t + 0.5;                                         // the feeder has moved on since the tap
      if (p.cmd.type === 'limit80') done = done && !!d.limit80 === !!p.cmd.on;
      if (done || Date.now() - p.at > 8000) {
        pending.splice(i, 1);
        if (p.el) p.el.classList.remove('busy');
        snack(done ? `Feeder confirmed: ${p.label}` : `No answer from the feeder: ${p.label}`, done);
      }
    }
  }
  $('#bcOn').onclick = (e) => send({ type: 'limit80', on: true }, e.currentTarget, 'battery care on');
  $('#bcOff').onclick = (e) => send({ type: 'limit80', on: false }, e.currentTarget, 'battery care off');
  $$('[data-fan]').forEach((b) => (b.onclick = () => { send({ type: 'fan', v: +b.dataset.fan }, b, 'fan ' + b.textContent.toLowerCase()); $$('[data-fan]').forEach((x) => x.classList.toggle('on', x === b)); }));
  $('#cleaned').onclick = (e) => send({ type: 'cleaned' }, e.currentTarget, 'tray cleaned');
  $('#tares').innerHTML = [1, 2, 3, 4].map((i) => `<button class="pill" data-tare="${i}">Zero perch ${i}</button>`).join('');
  $$('[data-tare]').forEach((b) => (b.onclick = () => send({ type: 'tare', ch: +b.dataset.tare }, b, `perch ${b.dataset.tare} zeroed`)));
  function setLang(l) {
    lang = l; store.set('lookout.lang', l);
    $$('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === l));
    $$('#spList, #heardOnly, #chorus, #singing, #perches, #talk, #bsGal').forEach((el) => (el._h = null));
    render();
    if (bird) { sheetHead(); renderGallery(); }   // the open bird follows the language, its Wikipedia link too
  }
  $$('[data-lang]').forEach((b) => (b.onclick = () => { b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent'); setLang(b.dataset.lang); }));
  $$('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  $$('nav button').forEach((b) => (b.onclick = () => {
    tab = b.dataset.t; $$('nav button').forEach((x) => x.classList.toggle('on', x === b)); $$('.tab').forEach((x) => x.classList.toggle('on', x.id === 't-' + tab));
    $('main').scrollTop = 0;
    if (tab === 'feed' && snap) { seenNote = snap.notes[0]?.id || 0; $('#badge').style.display = 'none'; }
    lastCharts = 0; render();
  }));

  /* ---------- rendering ---------- */
  function header() {
    const s = snap, w = s.weather;
    // fixed-width parts only: this line must never wrap
    $('#hClock').textContent = `${s.date.slice(8)}.${s.date.slice(5, 7)}. ${s.clock}`;
    $('#hWx').textContent = `${w.temp < 0 ? '−' : ''}${Math.abs(w.temp).toFixed(0)} °C · ${w.wind.toFixed(0)} m/s${w.precip ? (w.precip === 'snow' ? ' ❄' : ' ☂') : ''}`;
    $('#hSun').textContent = `☀ ${w.rise}–${w.set}`;
    const stale = !embed && Date.now() - gotAt > 8000;
    $('#dot').classList.toggle('off', !s.online || stale);
    const ban = $('#banner');
    let msg = '';
    if (stale) msg = 'No news from the feeder for a while. Is the laptop simulator still running?';
    else if (!s.online) msg = 'The phone in the feeder is off: its battery is empty. Check the 12 V cable.';
    else if (s.device && s.device.unplugged) msg = `Running on battery (${s.device.soc.toFixed(0)} %): the 12 V cable is unplugged.`;
    if (ban.textContent !== msg) ban.textContent = msg;
    ban.style.display = msg ? 'block' : 'none';
  }

  function live() {
    const s = snap;
    const ci = $('#camImg'), cam = $('#cam');
    const dark = s.weather.sunElev < -3;
    if (img && s.online && !dark) {
      ci.hidden = false; $('#camEmpty').style.display = 'none';
      if (ci.dataset.t !== String(img.t)) {
        ci.src = img.url; ci.dataset.t = String(img.t);
        cam.querySelectorAll('.box').forEach((b) => b.remove());
        for (const b of img.boxes) {
          const d = document.createElement('div'); d.className = 'box';
          if (L.SPECIES_BY_ID[b.sp]) { d.dataset.sp = b.sp; d.style.pointerEvents = 'auto'; }   // tap a bird in the picture to open it
          const w = Math.max(28, b.s * cam.clientHeight);
          d.style.width = d.style.height = w + 'px'; d.style.left = (b.x * cam.clientWidth - w / 2) + 'px'; d.style.top = (b.y * cam.clientHeight - w / 2) + 'px';
          d.innerHTML = `<span>${name(b.sp)} ${Math.round(b.conf * 100)}%</span>`; cam.appendChild(d);
        }
      }
      $('#camAge').textContent = `LIVE · ${img.q > 0.7 ? 'sharp' : img.q > 0.4 ? 'soft' : 'poor light'}`;
    } else {
      ci.hidden = true; cam.querySelectorAll('.box').forEach((b) => b.remove()); $('#camEmpty').style.display = 'grid';
      $('#camEmpty').textContent = !s.online ? 'Camera off' : dark ? `Dark outside. The camera starts again at sunrise (${s.weather.rise}).` : 'Waiting for the first picture…';
    }
    // right to left: the camera looks out from inside the house, so in its picture perch 1 is on the right
    setHTML($('#perches'), s.live.perch.map((p, i) => (p ? `<div class="perch"${p.sp ? ` data-sp="${p.sp}" role="button" tabindex="0"` : ''}>${p.sp ? avatar(p.sp, 34) : ''}<div class="m">${p.mass ? p.mass.toFixed(1) + ' g' : '…'}</div><div class="n">${p.sp ? name(p.sp) : 'weighing'}</div></div>` : `<div class="perch free">perch ${i + 1}<br>free</div>`)).reverse().join(''));
    const tray = s.live.heavy ? `Heavy visitor on the tray: ${s.live.heavy} g` : s.live.tray ? `On the tray: about ${Math.round(s.live.tray.mass)} g of birds${s.live.tray.sp ? ' (' + name(s.live.tray.sp) + ')' : ''}` : 'Tray: nobody';
    if ($('#trayNow').textContent !== tray) $('#trayNow').textContent = tray;
    $('#seedG').textContent = `${Math.round(s.seed.g)} g`;
    $('#seedBar').style.width = Math.round(Math.min(1, s.seed.pct) * 100) + '%';
    const fc = s.seed.pct < 0.02 ? 'Empty. Refill through the flap at the back.' : s.seed.forecast;
    if ($('#seedFc').textContent !== fc) $('#seedFc').textContent = fc;
    $('#sVisits').textContent = s.counts.visits; $('#sSeen').textContent = s.counts.seen; $('#sHeard').textContent = s.counts.heard;
    syncSinging($('#singing'), s);
    syncNotes($('#liveNotes'), visibleNotes(s), 3);
  }

  /* ---------- feed: filters, day groups, Clear (kept on this phone, for this world) ---------- */
  let feedFilter = 'all', undo = null;
  const LEVELS = { all: null, food: ['food'], alarm: ['alarm'], sound: ['sound'], device: ['device', 'info'] };
  let cleared = (() => { try { return JSON.parse(store.get('lookout.cleared', 'null')) || {}; } catch (_) { return {}; } })();
  const visibleNotes = (s) => s.notes.filter((n) => !(cleared.w && cleared.w === s.worldId && n.id <= cleared.id));
  $$('#filters button').forEach((b) => {
    b.dataset.label = b.textContent;
    b.onclick = () => { feedFilter = b.dataset.f; $$('#filters button').forEach((x) => x.classList.toggle('on', x === b)); $('main').scrollTop = 0; render(); };
  });
  $('#clearBtn').onclick = (e) => {
    if (!snap || !visibleNotes(snap).length) return;
    const b = e.currentTarget; b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent');
    undo = { ...cleared }; cleared = { w: snap.worldId, id: snap.notes[0].id };
    store.set('lookout.cleared', JSON.stringify(cleared)); $('#badge').style.display = 'none'; render();
  };
  function dayLabel(t) {
    const d = Math.floor(t / 86400), today = Math.floor(snap.t / 86400);
    if (d === today) return 'Today'; if (d === today - 1) return 'Yesterday';
    const dt = new Date(Date.parse(snap.date + 'T00:00:00Z') - (today - d) * 86400000);
    return dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  function feed() {
    const s = snap, all = visibleNotes(s), want = LEVELS[feedFilter];
    const list = want ? all.filter((n) => want.includes(n.level)) : all;
    for (const b of $$('#filters button')) {
      const lv = LEVELS[b.dataset.f], k = lv ? all.filter((n) => lv.includes(n.level)).length : all.length;
      const html = `${b.dataset.label}${k ? `<i>${k}</i>` : ''}`;
      if (b._h !== html) { b.innerHTML = html; b._h = html; }
    }
    $('#feedCount').textContent = all.length || '';
    $('#clearBtn').disabled = !all.length;
    const box = $('#feed');
    if (!list.length) {
      const head = all.length ? 'Nothing of this kind' : s.notes.length ? 'All caught up' : 'Nothing yet';
      const sub = all.length ? 'Try another filter.' : s.notes.length ? 'New notifications from the feeder appear here.' : 'Notifications from the feeder appear here.';
      const html = `<div class="card empty-feed"><b>${head}</b><span class="muted">${sub}</span>${undo && !all.length ? '<div style="margin-top:12px"><button class="pill" id="undoClear">Undo clear</button></div>' : ''}</div>`;
      if (box._h !== html) {
        box.innerHTML = html; box._h = html;
        const u = $('#undoClear'); if (u) u.onclick = () => { cleared = undo || {}; undo = null; store.set('lookout.cleared', JSON.stringify(cleared)); render(); };
      }
      return;
    }
    if (box._h) { box.innerHTML = ''; box._h = null; }
    const groups = [];
    for (const n of list.slice(0, 60)) { const d = Math.floor(n.t / 86400); let g = groups[groups.length - 1]; if (!g || g.d !== d) groups.push((g = { d, notes: [] })); g.notes.push(n); }
    const have = new Map([...box.children].map((c) => [+c.dataset.d, c]));
    groups.forEach((g, i) => {
      let el = have.get(g.d);
      if (!el) { el = document.createElement('section'); el.className = 'dayg'; el.dataset.d = g.d; el.innerHTML = '<h5></h5><div></div>'; }
      if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
      const lbl = dayLabel(g.notes[0].t); if (el.firstChild.textContent !== lbl) el.firstChild.textContent = lbl;
      syncNotes(el.lastChild, g.notes, 60);
    });
    while (box.children.length > groups.length) box.lastChild.remove();
  }

  /* ---------- bird talk: each linked call drawn as a short timeline ---------- */
  const TI = {
    call: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 10v4M9 7v10M13 4v16M17 8v8M21 11v2"/></svg>',
    arrive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h13M11 6l6 6-6 6M21 4v16"/></svg>',
    leave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14 5 7M12 14l7-7M12 14v7M5 7v4M5 7h4M19 7v4M19 7h-4"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
    wait: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
    cat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 20v-9l-1-6 4 3h8l4-3-1 6v9z"/><circle cx="9.5" cy="13" r=".9" fill="currentColor"/><circle cx="14.5" cy="13" r=".9" fill="currentColor"/></svg>',
  };
  const step = (icon, main, sub, right = '') => `<div class="step"><div class="nd">${TI[icon]}</div><div class="tx"><b>${main}</b>${sub ? `<span>${sub}</span>` : ''}</div>${right}</div>`;
  const stack = (sps, n) => { const u = sps.slice(0, 4); return `<div class="stack">${u.map((sp) => avatar(sp, 26)).join('')}${n > u.length ? `<em>+${n - u.length}</em>` : ''}</div>`; };
  const typeWord = { call: 'call', alarm: 'alarm call', song: 'song' };
  function chain(c) {
    const today = Math.floor(snap.t / 86400), d = Math.floor(c.t / 86400);
    const when = (d === today ? '' : dayLabel(c.t) + ' ') + fmtT(c.t);
    let title, steps = '';
    if (c.kind === 'food') {
      title = 'News spreads';
      steps += step('call', name(c.call.sp), `food call ×${c.call.n}`, avatar(c.call.sp, 26));
      steps += step('arrive', `${c.then.n}× ${name(c.then.sp)} arrived`, `within ${c.then.mins} min`, stack(new Array(c.then.n).fill(c.then.sp), c.then.n));
    } else if (c.kind === 'alarm') {
      title = c.call ? 'Alarm' : 'Silent alarm';
      if (c.call) steps += step('call', c.call.sp ? name(c.call.sp) : 'Alarm call', `${typeWord.alarm} ×${c.call.n}`, c.call.sp ? avatar(c.call.sp, 26) : '');
      steps += step('leave', `${c.then.n} left at once`, `in under ${c.then.secs} s${c.call ? '' : ', with no call heard'}`, stack(c.then.sps || [], c.then.n));
      steps += c.back ? step('back', `Back after ${c.back.mins < 1 ? Math.round(c.back.mins * 60) + ' s' : Math.round(c.back.mins) + ' min'}`, `${name(c.back.sp)} first`, avatar(c.back.sp, 26))
        : step('wait', 'Nobody back yet', 'probably a sparrowhawk');
    } else if (c.kind === 'scold') {
      title = 'Scolding';
      steps += step('call', name(c.call.sp), `scolding ×${c.call.n} in ${Math.max(1, c.call.mins)} min`, avatar(c.call.sp, 26));
      steps += step('cat', 'A cat nearby?', 'almost nobody came to the feeder');
    } else return '';
    return `<div class="chain ${c.kind}"><h4>${title}<time>${when}</time></h4>${steps}</div>`;
  }
  function talk() {
    const s = snap, ct = s.callTypes || { song: 0, call: 0, alarm: 0 }, total = ct.song + ct.call + ct.alarm;
    const bar = $('#typeBar');
    if (!bar.children.length) bar.innerHTML = '<i class="song"></i><i class="call"></i><i class="alarm"></i>';
    ['song', 'call', 'alarm'].forEach((k, i) => { bar.children[i].style.flexGrow = total ? ct[k] : 1; bar.children[i].style.display = total && !ct[k] ? 'none' : ''; });
    setHTML($('#typeLeg'), `<span style="--c:var(--green)">song ${ct.song}</span><span style="--c:var(--blue)">calls ${ct.call}</span><span style="--c:var(--red)">alarms ${ct.alarm}</span>`);
    const sum = total ? `${total} heard today` : '';
    if ($('#talkSum').textContent !== sum) $('#talkSum').textContent = sum;
    const html = s.convo.map(chain).join('') || '<div class="muted">Nothing linked yet. A sparrow\'s food calls, alarm calls and scolding show up here with what followed.</div>';
    setHTML($('#talk'), html);
  }

  /* ---------- a bird: photos from the feeder (kept on the phone in the bay) and Wikipedia ---------- */
  const served = location.protocol.startsWith('http');
  let bird = null, gallery = [], galTimer = 0, vIdx = 0, photoCounts = {}, countsAt = 0;
  const wikiUrl = (id) => {
    const w = L.WIKI && L.WIKI[id], cz = lang === 'cz';
    const title = w ? w[cz ? 1 : 0] : SP(id).la;
    return `https://${cz ? 'cs' : 'en'}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
  };
  const where = (p) => (typeof p.slot === 'number' ? (p.slot < 4 ? `perch ${p.slot + 1}` : 'the tray') : 'the feeder');
  const when = (t) => `${dayLabel(t)} ${fmtT(t)}`;
  function refreshCounts() {
    if (!served || Date.now() - countsAt < 8000) return;
    countsAt = Date.now();
    fetch('api/photos').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && JSON.stringify(j.counts) !== JSON.stringify(photoCounts)) { photoCounts = j.counts || {}; $('#spList')._h = null; if (tab === 'birds') birds(); } }).catch(() => {});
  }
  function openBird(id) {
    if (!snap) return;
    bird = id; gallery = [];
    sheetHead(); renderGallery(true);
    const sh = $('#sheet'); sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false');
    $('#sheet .panel').scrollTop = 0;
    if (!embed) history.pushState({ lookout: 'bird' }, '');
    loadGallery(); clearInterval(galTimer); galTimer = setInterval(loadGallery, 5000);
  }
  function hideBird() {
    bird = null; clearInterval(galTimer);
    const sh = $('#sheet'); sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true');
  }
  const closeBird = () => { if (!embed && history.state && history.state.lookout === 'bird') history.back(); else hideBird(); };
  function sheetHead() {
    const id = bird, sp = SP(id), st = snap.species.find((x) => x.id === id), ho = snap.heardOnly.find((x) => x.id === id);
    setHTML($('#bsAv'), avatar(id, 64));
    $('#bsName').textContent = name(id); $('#bsOther').textContent = other(id); $('#bsLa').textContent = sp.la || '';
    const tile = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
    setHTML($('#bsFacts'), st
      ? tile(st.today, 'visits today') + tile(st.week, 'this week') + tile(st.massMed ? st.massMed.toFixed(1) + ' g' : '–', st.massMed ? `median of ${st.massN}` : 'not weighed yet')
      : tile(ho ? ho.n : 0, 'calls heard today') + tile('–', 'visits') + tile('–', 'weight'));
    $('#bsWiki').href = wikiUrl(id);
    $('#bsWikiT').textContent = lang === 'cz' ? 'Open on Czech Wikipedia' : 'Open on Wikipedia';
  }
  function loadGallery() {
    if (!bird || !served) return;
    const id = bird;
    fetch('api/photos?sp=' + encodeURIComponent(id)).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (!j || bird !== id) return;
      gallery = j.photos || []; gallery.keep = j.keep; renderGallery();
      if (want) follow(want);
    }).catch(() => {});
  }
  function renderGallery(loading = false) {
    const heardOnly = L.HEARD_ONLY.some((h) => h.id === bird);
    let html;
    if (!served) html = '<div class="galempty">The photos are kept by the phone in the feeder. Open the app from the simulator (start-simulator.bat) to see them.</div>';
    else if (heardOnly) html = '<div class="galempty">Heard only: this bird hasn\'t come to the feeder, so the camera has no photos of it yet.</div>';
    else if (!gallery.length) html = `<div class="galempty">${loading ? 'Loading the photos…' : 'No photos yet. The feeder keeps one whenever the camera is sure it\'s this bird, at most one every 2 minutes.'}</div>`;
    else html = gallery.map((p, i) => `<button data-i="${i}" aria-label="Photo, ${when(p.t)}"><img src="${p.url}" alt="${name(p.sp)}, ${when(p.t)}" loading="lazy"><span>${dayLabel(p.t) === 'Today' ? fmtT(p.t) : when(p.t)}</span></button>`).join('');
    setHTML($('#bsGal'), html);
    const cnt = gallery.length ? `${gallery.length} of the newest ${gallery.keep || 30} kept` : '';
    if ($('#bsCount').textContent !== cnt) $('#bsCount').textContent = cnt;
  }
  function showPhoto(i) {
    vIdx = Math.max(0, Math.min(gallery.length - 1, i));
    const p = gallery[vIdx], v = $('#viewer');
    $('#vImg').src = p.url; $('#vImg').alt = `${name(p.sp)}, ${when(p.t)}`;
    $('#vCap').innerHTML = `<b>${name(p.sp)}</b> · ${when(p.t)}<br>on ${where(p)} · the camera was ${Math.round((p.conf || 0) * 100)} % sure · ${vIdx + 1} / ${gallery.length}`;
    $('#vPrev').disabled = vIdx === 0; $('#vNext').disabled = vIdx === gallery.length - 1;
    if (!v.classList.contains('on')) { v.classList.add('on'); v.setAttribute('aria-hidden', 'false'); if (!embed) history.pushState({ lookout: 'photo' }, ''); }
  }
  function hidePhoto() { const v = $('#viewer'); v.classList.remove('on'); v.setAttribute('aria-hidden', 'true'); }
  const closePhoto = () => { if (!embed && history.state && history.state.lookout === 'photo') history.back(); else hidePhoto(); };
  // open a bird from anywhere it is shown; the sheet's own buttons
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-sp]');
    if (el && !el.closest('#sheet')) { el.animate && el.animate([{ transform: 'scale(.96)' }, { transform: 'none' }], { duration: 160 }); openBird(el.dataset.sp); return; }
    if (e.target.closest('[data-close]')) closeBird();
    const ph = e.target.closest('#bsGal button'); if (ph) showPhoto(+ph.dataset.i);
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-sp]')) { e.preventDefault(); openBird(e.target.dataset.sp); }
    if (e.key === 'Escape') { if ($('#viewer').classList.contains('on')) closePhoto(); else if (bird) closeBird(); }
    if ($('#viewer').classList.contains('on') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) showPhoto(vIdx + (e.key === 'ArrowRight' ? 1 : -1));
  });
  $('#vPrev').onclick = () => showPhoto(vIdx - 1); $('#vNext').onclick = () => showPhoto(vIdx + 1); $('#vClose').onclick = closePhoto;
  $('#viewer').addEventListener('click', (e) => { if (e.target.id === 'viewer') closePhoto(); });
  { // swipe between photos, and down to close
    let x0 = null, y0 = null;
    $('#viewer').addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
    $('#viewer').addEventListener('pointerup', (e) => {
      if (x0 === null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) showPhoto(vIdx + (dx < 0 ? 1 : -1));
      else if (dy > 90) closePhoto();
    });
  }
  window.addEventListener('popstate', () => { if ($('#viewer').classList.contains('on')) hidePhoto(); else if (bird) hideBird(); });

  function birds() {
    refreshCounts();
    const s = snap;
    setHTML($('#spList'), s.species.filter((x) => x.week).map((x) => {
      const m = x.massMed ? `${x.massMed.toFixed(1)} g median (${x.massN} weighings, typical ${x.typical} g)` : 'not weighed yet';
      const ph = photoCounts[x.id] ? `<br><span class="ph"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M9 6l1.5-2h3L15 6"/></svg>${photoCounts[x.id]}</span>` : '';
      return `<div class="sp" data-sp="${x.id}" role="button" tabindex="0">${avatar(x.id)}<div class="nm"><b>${name(x.id)}</b><span>${other(x.id)} · <i>${x.la}</i></span><br><span>${m}</span>${hist(x)}</div><div class="ct"><b>${x.today}</b><span>today</span><br><span>${x.week} this week</span>${ph}</div></div>`;
    }).join('') || '<div class="muted">No visitors yet.</div>');
    setHTML($('#heardOnly'), s.heardOnly.length ? s.heardOnly.map((h) => `<span class="chip" data-sp="${h.id}" role="button" tabindex="0">${name(h.id)} <span style="opacity:.7">× ${h.n}</span></span>`).join('') : '<span class="muted">Nothing yet today.</span>');
    setHTML($('#chorus'), s.firstSong.length ? s.firstSong.map((f) => `<div class="chorus-row" data-sp="${f.sp}" role="button" tabindex="0"><span style="font-variant-numeric:tabular-nums;color:var(--faint)">${fmtT(f.t)}</span> ${name(f.sp)}</div>`).join('') : 'No songs yet today.');
    talk();
  }
  function hist(x) {
    if (!x.masses || x.masses.length < 5) return '';
    const lo = x.typical * 0.8, hi = x.typical * 1.25, n = 14, bins = new Array(n).fill(0);
    for (const m of x.masses) { const k = Math.floor((m - lo) / (hi - lo) * n); if (k >= 0 && k < n) bins[k]++; }
    const mx = Math.max(1, ...bins);
    return `<svg viewBox="0 0 ${n * 6} 18" width="100%" height="18" style="margin-top:4px;max-width:160px" aria-hidden="true">${bins.map((b, i) => `<rect x="${i * 6}" y="${18 - (b / mx) * 16}" width="5" height="${(b / mx) * 16}" rx="1" fill="var(--green)"/>`).join('')}</svg>`;
  }

  /* charts: the CSS height is fixed from data-h; only the backing store follows the width */
  function cprep(cv) {
    const hgt = +cv.dataset.h, w = cv.clientWidth || cv.parentNode.clientWidth, d = Math.min(2, devicePixelRatio || 1);
    cv.style.height = hgt + 'px';
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(hgt * d)) { cv.width = Math.round(w * d); cv.height = Math.round(hgt * d); }
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, hgt);
    return { c, w, h: hgt };
  }
  function insights() {
    const s = snap, col = { g: css('--green'), o: css('--orange'), m: css('--faint'), l: css('--line'), b: css('--blue'), ink: css('--ink'), card: css('--card') };
    { // visits by hour
      const { c, w, h } = cprep($('#cHours')); const mx = Math.max(4, ...s.hourly, ...(s.hourlyY || [0])); const bw = (w - 24) / 24;
      c.font = '10px Inter, system-ui';
      for (let i = 0; i < 24; i++) { const v = s.hourly[i], bh = v / mx * (h - 22); c.fillStyle = col.g; c.fillRect(20 + i * bw + 1, h - 16 - bh, bw - 2, bh); if (i % 3 === 0) { c.fillStyle = col.m; c.fillText(String(i).padStart(2, '0'), 20 + i * bw, h - 3); } }
      if (s.hourlyY) { c.strokeStyle = col.o; c.lineWidth = 1.5; c.beginPath(); s.hourlyY.forEach((v, i) => { const x = 20 + i * bw + bw / 2, y = h - 16 - v / mx * (h - 22); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
      c.fillStyle = col.m; c.fillText(String(mx), 0, 10);
    }
    { // seed: the scale grows with the data (snow and soaked seed can read above the hopper's capacity)
      const { c, w, h } = cprep($('#cSeed')); const d = s.seedHist;
      const top = Math.max(s.seed.cap, ...d.map((x) => x[1])) * 1.05;
      const step = top > 1200 ? 500 : 250;
      if (d.length > 1) {
        const t0 = d[0][0], t1 = d[d.length - 1][0]; const X = (t) => 32 + (t - t0) / Math.max(1, t1 - t0) * (w - 38), Y = (v) => h - 16 - v / top * (h - 24);
        c.strokeStyle = col.l; c.fillStyle = col.m; c.font = '10px Inter, system-ui'; for (let v = 0; v <= top; v += step) { c.beginPath(); c.moveTo(32, Y(v)); c.lineTo(w, Y(v)); c.stroke(); c.fillText(v, 0, Y(v) + 3); }
        c.setLineDash([4, 3]); c.strokeStyle = col.m; c.beginPath(); c.moveTo(32, Y(s.seed.cap)); c.lineTo(w, Y(s.seed.cap)); c.stroke(); c.setLineDash([]);
        c.fillStyle = col.o + '33'; c.beginPath(); c.moveTo(X(t0), Y(0)); d.forEach(([t, v]) => c.lineTo(X(t), Y(v))); c.lineTo(X(t1), Y(0)); c.fill();
        c.strokeStyle = col.o; c.lineWidth = 2; c.beginPath(); d.forEach(([t, v], i) => (i ? c.lineTo(X(t), Y(v)) : c.moveTo(X(t), Y(v)))); c.stroke();
        c.fillStyle = col.m; c.fillText(fmtT(t0), 32, h - 3); c.fillText(fmtT(t1), w - 30, h - 3); c.fillText('full', w - 22, Y(s.seed.cap) - 3);
      } else { c.fillStyle = col.m; c.font = '12px Inter'; c.fillText('Collecting hourly readings…', 10, 30); }
    }
    { // fattening
      const days = s.fat.filter((d) => Object.keys(d.sp).length);
      const spIds = [...new Set(days.flatMap((d) => Object.keys(d.sp)))].sort((a, b) => days.reduce((n, d) => n + (d.sp[b] ? d.sp[b].nm + d.sp[b].ne : 0), 0) - days.reduce((n, d) => n + (d.sp[a] ? d.sp[a].nm + d.sp[a].ne : 0), 0)).slice(0, 3);
      if (!fatSp || !spIds.includes(fatSp)) fatSp = spIds[0] || null;
      const segHtml = spIds.map((id) => `<button class="${id === fatSp ? 'on' : ''}" data-fs="${id}">${name(id).replace('House ', '').replace(/ (obecná|obecný|domácí|zahradní|lesní)$/, '')}</button>`).join('');
      if ($('#fatSp')._h !== segHtml) { setHTML($('#fatSp'), segHtml); $$('[data-fs]').forEach((b) => (b.onclick = () => { fatSp = b.dataset.fs; $('#fatSp')._h = null; insights(); })); }
      const { c, w, h } = cprep($('#cFat'));
      if (!fatSp) { c.fillStyle = col.m; c.font = '12px Inter'; c.fillText('Needs a morning and an evening of weighings.', 10, 30); }
      else {
        const base = L.SPECIES_BY_ID[fatSp].mass;
        const vals = days.flatMap((d) => (d.sp[fatSp] ? [d.sp[fatSp].m, d.sp[fatSp].e] : [])).filter(Boolean);
        const lo = Math.min(base * 0.93, ...vals) - 0.2, hi = Math.max(base * 1.12, ...vals) + 0.2;
        const n = Math.max(days.length, 3), cw = (w - 40) / n, Y = (v) => 10 + (hi - v) / (hi - lo) * (h - 70);
        c.font = '10px Inter, system-ui';
        for (const v of [lo + 0.2, base, hi - 0.2]) { c.strokeStyle = col.l; c.beginPath(); c.moveTo(32, Y(v)); c.lineTo(w, Y(v)); c.stroke(); c.fillStyle = col.m; c.fillText(v.toFixed(1), 0, Y(v) + 3); }
        days.forEach((d, i) => {
          const x = 40 + i * cw + cw / 2, e = d.sp[fatSp];
          if (e && e.m && e.e) { c.strokeStyle = col.g; c.lineWidth = 3; c.beginPath(); c.moveTo(x, Y(e.m)); c.lineTo(x, Y(e.e)); c.stroke(); c.fillStyle = col.ink; c.font = '600 10.5px Inter'; c.fillText(`+${((e.e - e.m) / e.m * 100).toFixed(0)}%`, x - 12, Y(e.e) - 7); }
          if (e && e.m) { c.fillStyle = col.card; c.strokeStyle = col.g; c.lineWidth = 2; c.beginPath(); c.arc(x, Y(e.m), 4.5, 0, 7); c.fill(); c.stroke(); }
          if (e && e.e) { c.fillStyle = col.g; c.beginPath(); c.arc(x, Y(e.e), 4.5, 0, 7); c.fill(); }
          const bh = Math.max(1, -Math.min(0, d.low) * 2.4);
          c.fillStyle = col.b + '88'; c.fillRect(x - 9, h - 44, 18, bh);
          c.fillStyle = col.m; c.font = '10px Inter'; c.fillText(d.date.slice(8) + '.' + d.date.slice(5, 7) + '.', x - 13, h - 48); c.fillStyle = col.b; c.fillText(`${d.low}°`, x - 8, h - 40 + bh + 10);
        });
        c.fillStyle = col.m; c.font = '10px Inter'; c.fillText(`${name(fatSp)}, g`, 34, 9);
      }
    }
  }

  function device() {
    const d = snap.device || {};
    const fmt = (v, u, k = 1) => (v === undefined || v === null ? '–' : v.toFixed(k) + u);
    setHTML($('#devKv'), `<span>Phone in the bay</span><span>${d.phoneOn ? 'on' : 'off'}</span><span>Battery</span><span>${fmt(d.soc, ' %', 0)}${d.charging ? ' · charging' : ''}</span>
      <span>Bay temperature</span><span>${fmt(d.bay, ' °C')}</span><span>Battery temperature</span><span>${fmt(d.batt, ' °C')}</span>
      <span>Heater</span><span>${d.heater ?? '–'} %</span><span>Fan</span><span>${d.fan ? 'on' : 'off'}</span>
      <span>Charging</span><span>${d.lockCold ? 'paused (bay too cold)' : d.lockHot ? 'paused (bay too hot)' : d.v5 ? 'allowed' : 'off'}</span>
      <span>Camera</span><span>${d.camQ !== null && d.camQ !== undefined ? Math.round(d.camQ * 100) + ' % sharp' : '–'}${d.cameraDuty < 1 ? ' · half rate' : ''}</span>
      <span>Power from the adapter</span><span>${fmt(d.p12, ' W', 2)}</span>`);
    $('#bcOn').classList.toggle('on', !!d.limit80); $('#bcOff').classList.toggle('on', !d.limit80);
    const sc = d.scales || [];
    setHTML($('#scKv'), ['Tray + hopper', 'Perch 1', 'Perch 2', 'Perch 3', 'Perch 4'].map((n, i) => `<span>${n}</span><span>${sc[i] !== undefined ? sc[i].toFixed(1) + ' g' : '–'}</span>`).join(''));
    const days = d.lastClean !== undefined ? Math.max(0, Math.round((snap.t - d.lastClean) / 86400)) : '–';
    const txt = `${days} days and ${d.visitsSinceClean ?? '–'} visits since the tray was last cleaned.`;
    if ($('#cleanTxt').textContent !== txt) $('#cleanTxt').textContent = txt;
  }

  function render() {
    if (!snap) return;
    $('#splash').style.display = 'none';
    header();
    const n0 = snap.notes[0]?.id || 0;
    if (tab !== 'feed' && n0 > seenNote) { const k = visibleNotes(snap).filter((n) => n.id > seenNote).length; const b = $('#badge'); b.textContent = k > 9 ? '9+' : k; b.style.display = k ? 'grid' : 'none'; }
    if (tab === 'live') live(); else if (tab === 'feed') feed(); else if (tab === 'birds') birds(); else if (tab === 'device') device();
    else if (tab === 'insights' && Date.now() - lastCharts > 2000) { lastCharts = Date.now(); insights(); }
  }
  function take(m) {
    if (!m || !m.snap) return;
    const first = !snap;
    snap = m.snap; if (m.img) img = m.img; gotAt = Date.now();
    if (first) seenNote = Math.max(0, (snap.notes[0]?.id || 0) - 2);
    confirmPending();
    render();
    if (want) follow(want);   // the phone may have opened a tab or a bird before the first snapshot came
  }
  window.addEventListener('resize', () => { lastCharts = 0; render(); });

  /* ---------- phone view: a phone on the Wi-Fi sends what it shows, phone.html (this page with ?view) copies it ----------
     The phone posts its state whenever it changes, one request at a time (so the rate follows the Wi-Fi, up to the
     screen's frame rate). The copy gets the same snapshots from the server, so only the UI state has to travel.
     Only the presenting phone sends: the hidden dot at the bottom of the Device tab claims it (and cuts off the phone
     that had it), a second tap gives it up. */
  let touch = null, want = null, mirrorSize = '';
  const finger = (e) => { const p = e.touches ? e.touches[0] : e; touch = p ? [Math.round(p.clientX), Math.round(p.clientY)] : null; };
  const uiState = () => ({ tab, filter: feedFilter, fatSp, bird, photo: $('#viewer').classList.contains('on') ? vIdx : -1, lang,
    dark: matchMedia('(prefers-color-scheme: dark)').matches, w: innerWidth, h: innerHeight,
    main: Math.round($('main').scrollTop), sheet: Math.round($('#sheet .panel').scrollTop), touch });
  if (!embed && !viewer && served) {
    for (const k of ['touchstart', 'touchmove', 'mousedown']) addEventListener(k, finger, { passive: true, capture: true });
    addEventListener('mousemove', (e) => { if (e.buttons) finger(e); }, { passive: true, capture: true });
    for (const k of ['touchend', 'touchcancel', 'mouseup']) addEventListener(k, (e) => finger(e.touches && e.touches.length ? e : { touches: [] }), { passive: true, capture: true });
    const pvId = store.get('lookout.pvid', '') || Math.random().toString(36).slice(2, 10); store.set('lookout.pvid', pvId);
    let presenting = false, sent = '', busy = false;
    const present = (on) => { presenting = on; sent = ''; store.set('lookout.presenting', on ? '1' : ''); $('#pv').classList.toggle('on', on); };
    const pv = (body) => fetch('api/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: pvId, ...body }) });
    $('#pv').onclick = () => {
      const on = !presenting;
      pv(on ? { claim: true } : { release: true }).then((r) => { if (r.ok) { present(on); snack(on ? 'Phone view: this phone is shown' : 'Phone view: off', true); } }).catch(() => {});
    };
    present(store.get('lookout.presenting', '') === '1');   // after a reload; the server says no if another phone took over
    const tick = () => {
      requestAnimationFrame(tick);
      if (busy || !presenting) return;
      const st = uiState(), s = JSON.stringify(st); if (s === sent) return;
      sent = s; busy = true;
      pv({ s: st }).then((r) => { if (r.status === 403) present(false); }).catch(() => {}).finally(() => (busy = false));
    };
    tick();
  }
  function follow(s) {
    want = s; if (!s || !snap) return;
    if (s.lang !== lang) setLang(s.lang);
    document.documentElement.dataset.theme = s.dark ? 'dark' : 'light';
    const size = s.w + 'x' + s.h; if (size !== mirrorSize) { mirrorSize = size; parent.postMessage({ type: 'mirrorSize', w: s.w, h: s.h }, '*'); }
    if (s.tab !== tab) $(`nav button[data-t="${s.tab}"]`)?.click();
    if (s.filter !== feedFilter) $(`#filters [data-f="${s.filter}"]`)?.click();
    if (s.fatSp && s.fatSp !== fatSp) { fatSp = s.fatSp; $('#fatSp')._h = null; if (tab === 'insights') insights(); }
    if (s.bird !== bird) { if (s.bird) openBird(s.bird); else hideBird(); }
    const vOn = $('#viewer').classList.contains('on');
    if (s.photo < 0) { if (vOn) hidePhoto(); } else if (s.photo < gallery.length && (!vOn || vIdx !== s.photo)) showPhoto(s.photo);   // else: after the gallery loads
    $('main').scrollTop = s.main; $('#sheet .panel').scrollTop = s.sheet;
    const f = $('#finger'); f.style.display = s.touch ? 'block' : 'none';
    if (s.touch) { f.style.left = s.touch[0] + 'px'; f.style.top = s.touch[1] + 'px'; }
  }
  if (viewer && served) { const vs = new EventSource('api/view'); vs.onmessage = (e) => { try { follow(JSON.parse(e.data)); } catch (_) {} }; }

  /* ---------- data in ---------- */
  if (embed) {
    window.addEventListener('message', (e) => { if (e.data && e.data.type === 'snap') take(e.data); if (e.data && e.data.type === 'lang') setLang(e.data.lang); });
    parent.postMessage({ type: 'ready' }, '*');
  } else if ('EventSource' in window && location.protocol.startsWith('http')) {
    const es = new EventSource('api/stream');
    es.onmessage = (e) => { try { take(JSON.parse(e.data)); } catch (_) {} };
    setInterval(() => { if (Date.now() - gotAt > 4000) fetch('api/state').then((r) => (r.ok ? r.json() : null)).then(take).catch(() => {}); if (snap) header(); }, 2500);
  } else {
    $('#splash').innerHTML = '<div><p><b>Lookout</b></p><p>Open this page from the laptop simulator: run start-simulator.bat and scan its QR code.</p></div>';
  }
})();
