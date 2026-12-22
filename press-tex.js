/* ==========================================================
   PRESS UNIT 04 — procedurele textures
   Alles wordt op canvassen getekend: geen externe afbeeldingen.
   Eén pixel ≈ 1 mm; een tegel is 1 m.
   ========================================================== */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const SZ = 1024;

  // deterministische ruis zodat elke keer dezelfde "slijtage" ontstaat
  let seed = 20260412;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rr = (a, b) => a + (b - a) * rnd();

  const cv = (w = SZ, h = SZ) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
  };

  // tekent een vorm ook aan de overkant van de tegel, zodat de texture naadloos herhaalt
  const wrapDraw = (w, h, x, y, r, fn) => {
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      const X = x + dx, Y = y + dy;
      if (X + r < 0 || X - r > w || Y + r < 0 || Y - r > h) continue;
      fn(X, Y);
    }
  };

  const blot = (g, n, r0, r1, rgb, a, stretch = 1) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * SZ, y = rnd() * SZ, r = rr(r0, r1), al = a * (.3 + .7 * rnd());
      wrapDraw(SZ, SZ, x, y, r * Math.max(1, stretch), (X, Y) => {
        g.save(); g.translate(X, Y); g.scale(1, stretch);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
        g.restore();
      });
    }
  };

  const makeScratches = (n, l0, l1, ang, jit) => Array.from({ length: n }, () => {
    const th = ang + (rnd() - .5) * jit, l = rr(l0, l1);
    return { x: rnd() * SZ, y: rnd() * SZ, dx: Math.cos(th) * l, dy: Math.sin(th) * l, a: .3 + .7 * rnd(), w: .5 + rnd() };
  });
  const drawScratches = (g, list, rgb, a, lw) => {
    g.lineCap = 'round';
    for (const s of list) {
      wrapDraw(SZ, SZ, s.x, s.y, Math.hypot(s.dx, s.dy) / 2 + 2, (X, Y) => {
        g.strokeStyle = `rgba(${rgb},${a * s.a})`; g.lineWidth = lw * s.w;
        g.beginPath(); g.moveTo(X - s.dx / 2, Y - s.dy / 2); g.lineTo(X + s.dx / 2, Y + s.dy / 2); g.stroke();
      });
    }
  };

  const noise = (g, w, h, amp) => {
    const id = g.getImageData(0, 0, w, h), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() - .5) * amp;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(id, 0, 0);
  };

  function create(THREE) {
    const tex = (c, srgb, repeat = true) => {
      const t = new THREE.CanvasTexture(c);
      if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      return t;
    };

    /* ---------- algemene metaalset: kleur + ruwheid + bump ---------- */
    function makeSet(o) {
      const [cc, cg] = cv(), [rc, rg] = cv(), [bc, bg] = cv();
      cg.fillStyle = `rgb(${o.base})`; cg.fillRect(0, 0, SZ, SZ);
      rg.fillStyle = `rgb(${o.rough},${o.rough},${o.rough})`; rg.fillRect(0, 0, SZ, SZ);
      bg.fillStyle = '#808080'; bg.fillRect(0, 0, SZ, SZ);

      // grote tintverschillen, vuil, olie, roest
      blot(cg, o.mottle, 90, 300, '0,0,0', .2);
      blot(cg, o.mottle, 90, 300, '255,255,255', .06);
      blot(rg, o.mottle, 70, 240, '255,255,255', .22);
      if (o.rust) { blot(cg, o.rust, 10, 50, '118,60,28', .38); blot(rg, o.rust, 10, 50, '255,255,255', .4); }
      blot(cg, 26, 30, 110, '8,6,4', .3);
      blot(rg, 26, 30, 110, '255,255,255', .2);

      // verticale vuilstrepen (druipend vuil / condens)
      if (o.streaks) {
        for (let i = 0; i < o.streaks; i++) {
          const x = rnd() * SZ, y = rnd() * SZ, len = rr(80, 420), w = rr(2, 12), a = rr(.08, .26);
          wrapDraw(SZ, SZ, x, y + len / 2, len / 2, (X, Y) => {
            const gr = cg.createLinearGradient(0, Y - len / 2, 0, Y + len / 2);
            gr.addColorStop(0, 'rgba(28,22,14,0)'); gr.addColorStop(.15, `rgba(28,22,14,${a})`); gr.addColorStop(1, 'rgba(28,22,14,0)');
            cg.fillStyle = gr; cg.fillRect(X - w / 2, Y - len / 2, w, len);
            rg.fillStyle = `rgba(255,255,255,${a * .8})`; rg.fillRect(X - w / 2, Y - len / 2, w, len * .8);
          });
        }
      }

      // afgebikte verf: bloot staal onder de lak
      if (o.chips) {
        for (let i = 0; i < o.chips; i++) {
          const x = rnd() * SZ, y = rnd() * SZ, r = rr(1, o.chipR || 5), n = 7, ph = rnd() * TAU;
          const pts = Array.from({ length: n }, (_, k) => [Math.cos(ph + k * TAU / n) * r * rr(.5, 1.2), Math.sin(ph + k * TAU / n) * r * rr(.5, 1.2)]);
          wrapDraw(SZ, SZ, x, y, r * 1.3, (X, Y) => {
            for (const [g, fill] of [[cg, 'rgba(36,38,40,.92)'], [rg, 'rgb(96,96,96)'], [bg, 'rgb(48,48,48)']]) {
              g.fillStyle = fill; g.beginPath();
              pts.forEach(([px, py], k) => (k ? g.lineTo(X + px, Y + py) : g.moveTo(X + px, Y + py)));
              g.closePath(); g.fill();
            }
            cg.strokeStyle = 'rgba(210,205,190,.22)'; cg.lineWidth = 1; cg.stroke();
          });
        }
      }

      // krassen: dezelfde posities in kleur, ruwheid en bump
      const sc = makeScratches(o.scr, 22, 150, o.ang, o.jit);
      drawScratches(cg, sc, '225,228,232', .1, 1.1);
      drawScratches(cg, sc.slice(0, sc.length >> 1), '0,0,0', .16, 1);
      drawScratches(rg, sc, '255,255,255', .3, 1.2);
      drawScratches(bg, sc, '0,0,0', .5, 1.2);
      drawScratches(bg, sc.slice(0, sc.length >> 2), '255,255,255', .3, .8);

      noise(cg, SZ, SZ, o.noise || 14);
      noise(rg, SZ, SZ, 16);
      noise(bg, SZ, SZ, 22);
      return { map: tex(cc, true), rough: tex(rc, false), bump: tex(bc, false) };
    }

    const T = {};
    T.gun = makeSet({ base: [60, 65, 70], rough: 118, mottle: 40, rust: 14, scr: 1800, ang: 0, jit: .3, noise: 14 });
    T.pol = makeSet({ base: [178, 184, 190], rough: 40, mottle: 22, scr: 3600, ang: 0, jit: 6.28, noise: 8 });
    T.paint = makeSet({ base: [150, 146, 130], rough: 190, mottle: 46, rust: 8, streaks: 150, chips: 900, chipR: 5, scr: 700, ang: 0, jit: .6, noise: 16 });

    /* ---------- vloer: ruitjesplaat ---------- */
    {
      const [cc, cg] = cv(), [rc, rg] = cv(), [bc, bg] = cv();
      cg.fillStyle = 'rgb(34,38,42)'; cg.fillRect(0, 0, SZ, SZ);
      rg.fillStyle = 'rgb(150,150,150)'; rg.fillRect(0, 0, SZ, SZ);
      bg.fillStyle = '#1c1c1c'; bg.fillRect(0, 0, SZ, SZ);
      blot(cg, 60, 60, 260, '0,0,0', .3);
      blot(cg, 40, 40, 160, '70,62,50', .12);   // stof
      blot(cg, 30, 30, 120, '6,5,4', .4);       // olie
      const cell = 64;
      for (let i = 0; i < SZ / cell; i++) for (let j = 0; j < SZ / cell; j++) {
        const x = i * cell + cell / 2, y = j * cell + cell / 2, a = (i + j) % 2 ? Math.PI / 4 : -Math.PI / 4;
        const worn = rnd();
        for (const [g, hi, lo] of [[bg, '#e6e6e6', '#9a9a9a'], [cg, `rgb(${58 + worn * 40},${63 + worn * 40},${68 + worn * 40})`, 'rgb(44,48,52)'], [rg, `rgb(${100 + worn * 40},${100 + worn * 40},${100 + worn * 40})`, 'rgb(150,150,150)']]) {
          g.save(); g.translate(x, y); g.rotate(a);
          const gr = g.createLinearGradient(0, -5, 0, 5); gr.addColorStop(0, hi); gr.addColorStop(1, lo);
          g.fillStyle = gr; g.beginPath(); g.roundRect(-22, -5, 44, 10, 5); g.fill(); g.restore();
        }
      }
      drawScratches(cg, makeScratches(500, 30, 200, .4, 3), '200,205,210', .06, 1);
      noise(cg, SZ, SZ, 12); noise(rg, SZ, SZ, 20);
      T.floor = { map: tex(cc, true), rough: tex(rc, false), bump: tex(bc, false) };
    }

    /* ---------- transportband (rubber met ribbels) ---------- */
    {
      const [c, g] = cv(256, 256);
      g.fillStyle = '#17181a'; g.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 16) { g.fillStyle = 'rgba(80,84,88,.5)'; g.fillRect(x, 0, 3, 256); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + 3, 0, 3, 256); }
      noise(g, 256, 256, 18);
      T.belt = tex(c, true);
    }

    /* ---------- gevlochten slang ---------- */
    {
      const [c, g] = cv(128, 128);
      g.fillStyle = '#14161a'; g.fillRect(0, 0, 128, 128);
      g.lineWidth = 3;
      for (let i = -128; i < 256; i += 16) {
        g.strokeStyle = 'rgba(130,136,142,.42)'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke();
      }
      noise(g, 128, 128, 14);
      T.hose = tex(c, true);
    }

    /* ---------- waarschuwingsstrepen (vuil) ---------- */
    {
      const [c, g] = cv(256, 256);
      g.fillStyle = '#16181a'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#d19a14';
      for (let i = -256; i < 512; i += 64) { g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 32, 256); g.lineTo(i + 288, 0); g.lineTo(i + 256, 0); g.fill(); }
      for (let i = 0; i < 120; i++) { // afgeschuurd
        g.fillStyle = `rgba(20,18,14,${rr(.1, .5)})`; g.fillRect(rnd() * 256, rnd() * 256, rr(2, 20), rr(1, 4));
      }
      noise(g, 256, 256, 22);
      T.hazard = tex(c, true);
    }

    /* ---------- vinyl: groeven als concentrische ringen ---------- */
    function rings(kind) {
      const S = 1024, [c, g] = cv(S, S);
      const bands = [168, 238, 306, 372, 430]; // gladde pauzes tussen de tracks
      const isBand = r => bands.some(b => Math.abs(r - b) < 3.2);
      g.fillStyle = kind === 'bump' ? '#808080' : kind === 'rough' ? '#202020' : kind === 'nickel' ? '#9aa1a8' : '#0b0b0c';
      g.fillRect(0, 0, S, S);
      for (let r = 160; r < 498; r += 1.55) {
        const band = isBand(r), v = Math.sin(r * 2.1);
        let col;
        if (kind === 'bump') col = band ? '#a8a8a8' : `rgb(${128 + v * 70},${128 + v * 70},${128 + v * 70})`;
        else if (kind === 'rough') col = band ? '#101010' : `rgb(${58 + v * 40},${58 + v * 40},${58 + v * 40})`;
        else if (kind === 'nickel') col = band ? '#c8ced4' : `rgb(${150 + v * 28},${156 + v * 28},${162 + v * 28})`;
        else col = band ? '#050505' : `rgb(${13 + v * 6},${13 + v * 6},${14 + v * 6})`;
        g.strokeStyle = col; g.lineWidth = 1.4;
        g.beginPath(); g.arc(S / 2, S / 2, r, 0, TAU); g.stroke();
      }
      // stofjes en vingerafdrukken
      if (kind === 'map' || kind === 'rough') {
        for (let i = 0; i < 90; i++) {
          const a = rnd() * TAU, r = rr(60, 490), x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
          g.fillStyle = kind === 'rough' ? 'rgba(255,255,255,.18)' : 'rgba(120,120,120,.06)'; g.beginPath(); g.arc(x, y, rr(2, 14), 0, TAU); g.fill();
        }
      }
      return tex(c, kind === 'map' || kind === 'nickel', false);
    }
    T.vinyl = { map: rings('map'), rough: rings('rough'), bump: rings('bump') };
    T.nickel = { map: rings('nickel'), rough: rings('rough'), bump: rings('bump') };

    /* ---------- label op de plaat ---------- */
    {
      const [c, g] = cv(512, 512);
      g.fillStyle = '#c75b25'; g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#e8d9b8'; g.beginPath(); g.arc(256, 256, 190, 0, TAU); g.fill();
      g.strokeStyle = '#2a1a10'; g.lineWidth = 4; g.beginPath(); g.arc(256, 256, 200, 0, TAU); g.stroke();
      g.fillStyle = '#1b1612'; g.textAlign = 'center';
      g.font = '700 54px "Bahnschrift","Segoe UI",sans-serif'; g.fillText('ARMMECH', 256, 204);
      g.font = '600 34px "Cascadia Mono",Consolas,monospace'; g.fillText('RECORDS', 256, 244);
      g.font = '600 24px "Cascadia Mono",Consolas,monospace'; g.fillText('SIDE A · 33⅓ RPM', 256, 310); g.fillText('AM-001 · STEREO', 256, 342);
      g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(256, 256, 9, 0, TAU); g.fill(); // spindelgat
      noise(g, 512, 512, 20);
      T.label = tex(c, true, false);
    }

    /* ---------- rook / stoom ---------- */
    {
      const [c, g] = cv(128, 128);
      for (let i = 0; i < 14; i++) {
        const x = 64 + rr(-26, 26), y = 64 + rr(-26, 26), r = rr(20, 44);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      }
      const edge = g.createRadialGradient(64, 64, 20, 64, 64, 64);
      edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = edge; g.fillRect(0, 0, 128, 128);
      T.smoke = tex(c, true, false);
      const [c2, g2] = cv(64, 64);
      const gr2 = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr2.addColorStop(0, 'rgba(255,255,255,1)'); gr2.addColorStop(.4, 'rgba(255,255,255,.35)'); gr2.addColorStop(1, 'rgba(255,255,255,0)');
      g2.fillStyle = gr2; g2.fillRect(0, 0, 64, 64);
      T.dot = tex(c2, true, false);
    }

    /* ---------- typeplaatjes ---------- */
    T.plate = (lines, { w = 512, h = 192, bg = '#14171a', fg = '#d8d4c0', accent = '#ff7a1a', stripe = true } = {}) => {
      const [c, g] = cv(w, h);
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = accent; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
      const n = lines.length, lh = (h - 24) / n;
      lines.forEach((l, i) => {
        g.fillStyle = i === 0 ? accent : fg; g.textBaseline = 'middle'; g.textAlign = 'left';
        g.font = `${i === 0 ? 700 : 600} ${Math.round(lh * .62)}px "Cascadia Mono",Consolas,monospace`;
        g.fillText(l, 22, 12 + lh * (i + .5));
      });
      if (stripe) { g.fillStyle = accent; g.fillRect(w - 34, 12, 12, h - 24); }
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${rr(.1, .4)})`; g.fillRect(rnd() * w, rnd() * h, rr(1, 14), 1); }
      noise(g, w, h, 18);
      return tex(c, true, false);
    };

    /* ---------- meterschijf ---------- */
    T.gauge = (max, majors, minorsPer, redFrom, unit, name) => {
      const [c, g] = cv(512, 512), R = 256;
      g.fillStyle = '#cfc8b0'; g.fillRect(0, 0, 512, 512);
      const vg = g.createRadialGradient(256, 256, 120, 256, 256, 256);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(60,40,10,.38)');
      g.fillStyle = vg; g.fillRect(0, 0, 512, 512);
      const at = (f, r) => { const a = (-135 + 270 * f) * Math.PI / 180; return [R + Math.sin(a) * r, R - Math.cos(a) * r]; };
      if (redFrom != null) { // rode zone
        const a0 = (-135 + 270 * redFrom / max - 90) * Math.PI / 180, a1 = (135 - 90) * Math.PI / 180;
        g.strokeStyle = '#b3261e'; g.lineWidth = 16; g.beginPath(); g.arc(R, R, 214, a0, a1); g.stroke();
      }
      g.strokeStyle = '#17120c'; g.fillStyle = '#17120c'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const N = majors * minorsPer;
      for (let i = 0; i <= N; i++) {
        const f = i / N, major = i % minorsPer === 0;
        const [x0, y0] = at(f, 232), [x1, y1] = at(f, major ? 188 : 208);
        g.lineWidth = major ? 7 : 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        if (major) { const [tx, ty] = at(f, 150); g.font = '700 34px "Bahnschrift","Segoe UI",sans-serif'; g.fillText(String(Math.round(max * f)), tx, ty); }
      }
      g.font = '700 30px "Bahnschrift","Segoe UI",sans-serif'; g.fillText(unit, R, 340);
      g.font = '600 22px "Cascadia Mono",Consolas,monospace'; g.fillText(name, R, 385);
      blot(g, 18, 20, 80, '60,40,10', .12);
      for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(0,0,0,${rr(.05, .2)})`; g.lineWidth = 1; g.beginPath(); const x = rnd() * 512, y = rnd() * 512; g.moveTo(x, y); g.lineTo(x + rr(-40, 40), y + rr(-40, 40)); g.stroke(); }
      return tex(c, true, false);
    };

    /* ---------- monitor (dynamisch) ---------- */
    const [mc, mg] = cv(512, 384);
    const monitor = { canvas: mc, ctx: mg, tex: tex(mc, true, false) };
    monitor.tex.minFilter = THREE.LinearFilter;
    T.monitor = monitor;

    return T;
  }

  window.PressTex = { create, rnd, rr };
})();
