/* ==========================================================
   ArmMech — navigatie, pantserdeuren, tandwielen, robotarm
   ========================================================== */
(() => {
  'use strict';

  const VIEWS = ['home', 'systemen', 'technologie', 'contact'];
  const LABELS = { home: 'Home', systemen: 'Systemen', technologie: 'Technologie', contact: 'Contact' };
  const TAU = Math.PI * 2;
  const D2R = Math.PI / 180;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------------------------------------------------
     Geluid (gesynthetiseerd, standaard uit)
     --------------------------------------------------------- */
  const sfx = (() => {
    let ctx = null;
    let on = false;

    const noise = dur => {
      const n = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      return src;
    };

    return {
      toggle() {
        on = !on;
        if (on) {
          ctx ||= new (window.AudioContext || window.webkitAudioContext)();
          if (ctx.state === 'suspended') ctx.resume();
        }
        return on;
      },
      thump() {
        if (!on) return;
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.setValueAtTime(95, t);
        o.frequency.exponentialRampToValueAtTime(32, t + .3);
        g.gain.setValueAtTime(.8, t);
        g.gain.exponentialRampToValueAtTime(.001, t + .38);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + .4);
      },
      hiss() {
        if (!on) return;
        const t = ctx.currentTime;
        const src = noise(.8);
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        f.type = 'highpass';
        f.frequency.value = 2600;
        g.gain.setValueAtTime(.0001, t);
        g.gain.exponentialRampToValueAtTime(.22, t + .05);
        g.gain.exponentialRampToValueAtTime(.0001, t + .75);
        src.connect(f).connect(g).connect(ctx.destination);
        src.start(t);
      },
      whine() {
        if (!on) return;
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(90, t);
        o.frequency.linearRampToValueAtTime(210, t + .55);
        f.type = 'lowpass';
        f.frequency.value = 420;
        g.gain.setValueAtTime(.0001, t);
        g.gain.exponentialRampToValueAtTime(.12, t + .1);
        g.gain.exponentialRampToValueAtTime(.0001, t + .6);
        o.connect(f).connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + .65);
      },
    };
  })();

  /* ---------------------------------------------------------
     Navigatie met pantserdeuren
     --------------------------------------------------------- */
  const views = $$('.view');
  const navLinks = $$('.panel');
  const doors = $('.doors');
  const lockIdx = $('.lock__idx');
  const lockLabel = $('.lock__label');
  const steam = $('.steam');

  let current = null;
  let busy = false;
  let queued = null;

  views.forEach(v => $$('.reveal', v).forEach((el, i) => el.style.setProperty('--i', i)));

  function show(id, { focus = true } = {}) {
    current = id;
    views.forEach(v => { v.hidden = v.id !== id; });
    navLinks.forEach(a => {
      const active = a.dataset.view === id;
      a.classList.toggle('is-active', active);
      a.classList.remove('is-pending');
      if (active) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    document.title = `${LABELS[id]} — ArmMech`;
    window.scrollTo(0, 0);
    if (focus) {
      const view = $('#' + id);
      view.tabIndex = -1;
      view.focus({ preventScroll: true });
    }
  }

  function puff() {
    steam.replaceChildren();
    for (let i = 0; i < 10; i++) {
      const p = document.createElement('i');
      p.style.setProperty('--y', `${8 + Math.random() * 84}%`);
      p.style.setProperty('--dx', `${Math.random() * 180 - 90}px`);
      p.style.animationDelay = `${Math.random() * .15}s`;
      steam.append(p);
    }
  }

  async function closeDoors(id) {
    lockIdx.textContent = String(VIEWS.indexOf(id) + 1).padStart(2, '0');
    lockLabel.textContent = `Toegang · ${LABELS[id]}`;
    doors.classList.add('is-active');
    void doors.offsetWidth; // forceer reflow zodat de transitie start
    doors.classList.add('is-closed');
    sfx.whine();
    await wait(580);
    document.body.classList.add('shake');
    setTimeout(() => document.body.classList.remove('shake'), 340);
    puff();
    sfx.thump();
    sfx.hiss();
  }

  async function openDoors() {
    doors.classList.remove('is-closed');
    sfx.whine();
    await wait(640);
    doors.classList.remove('is-active');
  }

  async function navigate(id, push = true) {
    if (!VIEWS.includes(id) || id === current) return;
    if (busy) { queued = id; return; }
    busy = true;

    if (push) history.pushState(null, '', '#' + id);

    if (reduceMotion.matches) {
      show(id);
    } else {
      navLinks.find(a => a.dataset.view === id)?.classList.add('is-pending');
      await closeDoors(id);
      show(id);
      await wait(420);
      await openDoors();
    }

    busy = false;
    if (queued) {
      const next = queued;
      queued = null;
      navigate(next);
    }
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    if (!VIEWS.includes(id)) return;
    e.preventDefault();
    if (a.dataset.model) $('#model').value = a.dataset.model;
    navigate(id);
  });

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, textarea, select')) return;
    const id = VIEWS[Number(e.key) - 1];
    if (id) navigate(id);
  });

  /* hamburgermenu (mobiel) */
  const burger = $('.burger');
  const setMenu = open => {
    document.body.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
  };
  burger.addEventListener('click', () => setMenu(!document.body.classList.contains('nav-open')));
  $('.panel-nav').addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  document.addEventListener('click', e => { if (!e.target.closest('.topbar')) setMenu(false); });
  matchMedia('(min-width: 721px)').addEventListener('change', () => setMenu(false));

  addEventListener('popstate', () => navigate(location.hash.slice(1) || 'home', false));

  $('.snd').addEventListener('click', e => {
    e.currentTarget.setAttribute('aria-pressed', String(sfx.toggle()));
    sfx.thump();
  });

  /* ---------------------------------------------------------
     Contactformulier (demo: geen server gekoppeld)
     --------------------------------------------------------- */
  const form = $('.form');
  const status = $('.form__status');
  form.addEventListener('submit', e => {
    e.preventDefault();
    let ok = true;
    $$('[required]', form).forEach(f => {
      const valid = f.checkValidity();
      f.setAttribute('aria-invalid', String(!valid));
      ok &&= valid;
    });
    status.classList.toggle('is-error', !ok);
    status.textContent = ok
      ? 'Bericht gereed — demo-formulier, er is nog geen server gekoppeld.'
      : 'Controleer de gemarkeerde velden.';
    if (ok) form.reset();
  });

  /* ---------------------------------------------------------
     Tandwielen (24 : 12, correct in elkaar grijpend)
     --------------------------------------------------------- */
  function buildGears(svg) {
    const NS = 'http://www.w3.org/2000/svg';
    const M = 10; // module: steekcirkelstraal = tanden * M / 2
    const make = (tag, attrs, parent) => {
      const el = document.createElementNS(NS, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      parent?.append(el);
      return el;
    };

    const gearPath = (teeth, offset) => {
      const { pts, rRoot, pitch } = window.ArmMech3D.gearPoints(teeth, offset, M);
      const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ') + ' Z';
      return { d, rRoot, pitch };
    };

    const defs = make('defs', {}, svg);
    const grad = make('radialGradient', { id: 'gearMetal', cx: '50%', cy: '50%', r: '60%' }, defs);
    [['0', '#8d9aa5'], ['.55', '#515d67'], ['1', '#262e35']].forEach(([o, c]) => make('stop', { offset: o, 'stop-color': c }, grad));
    const sheen = make('linearGradient', { id: 'gearSheen', x1: '0', y1: '0', x2: '0', y2: '1' }, defs);
    make('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '.22' }, sheen);
    make('stop', { offset: '.5', 'stop-color': '#fff', 'stop-opacity': '0' }, sheen);
    make('stop', { offset: '1', 'stop-color': '#000', 'stop-opacity': '.35' }, sheen);

    const a = { teeth: 24, cx: 215, cy: 215 };
    const b = { teeth: 12 };
    b.cx = a.cx + (a.teeth + b.teeth) * M / 2;
    b.cy = a.cy;

    const addGear = (g, cls, offset, holes) => {
      const { d, rRoot, pitch } = gearPath(g.teeth, offset);
      const grp = make('g', { class: `gear ${cls}`, style: `transform-origin:${g.cx}px ${g.cy}px` }, svg);
      const inner = make('g', { transform: `translate(${g.cx} ${g.cy})` }, grp);
      make('path', { d, fill: 'url(#gearMetal)', stroke: '#0a0d10', 'stroke-width': 2, 'stroke-linejoin': 'round' }, inner);
      make('circle', { r: pitch, fill: 'none', stroke: '#ffffff14', 'stroke-dasharray': '3 5' }, inner);
      const holeR = rRoot * .2;
      for (let i = 0; i < holes; i++) {
        const ang = i * TAU / holes;
        make('circle', { cx: Math.cos(ang) * rRoot * .62, cy: Math.sin(ang) * rRoot * .62, r: holeR, fill: '#080b0e', stroke: '#6a7680', 'stroke-width': 1.5 }, inner);
      }
      make('circle', { r: rRoot * .26, fill: '#1c2227', stroke: '#0a0d10', 'stroke-width': 2 }, inner);
      make('circle', { r: rRoot * .12, fill: '#ff7a1a' }, inner);
      // lichtglans staat stil, ook als het tandwiel draait
      make('circle', { cx: g.cx, cy: g.cy, r: pitch + M * .9, fill: 'url(#gearSheen)', 'pointer-events': 'none' }, svg);
    };

    // B staat een halve tandsteek verschoven: tand van A valt in de tandholte van B
    addGear(a, 'gear--a', 0, 6);
    addGear(b, 'gear--b', Math.PI / b.teeth, 4);
  }

  /* ---------------------------------------------------------
     Robotarm met inverse kinematica
     --------------------------------------------------------- */
  function initArm(canvas, isActive) {
    const ctx = canvas.getContext('2d');
    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

    // metaalkleuren (licht boven → donker onder)
    const STEEL = [[0, '#c0cad2'], [.2, '#8c97a0'], [.55, '#4a545d'], [1, '#1e252b']];
    const DARK = [[0, '#606b75'], [.45, '#2c343b'], [1, '#12161a']];
    const CHROME = [[0, '#f4f8fb'], [.35, '#b0bac2'], [.7, '#5c6770'], [1, '#2a3238']];
    const metal = (y0, y1, stops) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      stops.forEach(([o, c]) => g.addColorStop(o, c));
      return g;
    };

    let W = 0, H = 0, u = 1, dpr = 1;
    let S = { x: 0, y: 0 };
    let floorY = 0;
    let L1 = 0, L2 = 0, L3 = 0;

    const q = { a1: -70 * D2R, a2: 100 * D2R, a3: -20 * D2R, grip: 1 };
    const tgt = { x: 0, y: 0, ready: false };
    const ptr = { x: 0, y: 0, seen: -1e9, down: false };

    function resize() {
      const r = canvas.getBoundingClientRect();
      W = r.width;
      H = r.height;
      if (!W || !H) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      u = Math.min(H, W * .58);
      L1 = .40 * u; L2 = .34 * u; L3 = .14 * u;
      floorY = H - .07 * u;
      S = { x: W * .5, y: floorY - .12 * u };
      tgt.ready = false;
    }
    new ResizeObserver(resize).observe(canvas);

    addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.seen = performance.now();
    });
    canvas.addEventListener('pointerdown', () => { ptr.down = true; sfx.thump(); });
    addEventListener('pointerup', () => { ptr.down = false; });

    /* ---- dynamica: IK + servo's met maximale hoeksnelheid ---- */
    function update(dt, t) {
      const live = performance.now() - ptr.seen < 3000;
      let gx, gy;
      if (live) { gx = ptr.x; gy = ptr.y; }
      else if (reduceMotion.matches) { gx = S.x + .3 * u; gy = S.y - .55 * u; }
      else {
        gx = S.x + .42 * u * Math.sin(t * .55);
        gy = S.y - .5 * u - .18 * u * Math.sin(t * .83 + 1);
      }
      if (!tgt.ready) { tgt.x = gx; tgt.y = gy; tgt.ready = true; }
      const k = 1 - Math.exp(-dt * (live ? 9 : 3));
      tgt.x += (gx - tgt.x) * k;
      tgt.y += (gy - tgt.y) * k;

      // schouderhoek beperkt tot een realistisch werkbereik
      const dx = tgt.x - S.x, dy = tgt.y - S.y;
      const d = Math.hypot(dx, dy) || 1;
      let th = Math.atan2(dy, dx);
      if (th > Math.PI / 2) th -= TAU;
      th = clamp(th, -125 * D2R, 25 * D2R);

      // tweeledige IK (elleboog altijd omhoog/achter)
      const reach = L1 + L2;
      const r = clamp(d - L3 * .8, .45 * reach, reach * .995);
      const A = Math.acos(clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1));
      const s1 = th - A;
      const E = { x: S.x + Math.cos(s1) * L1, y: S.y + Math.sin(s1) * L1 };
      const P = { x: S.x + Math.cos(th) * r, y: S.y + Math.sin(th) * r };
      const f = Math.atan2(P.y - E.y, P.x - E.x);
      const want = {
        a1: s1,
        a2: wrap(f - s1),
        a3: clamp(wrap(Math.atan2(tgt.y - P.y, tgt.x - P.x) - f), -75 * D2R, 75 * D2R),
      };

      const maxRate = { a1: 2.2, a2: 3, a3: 4.5 }; // rad/s
      for (const j of ['a1', 'a2', 'a3']) {
        q[j] += clamp(wrap(want[j] - q[j]) * 7 * dt, -maxRate[j] * dt, maxRate[j] * dt);
      }

      const gripWant = ptr.down ? 0 : live ? .75 : .5 + .5 * Math.sin(t * 1.3);
      q.grip += (gripWant - q.grip) * (1 - Math.exp(-dt * 10));
    }

    /* ---- tekenhulpjes ---- */
    const frame = (x, y, ang, fn) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      fn();
      ctx.restore();
    };
    const toWorld = (o, ang, x, y) => ({
      x: o.x + x * Math.cos(ang) - y * Math.sin(ang),
      y: o.y + x * Math.sin(ang) + y * Math.cos(ang),
    });

    function bolt(x, y, r) {
      ctx.fillStyle = '#0a0d10';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#85919b';
      ctx.beginPath(); ctx.arc(x - r * .1, y - r * .1, r * .68, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#1b2127';
      ctx.lineWidth = Math.max(.8, r * .25);
      ctx.beginPath(); ctx.moveTo(x - r * .45, y); ctx.lineTo(x + r * .45, y); ctx.stroke();
    }

    // arm-segment: lokaal langs +x, dikte t0 → t1
    function link(len, t0, t1, stripe) {
      const m = 3;
      const th = Math.max(t0, t1);
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(0, -t0 / 2 + m); ctx.lineTo(len, -t1 / 2 + m);
        ctx.lineTo(len, t1 / 2 - m); ctx.lineTo(0, t0 / 2 - m);
        ctx.closePath();
      };
      const g = metal(-th / 2, th / 2, STEEL);
      ctx.lineJoin = 'round';
      path(); ctx.strokeStyle = '#07090b'; ctx.lineWidth = m * 2 + 2; ctx.stroke();
      path(); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = g; ctx.lineWidth = m * 2; ctx.stroke();

      ctx.save();
      path(); ctx.clip();
      // plaatnaden
      [.2, .62].forEach(p => {
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(len * p, -th / 2, 1.5, th);
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(len * p + 1.5, -th / 2, 1, th);
      });
      // verzonken inspectiepaneel met bouten en statuslampje
      const px = len * .27, pw = len * .3, ph = th * .4;
      rr(px, -ph / 2, pw, ph, 3);
      ctx.fillStyle = metal(-ph / 2, ph / 2, DARK); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.5; ctx.stroke();
      const br = Math.max(1.6, th * .045);
      [[px + 6, -ph / 2 + 6], [px + pw - 6, -ph / 2 + 6], [px + 6, ph / 2 - 6], [px + pw - 6, ph / 2 - 6]].forEach(([x, y]) => bolt(x, y, br));
      ctx.fillStyle = '#43ff8f'; ctx.shadowColor = '#43ff8f'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(px + pw / 2, 0, br * 1.1, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // veiligheidsstrip
      if (stripe) {
        ctx.fillStyle = '#ff7a1a'; ctx.fillRect(len * stripe, -th / 2, len * .05, th);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(len * stripe + len * .05, -th / 2, 2, th);
      }
      // licht en schaduw
      ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(0, -th / 2, len, th * .14);
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(0, th * .3, len, th * .2);
      ctx.restore();
    }

    function joint(x, y, r, rot) {
      const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
      g.addColorStop(0, '#c6cfd6'); g.addColorStop(.45, '#69747d'); g.addColorStop(1, '#1d2328');
      ctx.beginPath(); ctx.arc(x, y, r + 2, 0, TAU); ctx.fillStyle = '#07090b'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.beginPath(); ctx.arc(x, y, r * .78, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.beginPath(); ctx.arc(x, y, r * .78 + 2, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = rot + i * TAU / 6;
        bolt(x + Math.cos(a) * r * .58, y + Math.sin(a) * r * .58, Math.max(1.5, r * .075));
      }
      const c = ctx.createRadialGradient(x - r * .1, y - r * .1, 1, x, y, r * .34);
      c.addColorStop(0, '#ffa862'); c.addColorStop(1, '#b24a00');
      ctx.beginPath(); ctx.arc(x, y, r * .32, 0, TAU); ctx.fillStyle = c; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#2a1200'; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, r * .1, 0, TAU); ctx.fillStyle = '#1a1d20'; ctx.fill();
    }

    // hydraulische cilinder tussen twee punten: vaste huislengte, staaf schuift uit
    function cylinder(a, b, w, bodyLen) {
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      const bl = Math.min(bodyLen, L * .9);
      frame(a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x), () => {
        ctx.fillStyle = metal(-w * .22, w * .22, CHROME);
        ctx.fillRect(bl * .85, -w * .22, L - bl * .85, w * .44);
        ctx.fillStyle = metal(-w / 2, w / 2, DARK);
        rr(0, -w / 2, bl, w, 2); ctx.fill();
        ctx.strokeStyle = '#07090b'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = '#ff7a1a';
        ctx.fillRect(bl * .12, -w / 2, w * .22, w);
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        ctx.fillRect(bl * .3, -w / 2 + 1, bl * .6, w * .16);
        [[0, 0], [L, 0]].forEach(([x, y]) => {
          ctx.beginPath(); ctx.arc(x, y, w * .62, 0, TAU);
          ctx.fillStyle = metal(-w * .6, w * .6, STEEL); ctx.fill();
          ctx.strokeStyle = '#07090b'; ctx.stroke();
          bolt(x, y, w * .2);
        });
      });
    }

    // montagebeugel van arm naar cilinder (in lokaal armframe)
    function lug(x, ySurface, yMount, w) {
      const y0 = Math.min(ySurface, yMount), h = Math.abs(yMount - ySurface);
      ctx.fillStyle = metal(y0, y0 + h, DARK);
      rr(x - w / 2, y0 - 2, w, h + 4, 2); ctx.fill();
      ctx.strokeStyle = '#07090b'; ctx.lineWidth = 1.5; ctx.stroke();
    }

    function drawBase() {
      // vloer
      const fg = ctx.createLinearGradient(0, floorY, 0, H);
      fg.addColorStop(0, '#1b232a'); fg.addColorStop(1, '#0a0d10');
      ctx.fillStyle = fg; ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(0, floorY, W, 1);

      // slagschaduw van de basis
      ctx.save();
      ctx.translate(S.x, floorY + .012 * u); ctx.scale(1, .14);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, .34 * u);
      sg.addColorStop(0, 'rgba(0,0,0,.75)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, .34 * u, 0, TAU); ctx.fill();
      ctx.restore();

      const ph = .028 * u, pw = .38 * u;
      // zuil
      const topY = S.y + .02 * u, botY = floorY - ph;
      const cg = ctx.createLinearGradient(S.x - .13 * u, 0, S.x + .13 * u, 0);
      cg.addColorStop(0, '#2a323a'); cg.addColorStop(.25, '#8a959e'); cg.addColorStop(.55, '#4a545d'); cg.addColorStop(1, '#161b20');
      ctx.beginPath();
      ctx.moveTo(S.x - .13 * u, botY); ctx.lineTo(S.x - .09 * u, topY);
      ctx.lineTo(S.x + .09 * u, topY); ctx.lineTo(S.x + .13 * u, botY);
      ctx.closePath();
      ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = '#07090b'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ff7a1a'; ctx.fillRect(S.x - .115 * u, lerp(topY, botY, .55), .23 * u, .012 * u);
      [-1, 1].forEach(s => bolt(S.x + s * .09 * u, lerp(topY, botY, .3), .008 * u));
      // slagring
      rr(S.x - .1 * u, topY - .006 * u, .2 * u, .02 * u, 2);
      ctx.fillStyle = metal(topY, topY + .02 * u, DARK); ctx.fill(); ctx.strokeStyle = '#07090b'; ctx.lineWidth = 1.5; ctx.stroke();
      // grondplaat met waarschuwingsstreep
      rr(S.x - pw / 2, floorY - ph, pw, ph, 3);
      ctx.fillStyle = metal(floorY - ph, floorY, STEEL); ctx.fill();
      ctx.strokeStyle = '#07090b'; ctx.lineWidth = 2; ctx.stroke();
      ctx.save();
      rr(S.x - pw / 2, floorY - ph, pw, ph, 3); ctx.clip();
      ctx.fillStyle = '#ff7a1a';
      for (let x = S.x - pw / 2 - ph; x < S.x + pw / 2; x += ph * 1.4) {
        ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x + ph * .7, floorY); ctx.lineTo(x + ph * 1.7, floorY - ph * .4); ctx.lineTo(x + ph, floorY - ph * .4); ctx.fill();
      }
      ctx.restore();
      [-1, 1].forEach(s => bolt(S.x + s * (pw / 2 - .018 * u), floorY - ph * .72, .007 * u));
    }

    function drawHand(Wr, h) {
      const t3 = .05 * u;
      frame(Wr.x, Wr.y, h, () => {
        link(L3 * .52, t3, t3 * 1.1, null);
        const x0 = L3 * .5, fl = L3 * .5, fw = .016 * u;
        const gap = lerp(.004 * u, .05 * u, q.grip);
        ctx.fillStyle = metal(-.045 * u, .045 * u, DARK);
        rr(x0 - .008 * u, -.048 * u, .02 * u, .096 * u, 2); ctx.fill();
        ctx.strokeStyle = '#07090b'; ctx.lineWidth = 1.5; ctx.stroke();
        [-1, 1].forEach(s => {
          const y = s * (gap / 2 + fw / 2) - fw / 2;
          ctx.fillStyle = metal(y, y + fw, STEEL);
          ctx.fillRect(x0, y, fl, fw);
          ctx.strokeStyle = '#07090b'; ctx.lineWidth = 1.2; ctx.strokeRect(x0, y, fl, fw);
          ctx.fillStyle = '#16191c';
          ctx.fillRect(x0 + fl * .4, s > 0 ? y : y + fw * .62, fl * .6, fw * .38);
        });
      });
    }

    function drawHud(Tip) {
      const live = performance.now() - ptr.seen < 3000;
      ctx.save();
      // doelmarkering + hulplijn
      ctx.strokeStyle = live ? 'rgba(55,225,255,.8)' : 'rgba(55,225,255,.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(Tip.x, Tip.y); ctx.lineTo(tgt.x, tgt.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tgt.x, tgt.y, 9, 0, TAU); ctx.stroke();
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([x, y]) => {
        ctx.beginPath(); ctx.moveTo(tgt.x + x * 5, tgt.y + y * 5); ctx.lineTo(tgt.x + x * 15, tgt.y + y * 15); ctx.stroke();
      });
      // telemetrie
      const deg = v => ((v / D2R).toFixed(1).padStart(6, ' ') + '°');
      const m = 2.27 / u; // 1u ≈ 2,27 m
      const lines = [
        `J1 ${deg(q.a1 + Math.PI / 2)}`,
        `J2 ${deg(q.a2)}`,
        `J3 ${deg(q.a3)}`,
        `TCP X ${((Tip.x - S.x) * m).toFixed(3)} m`,
        `TCP Z ${((S.y - Tip.y) * m).toFixed(3)} m`,
        `GRIP ${(q.grip * 100).toFixed(0).padStart(3, ' ')} %`,
      ];
      ctx.font = '12px "Cascadia Mono", Consolas, monospace';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(55,225,255,.85)';
      lines.forEach((l, i) => ctx.fillText(l, 16, 16 + i * 16));
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const s1 = q.a1, f = q.a1 + q.a2, h = f + q.a3;
      const E = { x: S.x + Math.cos(s1) * L1, y: S.y + Math.sin(s1) * L1 };
      const Wr = { x: E.x + Math.cos(f) * L2, y: E.y + Math.sin(f) * L2 };
      const Tip = { x: Wr.x + Math.cos(h) * L3, y: Wr.y + Math.sin(h) * L3 };
      const t1 = .076 * u, t2 = .058 * u;

      drawBase();

      // schaduw van de hand op de vloer
      const height = clamp((floorY - Tip.y) / (.9 * u), 0, 1);
      ctx.save();
      ctx.translate(Tip.x, floorY + .012 * u); ctx.scale(1, .14);
      const rs = .05 * u + height * .06 * u;
      const hs = ctx.createRadialGradient(0, 0, 0, 0, 0, rs);
      hs.addColorStop(0, `rgba(0,0,0,${.55 - height * .3})`); hs.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hs; ctx.beginPath(); ctx.arc(0, 0, rs, 0, TAU); ctx.fill();
      ctx.restore();

      // onderarm, dan bovenarm
      frame(E.x, E.y, f, () => link(L2, t2 * 1.08, t2 * .78, .72));
      frame(S.x, S.y, s1, () => link(L1, t1, t1 * .82, .68));

      // beugels + cilinders
      const lugOff = .042 * u;
      frame(S.x, S.y, s1, () => lug(L1 * .38, -t1 * .46, -t1 / 2 - lugOff, .03 * u));
      frame(S.x, S.y, s1, () => lug(L1 * .78, t1 * .36, t1 / 2 + lugOff, .028 * u));
      frame(E.x, E.y, f, () => lug(L2 * .2, t2 * .4, t2 / 2 + lugOff, .026 * u));
      const m1 = { x: S.x - .095 * u, y: S.y + .075 * u };
      const a1 = toWorld(S, s1, L1 * .38, -t1 / 2 - lugOff);
      const b1 = toWorld(S, s1, L1 * .78, t1 / 2 + lugOff);
      const b2 = toWorld(E, f, L2 * .2, t2 / 2 + lugOff);
      cylinder(m1, a1, .03 * u, .24 * u);
      cylinder(b1, b2, .026 * u, .17 * u);

      drawHand(Wr, h);

      joint(S.x, S.y, .066 * u, s1);
      joint(E.x, E.y, .056 * u, f);
      joint(Wr.x, Wr.y, .04 * u, h);

      drawHud(Tip);
    }

    let last = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      if (!isActive() || document.hidden || !W || !H) return;
      update(dt, now / 1000);
      draw();
    }
    requestAnimationFrame(loop);
  }

  /* ---------------------------------------------------------
     Start: Three.js-scènes, met 2D/SVG-fallback als laden mislukt
     --------------------------------------------------------- */
  function fallback(reason) {
    console.warn('Three.js niet beschikbaar, 2D-fallback actief:', reason);
    $('.stage__loading')?.remove();
    $('.stage__hud')?.remove();
    initArm($('#arm'), () => current === 'home');
  }

  async function start3D() {
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('time-out bij laden')), 10000));
    const lib = await Promise.race([window.ArmMech3D.load(), timeout]);
    const hud = $('.stage__hud');
    window.ArmMech3D.createArmScene(lib, $('#arm'), {
      isActive: () => current === 'home',
      reduceMotion: () => reduceMotion.matches,
      onGrab: () => sfx.thump(),
      hud,
    });
    hud.hidden = false;
    $('.stage__loading')?.remove();
  }

  start3D().catch(fallback);

  const start = location.hash.slice(1);
  show(VIEWS.includes(start) ? start : 'home', { focus: false });
})();
