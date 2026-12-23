/* ==========================================================
   ArmMech — Three.js scènes (robotarm + tandwielen)
   Klassiek script (geen ES-module) zodat het ook via file:// laadt.
   Three.js zelf komt via de importmap in index.html.
   ========================================================== */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };

  /* ---------------------------------------------------------
     Tandwielgeometrie (zonder Three.js; ook gebruikt door de SVG-fallback)
     --------------------------------------------------------- */
  function gearPoints(teeth, offset, M = 1) {
    const pitch = teeth * M / 2;
    const rTip = pitch + M * .9;
    const rRoot = pitch - M * 1.1;
    const step = TAU / teeth;
    const hRoot = step * .27;
    const hTip = step * .14;
    const pts = [];
    const push = (r, a) => pts.push([r * Math.cos(a), r * Math.sin(a)]);
    for (let i = 0; i < teeth; i++) {
      const a = offset + i * step;
      push(rRoot, a - hRoot);
      push(rTip, a - hTip);
      push(rTip, a + hTip);
      push(rRoot, a + hRoot);
      for (let k = 1; k < 5; k++) push(rRoot, a + hRoot + (step - 2 * hRoot) * k / 5);
    }
    return { pts, rRoot, rTip, pitch };
  }

  async function load() {
    const THREE = await import('three');
    const { RoundedBoxGeometry } = await import('three/addons/geometries/RoundedBoxGeometry.js');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    return { THREE, RoundedBoxGeometry, RoomEnvironment };
  }

  /* ---------------------------------------------------------
     Gedeelde helpers
     --------------------------------------------------------- */
  function makeRenderer(lib, canvas) {
    const { THREE, RoomEnvironment } = lib;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // studio-omgeving voor realistische metaalreflecties
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    pmrem.dispose();
    return { renderer, env };
  }

  function materials(THREE) {
    return {
      paint: new THREE.MeshPhysicalMaterial({ color: 0xe5620c, metalness: .3, roughness: .4, clearcoat: 1, clearcoatRoughness: .22 }),
      graphite: new THREE.MeshStandardMaterial({ color: 0x232a30, metalness: .85, roughness: .42 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xa4aeb7, metalness: 1, roughness: .3 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .07 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x0d0f11, metalness: 0, roughness: .92 }),
      ledGreen: new THREE.MeshBasicMaterial({ color: 0x43ff8f }),
      ledCyan: new THREE.MeshBasicMaterial({ color: 0x37e1ff }),
    };
  }

  function canvasTexture(THREE, w, h, draw, { repeat = false } = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  const hazardTexture = THREE => canvasTexture(THREE, 128, 128, (g, w, h) => {
    g.fillStyle = '#14171a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff9a1c';
    for (let i = -128; i < 256; i += 64) {
      g.beginPath(); g.moveTo(i, h); g.lineTo(i + 32, h); g.lineTo(i + 160, 0); g.lineTo(i + 128, 0); g.fill();
    }
  }, { repeat: true });

  const floorTexture = THREE => canvasTexture(THREE, 1024, 1024, (g, w, h) => {
    g.fillStyle = '#1c2228'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14000; i++) {
      const v = Math.random() * 60;
      g.fillStyle = `rgba(${v + 20},${v + 26},${v + 32},${Math.random() * .12})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    for (let i = 0; i < 40; i++) { // vlekken
      const x = Math.random() * w, y = Math.random() * h, r = 40 + Math.random() * 120;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(0,0,0,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = '#080a0c'; g.lineWidth = 5; g.strokeRect(0, 0, w, h); // dilatatievoeg
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2; g.strokeRect(5, 5, w - 10, h - 10);
  }, { repeat: true });

  const plateTexture = (THREE, line1, line2) => canvasTexture(THREE, 512, 128, (g, w, h) => {
    g.fillStyle = '#12161a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ff7a1a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#e8eef2'; g.font = '700 54px "Bahnschrift", "Segoe UI", sans-serif'; g.textBaseline = 'middle';
    g.fillText('ARM', 30, 46); g.fillStyle = '#ff7a1a'; g.fillText('MECH', 118, 46);
    g.fillStyle = '#8593a0'; g.font = '600 26px "Cascadia Mono", Consolas, monospace';
    g.fillText(line1, 30, 96); g.textAlign = 'right'; g.fillText(line2, w - 30, 96);
  });

  function watchSize(canvas, renderer, onResize) {
    let lw = 0, lh = 0;
    const apply = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h || (w === lw && h === lh)) return;
      lw = w; lh = h;
      renderer.setSize(w, h, false);
      onResize(w, h);
    };
    new ResizeObserver(apply).observe(canvas);
    apply();
    return apply; // ook per frame aanroepen: vangt formaatwijzigingen na het tonen van de sectie
  }

  /* ---------------------------------------------------------
     Robotarm
     --------------------------------------------------------- */
  function createArmScene(lib, canvas, opts) {
    const { THREE, RoundedBoxGeometry } = lib;
    const { isActive, reduceMotion, onGrab, hud } = opts;
    const { renderer, env } = makeRenderer(lib, canvas);
    const M = materials(THREE);

    const scene = new THREE.Scene();
    const BG = 0x090c0f;
    scene.background = new THREE.Color(BG);
    scene.fog = new THREE.Fog(BG, 10, 24);
    scene.environment = env;
    scene.environmentIntensity = .55;

    const camera = new THREE.PerspectiveCamera(32, 1, .1, 60);
    const CENTER = new THREE.Vector3(0, 1.75, .3);

    /* ---- licht ---- */
    scene.add(new THREE.HemisphereLight(0x9fb8c9, 0x14181c, .35));
    const key = new THREE.DirectionalLight(0xfff1e0, 2.6);
    key.position.set(4.5, 8, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: .5, far: 24 });
    key.shadow.bias = -.0004;
    key.shadow.normalBias = .03;
    key.shadow.radius = 3;
    scene.add(key);
    const rimCyan = new THREE.PointLight(0x37e1ff, 28, 0, 2); rimCyan.position.set(-4.2, 2.6, 3.2); scene.add(rimCyan);
    const rimOrange = new THREE.PointLight(0xff7a1a, 26, 0, 2); rimOrange.position.set(3.2, 2.2, -4); scene.add(rimOrange);

    /* ---- vloer ---- */
    const ft = floorTexture(THREE); ft.repeat.set(14, 14);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 72),
      new THREE.MeshStandardMaterial({ map: ft, roughness: .78, metalness: .2, envMapIntensity: .6 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2b21a, roughness: .6, emissive: 0x2b1e00 });
    const zone = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.18, 96), lineMat);
    zone.rotation.x = -Math.PI / 2; zone.position.y = .003; zone.receiveShadow = true;
    scene.add(zone);

    /* ---- bouwhulpjes ---- */
    const add = (geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const cylZ = (r, len, seg = 48) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
    const cylX = (r, len, seg = 48) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
    const boltGeo = new THREE.CylinderGeometry(.02, .02, .018, 6).rotateX(Math.PI / 2);
    const boltRing = (parent, count, radius, z, mat = M.steel, phase = 0) => {
      for (let i = 0; i < count; i++) {
        const a = phase + i * TAU / count;
        add(boltGeo, mat, parent, Math.cos(a) * radius, Math.sin(a) * radius, z, false);
      }
    };

    // gegoten armsegment: afgeronde profielvorm met afschuining, as langs +x
    function armBody(len, h0, h1, depth, bevel = .03) {
      const s = new THREE.Shape();
      s.moveTo(0, -h0 / 2);
      s.lineTo(len, -h1 / 2);
      s.absarc(len, 0, h1 / 2, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(0, h0 / 2);
      s.absarc(0, 0, h0 / 2, Math.PI / 2, Math.PI * 1.5, false);
      const d = depth - bevel * 2;
      const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 40 });
      g.translate(0, 0, -d / 2);
      return g;
    }

    // gewrichtshuis (as langs z) met kappen, naaf en bouten
    function joint(parent, r, len, { x = 0, y = 0 } = {}) {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      parent.add(g);
      add(cylZ(r, len), M.graphite, g);
      [-1, 1].forEach(s => {
        const z = s * (len / 2 + .012);
        add(cylZ(r * .74, .03, 40), M.steel, g, 0, 0, z);
        add(cylZ(r * .3, .045, 32), M.paint, g, 0, 0, s * (len / 2 + .02));
        boltRing(g, 6, r * .54, s * (len / 2 + .03));
        add(new THREE.TorusGeometry(r * .74, .012, 8, 48), M.chrome, g, 0, 0, s * (len / 2 + .028), false);
      });
      return g;
    }

    function nameplate(parent, x, depth, w, line1, line2) {
      const tex = plateTexture(THREE, line1, line2);
      const mat = new THREE.MeshStandardMaterial({ map: tex, metalness: .5, roughness: .5 });
      [1, -1].forEach(s => {
        const back = add(new RoundedBoxGeometry(w + .03, w * .25 + .03, .016, 2, .006), M.graphite, parent, x, 0, s * (depth / 2 + .002), false);
        const p = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .25), mat);
        p.position.set(0, 0, s * .0085);
        if (s < 0) p.rotation.y = Math.PI;
        back.add(p);
      });
    }

    // hydraulische cilinder: vaste huislengte, staaf schuift uit
    function makeCylinder(r, bodyLen, z) {
      const g = new THREE.Group();
      const body = add(new THREE.CylinderGeometry(r, r, 1, 32).rotateZ(Math.PI / 2).translate(.5, 0, 0), M.graphite, g);
      const band = add(cylX(r * 1.06, .06, 32), M.paint, g);
      const rod = add(new THREE.CylinderGeometry(r * .5, r * .5, 1, 24).rotateZ(Math.PI / 2).translate(.5, 0, 0), M.chrome, g);
      const eyeA = add(cylZ(r * .85, r * 1.6, 24), M.steel, g);
      const eyeB = add(cylZ(r * .85, r * 1.6, 24), M.steel, g);
      const pinA = add(cylZ(r * .35, r * 1.9, 16), M.chrome, g);
      const pinB = add(cylZ(r * .35, r * 1.9, 16), M.chrome, g);
      return {
        object: g,
        set(ax, ay, bx, by) {
          const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
          g.position.set(ax, ay, z);
          g.rotation.z = Math.atan2(dy, dx);
          const bl = Math.min(bodyLen, L * .86);
          body.scale.x = bl;
          band.position.x = bl * .16;
          rod.position.x = bl * .85;
          rod.scale.x = Math.max(.01, L - bl * .85);
          eyeB.position.x = pinB.position.x = L;
        },
      };
    }

    /* ---- model ---- */
    const L1 = 1.15, L2 = 1.0, L3 = .55, SHOULDER_Y = 1.3, TURRET_Y = .4;
    const arm = new THREE.Group();
    scene.add(arm);

    // voetplaat, waarschuwingsring, sokkel
    add(new RoundedBoxGeometry(1.75, .1, 1.75, 3, .03), M.graphite, arm, 0, .05, 0);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const b = add(new THREE.CylinderGeometry(.06, .06, .05, 6), M.steel, arm, sx * .74, .125, sz * .74);
      add(new THREE.CylinderGeometry(.075, .075, .012, 6), M.chrome, arm, sx * .74, .1, sz * .74, false);
      b.rotation.y = Math.PI / 6;
    });
    const ht = hazardTexture(THREE); ht.repeat.set(5, 5);
    const hazard = new THREE.Mesh(new THREE.RingGeometry(.6, .8, 64), new THREE.MeshStandardMaterial({ map: ht, roughness: .6, metalness: .1 }));
    hazard.rotation.x = -Math.PI / 2; hazard.position.y = .101; hazard.receiveShadow = true;
    arm.add(hazard);
    add(new THREE.CylinderGeometry(.5, .58, .3, 64), M.graphite, arm, 0, .25, 0);
    add(new THREE.CylinderGeometry(.51, .51, .035, 64), M.paint, arm, 0, .28, 0);
    add(new THREE.TorusGeometry(.5, .03, 12, 64).rotateX(Math.PI / 2), M.chrome, arm, 0, TURRET_Y, 0, false);

    // draaitafel (J1: gier)
    const turret = new THREE.Group();
    turret.position.y = TURRET_Y;
    arm.add(turret);
    add(new THREE.CylinderGeometry(.46, .46, .12, 64), M.paint, turret, 0, .06, 0);
    add(new RoundedBoxGeometry(.64, .8, .72, 4, .08), M.paint, turret, -.08, .5, 0);
    add(new RoundedBoxGeometry(.3, .5, .5, 3, .04), M.graphite, turret, -.42, .3, 0); // aandrijfkast achter
    const statusLed = add(new THREE.SphereGeometry(.025, 16, 12), M.ledGreen, turret, -.3, .72, .37, false);
    statusLed.scale.z = .5;
    joint(turret, .3, .78, { y: SHOULDER_Y - TURRET_Y });

    // onderarm (J2: schouder)
    const lower = new THREE.Group();
    lower.position.y = SHOULDER_Y - TURRET_Y;
    turret.add(lower);
    const lowerDepth = .34;
    add(armBody(L1, .56, .4, lowerDepth), M.paint, lower);
    nameplate(lower, L1 * .46, lowerDepth, .46, 'AM-HP 04', 'STANDAARD');
    // kabelgoot langs de bovenzijde
    const hz = x => THREE.MathUtils.lerp(.56, .4, x / L1) / 2 + .03 + .045;
    const hosePts = [.15, .4, .65, .9, 1.05].map(x => new THREE.Vector3(x, hz(x), .2));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hosePts), 48, .028, 10), M.rubber, lower);
    [.3, .62, .92].forEach(x => add(new RoundedBoxGeometry(.05, .08, .07, 2, .012), M.graphite, lower, x, hz(x) - .03, .2));
    // beugels voor de hydraulische cilinders
    add(new RoundedBoxGeometry(.07, .14, .3, 2, .015), M.graphite, lower, .34, .25, .315);
    add(new RoundedBoxGeometry(.07, .2, .26, 2, .015), M.graphite, lower, L1 * .5, .31, .3);
    add(new RoundedBoxGeometry(.07, .14, .22, 2, .015), M.graphite, turret, -.38, .12, .35);

    // elleboog (J3)
    const elbow = new THREE.Group();
    elbow.position.x = L1;
    lower.add(elbow);
    joint(elbow, .27, .66);
    const foreDepth = .27;
    add(armBody(L2, .38, .25, foreDepth, .025), M.paint, elbow);
    nameplate(elbow, L2 * .5, foreDepth, .32, 'J3', 'SERVO');
    add(new RoundedBoxGeometry(.07, .14, .3, 2, .015), M.graphite, elbow, .32, .2, .28);

    // pols (J5) en gereedschap (J6)
    const wrist = new THREE.Group();
    wrist.position.x = L2;
    elbow.add(wrist);
    joint(wrist, .16, .44);
    add(cylX(.13, .2, 40), M.graphite, wrist, .1, 0, 0);
    const tool = new THREE.Group(); // J6: rolt om de x-as
    tool.position.x = .2;
    wrist.add(tool);
    add(cylX(.14, .05, 40), M.steel, tool, .02, 0, 0);
    add(cylX(.1, .12, 40), M.chrome, tool, .1, 0, 0);
    const boltX = new THREE.CylinderGeometry(.02, .02, .018, 6).rotateZ(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      add(boltX, M.steel, tool, .05, Math.cos(a) * .115, Math.sin(a) * .115, false);
    }
    add(new RoundedBoxGeometry(.2, .2, .32, 3, .035), M.graphite, tool, .27, 0, 0);
    add(new THREE.BoxGeometry(.05, .04, .5), M.steel, tool, .4, 0, 0); // geleiderail
    add(new THREE.SphereGeometry(.018, 12, 10), M.ledCyan, tool, .24, .102, 0, false);
    const fingers = [-1, 1].map(s => {
      const f = new THREE.Group();
      add(new RoundedBoxGeometry(.2, .1, .05, 2, .012), M.steel, f, .1, 0, 0);
      add(new THREE.BoxGeometry(.06, .08, .02), M.rubber, f, .17, 0, -s * .033, false);
      f.position.x = .42;
      tool.add(f);
      return f;
    });

    // hydraulische cilinders (zichtbaar aan de +z-zijde)
    const cylBase = makeCylinder(.04, .85, .46);
    turret.add(cylBase.object);
    const cylElbow = makeCylinder(.035, .62, .42);
    lower.add(cylElbow.object);

    /* ---- doelmarkering ---- */
    const marker = new THREE.Group();
    marker.add(new THREE.Mesh(new THREE.TorusGeometry(.09, .006, 8, 40), new THREE.MeshBasicMaterial({ color: 0x37e1ff, transparent: true, opacity: .9 })));
    marker.add(new THREE.Mesh(new THREE.TorusGeometry(.16, .004, 8, 40), new THREE.MeshBasicMaterial({ color: 0x37e1ff, transparent: true, opacity: .35 })));
    scene.add(marker);

    /* ---- besturing ---- */
    const camDir = new THREE.Vector3(3.6, 0, 6.2).normalize(); // horizontaal, naar de camera toe
    const planeN = camDir.clone();
    const planePt = planeN.clone().multiplyScalar(.95);
    const plane = new THREE.Plane(planeN, -planeN.dot(planePt));
    const right = new THREE.Vector3(planeN.z, 0, -planeN.x);

    const ptr = { nx: 0, ny: 0, seen: -1e9, down: false };
    addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      ptr.nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      ptr.ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
      ptr.seen = performance.now();
    });
    canvas.addEventListener('pointerdown', () => { ptr.down = true; onGrab?.(); });
    addEventListener('pointerup', () => { ptr.down = false; });

    const ray = new THREE.Raycaster();
    const hit = new THREE.Vector3();
    const tgt = new THREE.Vector3(0, 2, 1);
    const q = { yaw: 0, a1: 60 * D2R, a2: -70 * D2R, a3: -20 * D2R, grip: 1, roll: 0 };
    let ready = false;

    function update(dt, t) {
      const live = performance.now() - ptr.seen < 3000;
      const goal = new THREE.Vector3();
      if (live) {
        ray.setFromCamera({ x: ptr.nx, y: ptr.ny }, camera);
        if (!ray.ray.intersectPlane(plane, hit)) hit.copy(tgt);
        goal.copy(hit);
      } else {
        const k = reduceMotion() ? 0 : 1;
        goal.copy(planePt)
          .addScaledVector(right, .9 * Math.sin(t * .5) * k - .2)
          .addScaledVector(new THREE.Vector3(0, 1, 0), 1.9 + .55 * Math.sin(t * .8 + 1) * k);
      }
      if (!ready) { tgt.copy(goal); ready = true; }
      tgt.lerp(goal, 1 - Math.exp(-dt * (live ? 9 : 3)));
      tgt.y = clamp(tgt.y, .4, 3.6);

      // inverse kinematica: gier om de y-as, daarna een vlakke 2-schakel IK
      const dx = tgt.x, dz = tgt.z, dy = tgt.y - SHOULDER_Y;
      const r = Math.hypot(dx, dz);
      const yawWant = -Math.atan2(dz, dx);
      const d = Math.hypot(r, dy) || 1;
      const th = clamp(Math.atan2(dy, r), -50 * D2R, 80 * D2R);
      const reach = L1 + L2;
      const rr = clamp(d - L3 * .8, .56 * reach, reach * .995);
      const A = Math.acos(clamp((L1 * L1 + rr * rr - L2 * L2) / (2 * L1 * rr), -1, 1));
      const s1 = th + A;
      const E = { x: L1 * Math.cos(s1), y: L1 * Math.sin(s1) };
      const P = { x: rr * Math.cos(th), y: rr * Math.sin(th) };
      const f = Math.atan2(P.y - E.y, P.x - E.x);
      const handWorld = Math.atan2(dy - P.y, r - P.x);
      const want = { yaw: yawWant, a1: s1, a2: wrap(f - s1), a3: clamp(wrap(handWorld - f), -80 * D2R, 80 * D2R) };

      const rate = { yaw: 1.7, a1: 1.5, a2: 2.1, a3: 3.4 }; // rad/s
      for (const j of ['yaw', 'a1', 'a2', 'a3']) {
        q[j] += clamp(wrap(want[j] - q[j]) * 6 * dt, -rate[j] * dt, rate[j] * dt);
      }
      const gripWant = ptr.down ? 0 : live ? .8 : .5 + .5 * Math.sin(t * 1.3);
      q.grip += (gripWant - q.grip) * (1 - Math.exp(-dt * 10));
      q.roll += ((reduceMotion() ? 0 : Math.sin(t * .7) * .6) - q.roll) * (1 - Math.exp(-dt * 3));

      // toepassen
      turret.rotation.y = q.yaw;
      lower.rotation.z = q.a1;
      elbow.rotation.z = q.a2;
      wrist.rotation.z = q.a3;
      tool.rotation.x = q.roll;
      const gap = THREE.MathUtils.lerp(.035, .13, q.grip);
      fingers[0].position.z = -gap;
      fingers[1].position.z = gap;

      // cilinders volgen de scharnierpunten (in het vlak van de arm)
      const c = Math.cos, s = Math.sin;
      const lowerY = SHOULDER_Y - TURRET_Y;
      const a1p = { x: .34 * c(q.a1) - .31 * s(q.a1), y: lowerY + .34 * s(q.a1) + .31 * c(q.a1) };
      cylBase.set(-.38, .12, a1p.x, a1p.y);
      const topA = { x: L1 * .5, y: hz(L1 * .5) + .06 };
      const bLocal = { x: .32 * c(q.a2) - .27 * s(q.a2), y: .32 * s(q.a2) + .27 * c(q.a2) };
      cylElbow.set(topA.x, topA.y, L1 + bLocal.x, bLocal.y);

      // doelmarkering
      marker.position.copy(tgt);
      marker.lookAt(tgt.clone().add(planeN));
      marker.scale.setScalar(1 + .08 * Math.sin(t * 5));
      marker.visible = live;
    }

    /* ---- camera ---- */
    const view = { az: Math.atan2(3.6, 6.2), el: .15, dist: 8, px: 0, py: 0 };
    function placeCamera() {
      const az = view.az + view.px * .14;
      const el = view.el + view.py * .05;
      camera.position.set(
        CENTER.x + Math.sin(az) * Math.cos(el) * view.dist,
        CENTER.y + Math.sin(el) * view.dist,
        CENTER.z + Math.cos(az) * Math.cos(el) * view.dist,
      );
      camera.lookAt(CENTER);
    }
    const syncSize = watchSize(canvas, renderer, (w, h) => {
      camera.aspect = w / h;
      const needH = Math.max(4.5, 4.9 / camera.aspect);
      view.dist = needH / (2 * Math.tan(camera.fov * D2R / 2));
      camera.updateProjectionMatrix();
    });

    /* ---- HUD ---- */
    const tip = new THREE.Vector3();
    let hudTick = 0;
    function updateHud() {
      if (!hud || ++hudTick % 6) return;
      tool.getWorldPosition(tip);
      tip.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(tool.getWorldQuaternion(new THREE.Quaternion())), .45);
      const deg = v => (v / D2R).toFixed(1).padStart(6, ' ') + '°';
      hud.textContent = [
        `J1 ${deg(q.yaw)}`, `J2 ${deg(q.a1 - Math.PI / 2)}`, `J3 ${deg(q.a2)}`, `J5 ${deg(q.a3)}`, `J6 ${deg(q.roll)}`,
        `TCP X ${tip.x.toFixed(3)} m`, `TCP Y ${tip.z.toFixed(3)} m`, `TCP Z ${tip.y.toFixed(3)} m`,
        `GRIP ${(q.grip * 100).toFixed(0).padStart(3, ' ')} %`,
      ].join('\n');
    }

    let last = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      if (!isActive() || document.hidden || !canvas.clientWidth) return;
      syncSize();
      view.px += (ptr.nx - view.px) * (1 - Math.exp(-dt * 2));
      view.py += (ptr.ny - view.py) * (1 - Math.exp(-dt * 2));
      placeCamera();
      camera.updateMatrixWorld(); // raycast in update() heeft de actuele camera nodig
      update(dt, now / 1000);
      renderer.render(scene, camera);
      updateHud();
    }
    requestAnimationFrame(loop);
  }

  /* ---------------------------------------------------------
     Tandwielen (24 : 12) in 3D
     --------------------------------------------------------- */
  function createGearScene(lib, canvas, opts) {
    const { THREE, RoundedBoxGeometry } = lib;
    const { isActive, reduceMotion } = opts;
    const { renderer, env } = makeRenderer(lib, canvas);
    const M = materials(THREE);

    const scene = new THREE.Scene();
    scene.environment = env;
    scene.environmentIntensity = .7;
    const camera = new THREE.PerspectiveCamera(30, 1, .1, 60);

    scene.add(new THREE.HemisphereLight(0x9fb8c9, 0x14181c, .3));
    const key = new THREE.DirectionalLight(0xfff1e0, 3);
    key.position.set(-3, 5, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 1, far: 20 });
    key.shadow.bias = -.0003;
    key.shadow.normalBias = .02;
    scene.add(key);
    const cyan = new THREE.PointLight(0x37e1ff, 14, 0, 2); cyan.position.set(3.5, -1.5, 3); scene.add(cyan);

    const MOD = .1;
    const A = { teeth: 24 }, B = { teeth: 12 };
    const dist = (A.teeth + B.teeth) * MOD / 2;
    A.x = -dist * .42; B.x = A.x + dist;

    const gearMat = new THREE.MeshStandardMaterial({ color: 0xaab4bd, metalness: 1, roughness: .3 });
    const T = .3;

    function gear(g, offset, holes) {
      const { pts, rRoot } = gearPoints(g.teeth, offset, MOD);
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      for (let i = 0; i < holes; i++) {
        const a = i * TAU / holes;
        const hole = new THREE.Path();
        hole.absarc(Math.cos(a) * rRoot * .62, Math.sin(a) * rRoot * .62, rRoot * .2, 0, TAU, true);
        shape.holes.push(hole);
      }
      const bore = new THREE.Path();
      bore.absarc(0, 0, rRoot * .13, 0, TAU, true);
      shape.holes.push(bore);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: T - .04, bevelEnabled: true, bevelThickness: .02, bevelSize: .015, bevelSegments: 3, curveSegments: 24 });
      geo.translate(0, 0, -(T - .04) / 2);
      const grp = new THREE.Group();
      grp.position.set(g.x, 0, 0);
      const m = new THREE.Mesh(geo, gearMat);
      m.castShadow = m.receiveShadow = true;
      grp.add(m);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(rRoot * .26, rRoot * .26, T + .06, 40).rotateX(Math.PI / 2), M.paint);
      hub.castShadow = true;
      grp.add(hub);
      scene.add(grp);
      // as, door beide zijden
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rRoot * .1, rRoot * .1, .9, 24).rotateX(Math.PI / 2), M.chrome);
      shaft.position.set(g.x, 0, -.1);
      shaft.castShadow = true;
      scene.add(shaft);
      return grp;
    }
    const gA = gear(A, 0, 6);
    const gB = gear(B, Math.PI / B.teeth, 4);

    // achterplaat met bouten (vangt de schaduw van de tandwielen op)
    const plate = new THREE.Mesh(new RoundedBoxGeometry(4.6, 2.8, .14, 4, .05), M.graphite);
    plate.position.z = -.38;
    plate.receiveShadow = true;
    scene.add(plate);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .05, 6).rotateX(Math.PI / 2), M.steel);
      b.position.set(sx * 2.15, sz * 1.25, -.29);
      b.castShadow = true;
      scene.add(b);
    });
    [A, B].forEach(g => { // lagerblokken
      const blk = new THREE.Mesh(new RoundedBoxGeometry(.5, .5, .12, 3, .05), M.paint);
      blk.position.set(g.x, 0, -.27);
      blk.castShadow = blk.receiveShadow = true;
      scene.add(blk);
    });

    const view = { px: 0, py: 0, dist: 9 };
    const ptr = { nx: 0, ny: 0 };
    addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      ptr.nx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1.5, 1.5);
      ptr.ny = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1.5, 1.5);
    });
    const syncSize = watchSize(canvas, renderer, (w, h) => {
      camera.aspect = w / h;
      const needW = 5.4;
      const needH = Math.max(3.2, needW / camera.aspect);
      view.dist = needH / (2 * Math.tan(camera.fov * D2R / 2));
      camera.updateProjectionMatrix();
    });

    let spin = 0;
    let last = performance.now();
    function loop(now) {
      requestAnimationFrame(loop);
      const dt = Math.min(.05, (now - last) / 1000);
      last = now;
      if (!isActive() || document.hidden || !canvas.clientWidth) return;
      syncSize();
      if (!reduceMotion()) spin += dt * TAU / 18; // A: 18 s per toer
      gA.rotation.z = spin;
      gB.rotation.z = -spin * A.teeth / B.teeth; // B draait tegengesteld, 2× zo snel
      view.px += (ptr.nx - view.px) * (1 - Math.exp(-dt * 2));
      view.py += (ptr.ny - view.py) * (1 - Math.exp(-dt * 2));
      camera.position.set(view.px * 1.2, view.py * .7 + .5, view.dist);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(loop);
  }

  window.ArmMech3D = { load, gearPoints, createArmScene, createGearScene };
})();
