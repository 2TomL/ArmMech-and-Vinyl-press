/* ==========================================================
   PRESS UNIT 04 — hydraulische vinylpers met transferarm
   Three.js-scène in "bewoonde ruimteschip"-stijl: gebruikt metaal,
   vuile verf, vochtige vloer, stoom en schaars licht.
   Klassiek script (geen module) zodat het ook via file:// werkt.
   URL-opties: ?t=17 (starttijd in cyclus) ?cam=press ?pause=1 ?q=low
   ========================================================== */
(() => {
  'use strict';

  const { rnd, rr } = window.PressTex;
  const TAU = Math.PI * 2;
  const $ = s => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const prog = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const params = new URLSearchParams(location.search);
  const lowQ = params.get('q') === 'low';
  const tick = () => new Promise(r => setTimeout(r, 24)); // laat de browser tussendoor tekenen

  // ---- afmetingen (meters) ----
  const CYCLE = 30;
  const PLATE_TOP = .93;           // bovenkant onderste persplaat
  const STAMP_TOP = .934;          // bovenkant onderste stamper
  const REC_T = .0025;             // dikte geperste plaat
  const CLOSED_Y = STAMP_TOP + REC_T; // contactvlak bovenste stamper bij gesloten pers
  const OPEN_Y = 1.56;
  const PUCK_R = .055, PUCK_H = .03, REC_R = .15;
  const PIV = 2.2;                 // draaipunt transferarm (x)
  const BOOM_Y = 1.42;
  const TIP_UP = 1.12, TIP_DOWN = CLOSED_Y;

  main().catch(fail);

  function fail(err) {
    console.error(err);
    const b = $('#boot');
    b.classList.add('is-error');
    $('#boot-msg').textContent = 'Kon de 3D-scène niet starten';
    $('#boot-detail').textContent = (err && err.message ? err.message : String(err)) +
      ' — Three.js komt van cdn.jsdelivr.net; controleer je internetverbinding en ververs de pagina.';
  }

  async function main() {
    $('#boot-msg').textContent = 'Three.js laden';
    const THREE = await import('three');
    const [{ OrbitControls }, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { ShaderPass }, { OutputPass }, { RoundedBoxGeometry }] = await Promise.all([
      import('three/addons/controls/OrbitControls.js'),
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/geometries/RoundedBoxGeometry.js'),
    ]);
    $('#boot-msg').textContent = 'Oppervlakken genereren';
    await tick();

    const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const UP = V3(0, 1, 0);

    /* ------------------------------------------------------
       Renderer, camera, nabewerking
       ------------------------------------------------------ */
    const canvas = $('#gl');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    const PR = Math.min(window.devicePixelRatio || 1, lowQ ? .75 : 1.75);
    renderer.setPixelRatio(PR);
    renderer.setSize(innerWidth, innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040506);
    scene.fog = new THREE.FogExp2(0x07090b, .048);

    const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, .05, 80);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = .06;
    controls.minDistance = 1;
    controls.maxDistance = 11;
    controls.maxPolarAngle = Math.PI / 2.02;

    const CAMS = {
      overview: { p: [4.6, 2.55, 6.7], t: [.55, 1.35, 0] },
      press: { p: [1.7, 1.75, 2.7], t: [0, 1.2, 0] },
      arm: { p: [4.7, 1.9, 3.4], t: [2.8, 1.25, 0] },
      control: { p: [-1.0, 1.55, 3.1], t: [-2.2, 1.0, .5] },
    };
    const setCam = name => { const c = CAMS[name]; camera.position.set(...c.p); controls.target.set(...c.t); controls.update(); };
    setCam(CAMS[params.get('cam')] ? params.get('cam') : 'overview');

    const FilmShader = {
      uniforms: { tDiffuse: { value: null }, time: { value: 0 }, grain: { value: .07 }, vig: { value: .95 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform float time, grain, vig; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 c = vUv - .5; float d = dot(c, c);
          vec2 off = c * d * .014;
          vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
          col *= 1. - vig * d * 1.5;
          float g = h(vUv * vec2(1920., 1080.) + time) - .5;
          col += g * grain * (.35 + col);
          gl_FragColor = vec4(col, 1.);
        }`,
    };
    const rt = new THREE.WebGLRenderTarget(innerWidth * PR, innerHeight * PR, { type: THREE.HalfFloatType, samples: lowQ ? 0 : 4 });
    const composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(PR);
    composer.setSize(innerWidth, innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .5, .6, .92);
    composer.addPass(bloom);
    const film = new ShaderPass(FilmShader);
    composer.addPass(film);
    composer.addPass(new OutputPass());

    addEventListener('resize', () => {
      renderer.setSize(innerWidth, innerHeight, false);
      composer.setSize(innerWidth, innerHeight);
      bloom.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    });

    /* ------------------------------------------------------
       Omgevingskaart: donkere hal met een paar felle lichtbronnen,
       zodat gepolijst metaal de lampen weerspiegelt
       ------------------------------------------------------ */
    {
      const env = new THREE.Scene();
      env.add(new THREE.Mesh(new THREE.BoxGeometry(30, 14, 30), new THREE.MeshBasicMaterial({ color: 0x0a0d10, side: THREE.BackSide })));
      const glow = (w, h, x, y, z, rgb, k) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(rgb).multiplyScalar(k), side: THREE.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 1.5, 0); env.add(m);
      };
      glow(9, .5, 0, 6.8, 1, 0xd6efe6, 9);     // koud tl-licht boven
      glow(9, .5, 0, 6.8, -3, 0xd6efe6, 6);
      glow(.6, 3, -8, 3, 1, 0xff8a2a, 7);       // amber waarschuwingspaneel links
      glow(.6, 2, 8, 2.5, -2, 0x4cd8ff, 5);     // koel accent rechts
      glow(5, 1, 2, 4, 10, 0xfff0dd, 3);        // zwak licht van voren
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(env, .03).texture;
      scene.environmentIntensity = .85;
      pm.dispose();
    }

    /* ------------------------------------------------------
       Textures + materialen
       ------------------------------------------------------ */
    const T = window.PressTex.create(THREE);
    const std = (set, o = {}) => new THREE.MeshStandardMaterial({
      map: set.map, roughnessMap: set.rough, bumpMap: set.bump, bumpScale: o.bump ?? .6,
      metalness: o.metal ?? .8, roughness: o.rough ?? 1, color: o.color ?? 0xffffff, envMapIntensity: o.env ?? 1,
    });
    const emissive = (color, em, k) => new THREE.MeshStandardMaterial({ color, emissive: em, emissiveIntensity: k, roughness: .4 });
    const M = {
      gun: std(T.gun, { metal: .85 }),
      gunDark: std(T.gun, { metal: .8, color: 0x8c9096 }),
      pol: std(T.pol, { metal: 1, bump: .12 }),
      chrome: std(T.pol, { metal: 1, bump: .05, color: 0xffffff, rough: .6 }),
      brass: std(T.pol, { metal: 1, bump: .1, color: 0xd9a95c, rough: 1.3 }),
      copper: std(T.pol, { metal: 1, bump: .1, color: 0xd78a5e, rough: 1.2 }),
      bolt: new THREE.MeshStandardMaterial({ color: 0x9fa3a7, metalness: 1, roughness: .42 }),
      paint: std(T.paint, { metal: .22, bump: 1.1 }),
      paintDark: std(T.paint, { metal: .25, bump: 1.1, color: 0x6c7068 }),
      yellow: std(T.paint, { metal: .15, bump: 1, color: 0xe0a812 }),
      red: std(T.paint, { metal: .15, bump: 1, color: 0xb0281c }),
      blueHose: new THREE.MeshStandardMaterial({ map: T.hose, color: 0x5d83b5, roughness: .6, metalness: .2 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x0e0f11, roughness: .88, metalness: 0 }),
      hose: new THREE.MeshStandardMaterial({ map: T.hose, color: 0xbfc4c8, roughness: .7, metalness: .3 }),
      floor: new THREE.MeshStandardMaterial({ map: T.floor.map, roughnessMap: T.floor.rough, bumpMap: T.floor.bump, bumpScale: 2, metalness: .65, roughness: 1 }),
      puddle: new THREE.MeshStandardMaterial({ color: 0x020304, roughness: .03, metalness: 0, transparent: true, opacity: .92 }),
      hazard: new THREE.MeshStandardMaterial({ map: T.hazard, roughness: .7, metalness: .1 }),
      belt: new THREE.MeshStandardMaterial({ map: T.belt, roughness: .8, metalness: 0 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .02, metalness: 0, transparent: true, opacity: .1, clearcoat: 1, depthWrite: false }),
      puck: new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: .5, metalness: 0 }),
      nickel: new THREE.MeshStandardMaterial({ map: T.nickel.map, roughnessMap: T.nickel.rough, bumpMap: T.nickel.bump, bumpScale: .5, metalness: 1, roughness: .8, color: 0xe6eaee }),
      vinyl: new THREE.MeshPhysicalMaterial({ map: T.vinyl.map, roughnessMap: T.vinyl.rough, bumpMap: T.vinyl.bump, bumpScale: 1.4, color: 0xffffff, roughness: 1, metalness: .1, clearcoat: .5, clearcoatRoughness: .25, iridescence: .25, iridescenceIOR: 1.6 }),
      vinylSide: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .4 }),
      label: new THREE.MeshStandardMaterial({ map: T.label, roughness: .8, metalness: 0 }),
      needle: new THREE.MeshStandardMaterial({ color: 0xc8261c, roughness: .5 }),
      screen: new THREE.MeshBasicMaterial({ map: T.monitor.tex, toneMapped: false, color: new THREE.Color(1.35, 1.35, 1.35) }),
    };

    /* ------------------------------------------------------
       Geometrie- en bouwhulpjes
       ------------------------------------------------------ */
    // uv's vanuit de wereldmaat (tegel = 1 m), zodat krassen overal even groot zijn
    function triUV(geo, tile = 1) {
      const p = geo.attributes.position, n = geo.attributes.normal;
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2));
      const uv = geo.attributes.uv, ox = rnd(), oy = rnd();
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
        let u, v;
        if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
        uv.setXY(i, u / tile + ox, v / tile + oy);
      }
      uv.needsUpdate = true;
      return geo;
    }
    const BOX = (w, h, d, r = .006) => {
      const rad = Math.min(r, Math.min(w, h, d) / 2 - .0004);
      return triUV(rad > .0012 ? new RoundedBoxGeometry(w, h, d, 2, rad) : new THREE.BoxGeometry(w, h, d));
    };
    const CYL = (rt, rb, h, seg = 32) => triUV(new THREE.CylinderGeometry(rt, rb, h, seg));
    const CYLX = (r, h, seg = 32) => triUV(new THREE.CylinderGeometry(r, r, h, seg).rotateZ(Math.PI / 2));
    const CYLZ = (r, h, seg = 32) => triUV(new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2));
    const LATHE = (pts, seg = 40) => triUV(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg));
    const TORUS = (R, r, seg = 40) => triUV(new THREE.TorusGeometry(R, r, 10, seg));

    const add = (geo, mat, parent, x = 0, y = 0, z = 0, o = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = o.cast ?? true;
      m.receiveShadow = o.recv ?? true;
      parent.add(m);
      return m;
    };
    const group = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    const inst = (geo, mat, mats, parent, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, mat, mats.length);
      mats.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.instanceMatrix.needsUpdate = true;
      m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    const MX = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
      new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz));

    // bouten en moeren: één instanced mesh per groep
    const HEAD = new THREE.CylinderGeometry(.0105, .0105, .0075, 6).translate(0, .0055, 0);
    const WASH = new THREE.CylinderGeometry(.0165, .0165, .0025, 16).translate(0, .00125, 0);
    class Bolts {
      constructor(parent, mat = M.bolt) { this.parent = parent; this.mat = mat; this.list = []; }
      add(x, y, z, nx, ny, nz, s = 1) { this.list.push([x, y, z, nx, ny, nz, s]); }
      ring(cx, cy, cz, nx, ny, nz, R, n, s = 1, ph = 0) {
        const N = V3(nx, ny, nz).normalize();
        const a = Math.abs(N.y) < .9 ? V3(0, 1, 0) : V3(1, 0, 0);
        const u = a.clone().cross(N).normalize(), v = N.clone().cross(u);
        for (let i = 0; i < n; i++) {
          const t = ph + i * TAU / n, c = Math.cos(t) * R, d = Math.sin(t) * R;
          this.add(cx + u.x * c + v.x * d, cy + u.y * c + v.y * d, cz + u.z * c + v.z * d, N.x, N.y, N.z, s);
        }
      }
      build() {
        const n = this.list.length;
        if (!n) return;
        const heads = new THREE.InstancedMesh(HEAD, this.mat, n), wash = new THREE.InstancedMesh(WASH, this.mat, n);
        const q = new THREE.Quaternion(), m = new THREE.Matrix4();
        this.list.forEach(([x, y, z, nx, ny, nz, s], i) => {
          q.setFromUnitVectors(UP, V3(nx, ny, nz).normalize());
          q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, rnd() * TAU)); // iedere bout anders gedraaid
          m.compose(V3(x, y, z), q, V3(s, s, s));
          heads.setMatrixAt(i, m); wash.setMatrixAt(i, m);
        });
        for (const im of [heads, wash]) { im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; this.parent.add(im); }
      }
    }
    const allBolts = [];
    const bolts = parent => { const b = new Bolts(parent); allBolts.push(b); return b; };

    // dynamische slang die tussen een vast en een bewegend punt hangt
    class DynHose {
      constructor(mat, r, segs = 28) {
        this.r = r; this.segs = segs;
        this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
        this.mesh.castShadow = true; this.mesh.frustumCulled = false;
        scene.add(this.mesh);
      }
      set(pts) {
        const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .5), this.segs, this.r, 8, false);
        this.mesh.geometry.dispose();
        this.mesh.geometry = g;
      }
    }

    const plateMat = (lines, o) => new THREE.MeshStandardMaterial({ map: T.plate(lines, o), roughness: .5, metalness: .45 });
    const plate = (parent, x, y, z, ry, w, h, lines, o) => {
      const m = add(new THREE.PlaneGeometry(w, h), plateMat(lines, { w: 512, h: Math.round(512 * h / w), ...o }), parent, x, y, z, { cast: false });
      m.rotation.y = ry;
      return m;
    };

    function gauge(parent, x, y, z, ry, { r = .06, max = 2000, majors = 10, minors = 2, red = 1600, unit = 'PSI', name = 'PRESS' } = {}) {
      const g = group(parent, x, y, z); g.rotation.y = ry;
      add(CYLZ(r + .008, .034, 36), M.pol, g, 0, 0, .017);
      add(TORUS(r + .006, .006, 48), M.chrome, g, 0, 0, .036, { cast: false });
      add(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ map: T.gauge(max, majors, minors, red, unit, name), roughness: .55 }), g, 0, 0, .0345, { cast: false });
      const needle = group(g, 0, 0, .0365);
      add(BOX(.005, r * .86, .0015, 0), M.needle, needle, 0, r * .3, 0, { cast: false });
      add(CYLZ(.007, .004, 12), M.pol, needle, 0, 0, .001, { cast: false });
      add(new THREE.CircleGeometry(r, 48), M.glass, g, 0, 0, .039, { cast: false });
      return { group: g, set: f => { needle.rotation.z = lerp(135, -135, clamp(f, 0, 1)) * Math.PI / 180; } };
    }

    function valve(parent, x, y, z, { ry = 0, r = .07 } = {}) {
      const g = group(parent, x, y, z); g.rotation.y = ry;
      add(CYLX(.04, .16, 24), M.brass, g, 0, 0, 0);
      add(CYLX(.052, .02, 6), M.brass, g, -.08, 0, 0);
      add(CYLX(.052, .02, 6), M.brass, g, .08, 0, 0);
      add(CYL(.03, .03, .07, 20), M.gunDark, g, 0, .07, 0);
      add(CYL(.008, .008, .09, 12), M.chrome, g, 0, .13, 0);
      const wheel = group(g, 0, .17, 0);
      add(new THREE.TorusGeometry(r, .009, 8, 36).rotateX(Math.PI / 2), M.red, wheel);
      add(BOX(r * 2, .01, .012, .003), M.red, wheel);
      add(BOX(.012, .01, r * 2, .003), M.red, wheel);
      add(CYL(.016, .016, .026, 12), M.red, wheel);
      add(CYL(.011, .011, .012, 6), M.bolt, wheel, 0, .018, 0);
      return g;
    }

    // rechte buis met flenzen en boutringen; hoeken krijgen een bol
    function pipeSeg(parent, b, a, c, r, mat = M.gunDark, flanges = true) {
      const A = V3(...a), C = V3(...c), d = C.clone().sub(A), L = d.length();
      d.normalize();
      const m = add(CYL(r, r, L, 24), mat, parent);
      m.position.copy(A).add(C).multiplyScalar(.5);
      m.quaternion.setFromUnitVectors(UP, d);
      if (flanges) {
        [[A, -1], [C, 1]].forEach(([P, s]) => {
          const f = add(CYL(r * 1.7, r * 1.7, .022, 28), M.gun, parent);
          f.position.copy(P).addScaledVector(d, -s * .011);
          f.quaternion.copy(m.quaternion);
          b.ring(P.x, P.y, P.z, d.x * s, d.y * s, d.z * s, r * 1.38, 6, .9);
        });
      }
      return m;
    }
    function pipeRun(parent, b, pts, r, mat, flanges = true) {
      for (let i = 0; i < pts.length - 1; i++) pipeSeg(parent, b, pts[i], pts[i + 1], r, mat, flanges);
      for (let i = 1; i < pts.length - 1; i++) add(new THREE.SphereGeometry(r * 1.06, 18, 12), mat, parent, ...pts[i]);
    }
    function clamp3(parent, b, x, y, z, r, axis = 'x') { // buisbeugel met twee bouten
      const g = group(parent, x, y, z);
      if (axis === 'x') g.rotation.z = Math.PI / 2; else if (axis === 'z') g.rotation.x = Math.PI / 2;
      add(CYL(r * 1.3, r * 1.3, .03, 24), M.gunDark, g);
      add(BOX(r * 3.2, .03, .05, .004), M.gunDark, g, 0, 0, 0);
      return g;
    }
    function ferrule(parent, p, dir, r) {
      const m = add(CYL(r * 1.35, r * 1.35, .06, 14), M.brass, parent, p[0], p[1], p[2]);
      m.quaternion.setFromUnitVectors(UP, V3(...dir).normalize());
      const n = add(CYL(r * 1.7, r * 1.7, .018, 6), M.brass, parent, p[0], p[1], p[2]);
      n.quaternion.copy(m.quaternion);
    }

    function lamp(parent, x, y, z, mat, r = .016, rot = [0, 0, 0]) {
      const g = group(parent, x, y, z); g.rotation.set(...rot);
      add(CYL(r * 1.25, r * 1.25, .008, 16), M.gun, g, 0, .004, 0, { cast: false });
      add(new THREE.SphereGeometry(r, 16, 10, 0, TAU, 0, Math.PI / 2), mat, g, 0, .008, 0, { cast: false });
      return g;
    }

    /* ------------------------------------------------------
       Verlichting
       ------------------------------------------------------ */
    scene.add(new THREE.AmbientLight(0x1a2229, .5));
    const spot = (color, i, dist, ang, pen, pos, tgt, shadow = 2048) => {
      const s = new THREE.SpotLight(color, i, dist, ang, pen, 2);
      s.position.set(...pos); s.target.position.set(...tgt);
      s.castShadow = shadow > 0;
      if (shadow) { s.shadow.mapSize.set(lowQ ? 1024 : shadow, lowQ ? 1024 : shadow); s.shadow.bias = -.00018; s.shadow.normalBias = .02; s.shadow.radius = 3; }
      scene.add(s, s.target);
      return s;
    };
    const key = spot(0xd4ece2, 340, 18, .62, .8, [.9, 5.4, 1.9], [.3, .9, 0]);
    const key2 = spot(0xe4eef6, 150, 16, .7, .85, [-2.3, 4.6, 2.6], [-1.6, .8, .2], 1024);
    const key3 = spot(0xcfe0ea, 120, 16, .7, .85, [3.2, 4.6, 1.2], [3.2, .8, 0], 1024);
    const crtGlow = new THREE.PointLight(0x8dffb4, 5, 4, 2); scene.add(crtGlow);
    const wallA = new THREE.PointLight(0xff8a2a, 14, 7, 2); wallA.position.set(-3.4, 2.4, -2.9); scene.add(wallA);
    const wallB = new THREE.PointLight(0x4cd8ff, 8, 7, 2); wallB.position.set(4.6, 2.2, -2.8); scene.add(wallB);
    const underGlow = new THREE.PointLight(0xffa24a, 6, 3.2, 2); scene.add(underGlow); // gloed uit de pers

    // zichtbare lichtbundels
    function lightCone(light, color, k) {
      const len = light.position.distanceTo(light.target.position) * 1.15, rad = Math.tan(light.angle) * len;
      // punt in de lamp, basis in de richting van het doel (+z na rotatie)
      const geo = new THREE.ConeGeometry(rad, len, 48, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2);
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, len: { value: len } },
        vertexShader: 'uniform float len; varying vec3 vN; varying vec3 vV; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vA = 1. - clamp(position.z / len, 0., 1.); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 vN; varying vec3 vV; varying float vA; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2); gl_FragColor = vec4(c, f * k * (.2 + .8 * vA)); }',
      });
      const cone = new THREE.Mesh(geo, mat);
      cone.position.copy(light.position); cone.lookAt(light.target.position);
      cone.renderOrder = 5;
      scene.add(cone);
    }
    // vA gebruikt de lokale z (0 bij de punt, -len bij de basis na rotatie → we normaliseren via len hieronder)
    lightCone(key, 0xbfe8d8, .075);
    lightCone(key2, 0xcfe4f4, .05);

    /* ------------------------------------------------------
       De ruimte: vloer, wand, plafond, leidingwerk
       ------------------------------------------------------ */
    const flicker = {};
    {
      const room = group(scene);
      const B = bolts(room);
      add(triUV(new THREE.PlaneGeometry(44, 44).rotateX(-Math.PI / 2)), M.floor, room, 0, 0, 0, { cast: false });
      [[.9, 1.1, .5], [-1.4, 1.8, .32], [2.9, -.9, .4], [.3, -1.8, .55], [-.7, .55, .24], [1.9, 2.0, .3]].forEach(([x, z, r]) =>
        add(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), M.puddle, room, x, .004, z, { cast: false, recv: false }));

      // gele veiligheidslijnen rond de pers en de armzone
      const line = (w, d, x, z) => add(BOX(w, .004, d, 0), M.yellow, room, x, .003, z, { cast: false });
      line(3.6, .07, 0, 1.5); line(3.6, .07, 0, -1.5); line(.07, 3.07, -1.8, 0); line(.07, 3.07, 1.8, 0);
      add(new THREE.RingGeometry(2.45, 2.52, 96, 1, Math.PI * .65, Math.PI * .7).rotateX(-Math.PI / 2), M.yellow, room, PIV, .004, 0, { cast: false });
      add(BOX(2.6, .05, .3, .008), M.gun, room, 0, .025, 1.95); // kabelgootdeksel
      for (let i = -5; i <= 5; i++) { B.add(i * .24, .05, 1.95 - .11, 0, 1, 0, 1); B.add(i * .24, .05, 1.95 + .11, 0, 1, 0, 1); }

      // achterwand: gevlekte beige panelen met klinknagels
      for (let i = -6; i <= 6; i++) {
        const x = i * 1.2;
        add(BOX(1.17, 1.5, .14, .01), M.paint, room, x, .75, -3.45);
        add(BOX(1.17, 1.5, .14, .01), M.paintDark, room, x, 2.28, -3.45);
        add(BOX(1.17, .9, .14, .01), M.paint, room, x, 3.78, -3.45);
        [.1, 1.4].forEach(y => [-.5, .5].forEach(dx => B.add(x + dx, y, -3.37, 0, 0, 1, .9)));
        [.1, 1.4].forEach(y => [-.5, .5].forEach(dx => B.add(x + dx, 1.6 + y, -3.37, 0, 0, 1, .9)));
        if (i % 3 === 0) plate(room, x, 1.0, -3.375, 0, .36, .14, [`PNL ${40 + i + 6}-${i % 2 ? 'A' : 'B'}`, 'SERVICE ONLY'], { stripe: false });
      }
      // rondlopend rubberen beschermprofiel en horizontale buizen
      add(BOX(15, .09, .12, .02), M.rubber, room, 0, 1.52, -3.34);
      [[.5, .08], [.7, .06], [.9, .05]].forEach(([y, r]) => {
        pipeSeg(room, B, [-7.2, y, -3.2], [7.2, y, -3.2], r, M.gunDark, false);
        for (let x = -7; x <= 7; x += 1.2) { add(BOX(.09, r * 2.8, .07, .006), M.gun, room, x, y, -3.25); B.add(x, y + r * 1.4, -3.215, 0, 0, 1, .8); }
        for (let x = -7.2; x <= 7.2; x += 2.4) { add(CYLX(r * 1.5, .04, 24), M.gun, room, x, y, -3.2); B.ring(x + .02, y, -3.2, 1, 0, 0, r * 1.25, 6, .8); }
      });
      // brede bovenleiding en ventilatiekanaal
      pipeSeg(room, B, [-7.2, 3.15, -3.15], [7.2, 3.15, -3.15], .14, M.paint, false);
      for (let x = -7.2; x <= 7.2; x += 2.4) { add(CYLX(.2, .06, 32), M.gun, room, x, 3.15, -3.15); B.ring(x + .03, 3.15, -3.15, 1, 0, 0, .17, 10, 1); }
      add(BOX(15, .44, .4, .02), M.paintDark, room, 0, 4.1, -3.1);
      for (let x = -7; x < 7; x += .3) add(BOX(.012, .4, .02, 0), M.gun, room, x, 4.1, -2.89);
      // verticale stijgleidingen met kleppen
      [[-3.7, .1], [1.55, .08], [-.7, .07], [5, .09]].forEach(([x, r], k) => {
        pipeSeg(room, B, [x, .1, -3.05], [x, 4.4, -3.05], r, k % 2 ? M.copper : M.gunDark, false);
        for (let y = .6; y < 4.4; y += 1.0) { add(CYL(r * 1.55, r * 1.55, .04, 24), M.gun, room, x, y, -3.05); B.ring(x, y + .022, -3.05, 0, 1, 0, r * 1.3, 6, .8); }
        valve(room, x, 1.3 + k * .15, -2.9, { ry: 0, r: .06 });
      });
      // kabelbundels langs de muur
      for (let k = 0; k < 6; k++) {
        const pts = [V3(-6, 1.95 + k * .03, -3.25), V3(-3, 2.1 + k * .02, -3.2), V3(0, 1.9 + k * .03, -3.25), V3(3, 2.08 + k * .02, -3.2), V3(6, 1.95 + k * .03, -3.25)];
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, .016 + (k % 3) * .004, 8), M.rubber, room);
      }
      // bulkhead-luik achter de pers
      {
        const h = group(room, -1.5, 1.45, -3.34);
        add(TORUS(.62, .07, 64), M.paintDark, h);
        add(CYLZ(.6, .05, 64), M.gun, h, 0, 0, -.02);
        add(TORUS(.5, .025, 48), M.chrome, h, 0, 0, .03);
        for (let i = 0; i < 8; i++) { const a = i * TAU / 8; add(BOX(.05, .22, .05, .01), M.gunDark, h, Math.cos(a) * .36, Math.sin(a) * .36, .04).rotation.z = a - Math.PI / 2; }
        add(CYLZ(.09, .07, 24), M.red, h, 0, 0, .06);
        B.ring(-1.5, 1.45, -3.27, 0, 0, 1, .66, 16, 1.3);
        plate(h, 0, -.78, .06, 0, .5, .14, ['HATCH 07', 'AUTH ONLY'], {});
      }
      // plafond: balken en kabelgoot
      for (let x = -6; x <= 6; x += 1.5) add(BOX(.2, .34, 9, .01), M.paintDark, room, x, 4.55, -.5);
      add(BOX(14, .06, .5, .01), M.gun, room, 0, 4.36, 1.2);
      for (let x = -6; x <= 6; x += .22) add(BOX(.02, .06, .5, 0), M.gun, room, x, 4.36, 1.2);
      // tl-armaturen boven de pers en de besturing
      [[.9, 4.4, 1.9, 1.5], [-2.3, 4.4, 2.6, 1.0], [3.2, 4.4, 1.2, 1.0]].forEach(([x, y, z, w], i) => {
        add(BOX(w, .09, .28, .01), M.gun, room, x, y, z);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, w * .9, 12).rotateZ(Math.PI / 2), emissive(0xdff5ec, 0xcdf2e4, 3.2));
        tube.position.set(x, y - .06, z); room.add(tube);
        add(BOX(w, .02, .3, .004), M.gunDark, room, x, y - .1, z);
        if (i === 1) flicker.tube = tube;
      });
      // brandblusser, waarschuwingsborden, noodkast
      {
        const e = group(room, 4.2, 1.1, -3.2);
        add(CYL(.07, .07, .4, 24), M.red, e); add(CYL(.035, .045, .08, 16), M.chrome, e, 0, .24, 0);
        add(BOX(.14, .03, .05, .01), M.red, e, 0, .27, .05);
        add(BOX(.22, .55, .03, .005), M.gun, e, 0, 0, -.06);
        const hose = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(.04, .22, .02), V3(.14, .15, .08), V3(.12, -.1, .08), V3(.04, -.16, .05)]), 24, .012, 8), M.rubber, e);
        plate(room, 4.2, 1.7, -3.37, 0, .4, .22, ['CAUTION', 'STEAM / HOT', 'SURFACE >140C'], { accent: '#ffcc00' });
        plate(room, 2.6, 1.55, -3.37, 0, .34, .2, ['ATMOS', 'CTRL-2', 'NOMINAL'], { accent: '#4cd8ff' });
        plate(room, -4.4, 1.7, -3.37, 0, .4, .22, ['DANGER', 'CRUSH ZONE', 'KEEP CLEAR'], { accent: '#ff4a3d' });
      }
    }

    /* ------------------------------------------------------
       DE PERS
       ------------------------------------------------------ */
    const press = group(scene);
    const PB = bolts(press);
    const R = {}; // verwijzingen voor de animatie

    // onderstel
    add(BOX(1.62, .06, 1.26, .012), M.gun, press, 0, .03, 0);
    add(BOX(1.5, .7, 1.14, .02), M.paint, press, 0, .41, 0);
    add(BOX(1.56, .02, 1.2, .008), M.pol, press, 0, .77, 0);
    add(BOX(.84, .03, .72, .006), M.gunDark, press, 0, .795, 0);
    add(BOX(1.52, .045, .006, 0), M.hazard, press, 0, .1, .574, { cast: false });
    add(BOX(.006, .045, 1.16, 0), M.hazard, press, .754, .1, 0, { cast: false });
    add(BOX(.006, .045, 1.16, 0), M.hazard, press, -.754, .1, 0, { cast: false });
    // ankerbouten in de vloer
    [[-.74, -.58], [-.74, .58], [.74, -.58], [.74, .58], [0, .6], [0, -.6]].forEach(([x, z]) => {
      add(BOX(.12, .008, .12, .002), M.gun, press, x * 1.03, .064, z * 1.03);
      PB.add(x * 1.03, .068, z * 1.03, 0, 1, 0, 2.6);
    });
    // serviceluiken met schroeven, handgrepen en ventilatiesleuven
    [[-.52, .43], [.52, .43]].forEach(([x, y], i) => {
      add(BOX(.42, .5, .014, .004), M.paintDark, press, x, y, .576);
      [[-.19, -.23], [.19, -.23], [-.19, .23], [.19, .23]].forEach(([dx, dy]) => PB.add(x + dx, y + dy, .584, 0, 0, 1, .9));
      add(CYLX(.008, .1, 12), M.chrome, press, x + (i ? -.12 : .12), y, .612);
      add(CYLZ(.008, .04, 12), M.chrome, press, x + (i ? -.17 : .17), y, .595);
      add(CYLZ(.008, .04, 12), M.chrome, press, x + (i ? -.07 : .07), y, .595);
      if (i === 0) for (let k = 0; k < 9; k++) add(BOX(.26, .01, .012, .002), M.gun, press, x, y - .16 + k * .035, .585, { cast: false });
    });
    plate(press, .52, .65, .59, 0, .3, .11, ['HYD UNIT', 'MAX 2000 PSI'], {});
    plate(press, -.52, .22, .59, 0, .3, .11, ['AM PRESS-04', 'SN 0044-117'], { accent: '#d8d4c0' });
    // instrumentenbord midden: twee meters, een klep, labels
    add(BOX(.5, .36, .03, .005), M.gunDark, press, 0, .43, .585);
    R.gPress = gauge(press, -.12, .47, .6, 0, { r: .07, max: 2000, majors: 10, minors: 2, red: 1700, unit: 'PSI', name: 'RAM PRESSURE' });
    R.gTemp = gauge(press, .12, .47, .6, 0, { r: .07, max: 200, majors: 10, minors: 2, red: 160, unit: '°C', name: 'PLATEN TEMP' });
    valve(press, 0, .3, .62, { ry: 0, r: .045 });
    for (let k = 0; k < 4; k++) {
      lamp(press, -.18 + k * .12, .38, .6, [emissive(0x101010, 0x43ff8f, 0), emissive(0x101010, 0xffb020, 0), emissive(0x101010, 0xff4a3d, 0), emissive(0x101010, 0x4cd8ff, 0)][k], .012, [Math.PI / 2, 0, 0]);
    }
    R.lampReady = null;
    [[-.23, .36], [.23, .36], [-.23, .5], [.23, .5]].forEach(([x, y]) => PB.add(x, y + .0, .6, 0, 0, 1, .8));
    // hijsogen en kantbeschermers
    [[-.7, -.55], [.7, -.55], [-.7, .55], [.7, .55]].forEach(([x, z]) => {
      add(TORUS(.035, .009, 20).rotateX(Math.PI / 2), M.gun, press, x, .796, z);
      add(CYL(.012, .012, .02, 12), M.bolt, press, x, .78, z);
    });

    // onderste persplaat met stamper
    add(BOX(.76, .12, .66, .012), M.gun, press, 0, .87, 0);
    add(BOX(.72, .002, .62, 0), M.pol, press, 0, .931, 0);
    add(CYL(.165, .165, .002, 80), M.nickel, press, 0, .933, 0);
    add(CYL(.052, .052, .0022, 40), M.pol, press, 0, .9342, 0);              // labelmatrijs
    add(CYL(.004, .004, .012, 12), M.chrome, press, 0, .94, 0);              // spindel
    PB.ring(0, .9318, 0, 0, 1, 0, .3, 8, .8);
    PB.ring(0, .9318, 0, 0, 1, 0, .26, 8, .8, Math.PI / 8);
    // stoompoorten op de voorzijde van de onderste plaat
    [-.22, 0, .22].forEach((x, i) => {
      add(CYLZ(.02, .06, 18), M.brass, press, x, .85, .36);
      add(CYLZ(.03, .016, 6), M.brass, press, x, .85, .395);
      PB.add(x, .85, .405, 0, 0, 1, .8);
      add(new THREE.SphereGeometry(.026, 14, 10), M.brass, press, x, .85, .335);
    });
    // thermokoppel in de zijkant van de onderste plaat
    add(CYLX(.008, .12, 12), M.pol, press, .4, .87, .1);
    add(CYLX(.016, .03, 12), M.brass, press, .465, .87, .1);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(.48, .87, .1), V3(.56, .86, .13), V3(.6, .8, .2), V3(.62, .55, .3), V3(.62, .2, .5)]), 30, .007, 8), M.rubber, press);
    plate(press, -.384, .87, .0, -Math.PI / 2, .24, .08, ['PLATEN 1', 'MAX 160C'], { stripe: false });
    plate(press, .384, .87, -.15, Math.PI / 2, .24, .08, ['PLATEN 1', 'STEAM IN'], { stripe: false });

    // vier gepolijste kolommen met bussen, moeren en splitpennen
    const cols = [[-.43, -.36], [.43, -.36], [-.43, .36], [.43, .36]];
    cols.forEach(([x, z]) => {
      add(CYL(.038, .038, 1.64, 40), M.pol, press, x, 1.6, z);
      add(CYL(.056, .056, .025, 28), M.gun, press, x, .812, z);
      // onderste vaste lug
      add(BOX(.17, .12, .17, .01), M.gun, press, x, .87, z);
      add(CYL(.062, .062, .13, 28), M.brass, press, x, .87, z);
      add(CYL(.074, .074, .012, 28), M.brass, press, x, .932, z);
      PB.ring(x, .939, z, 0, 1, 0, .058, 6, .75);
      add(LATHE([[.045, 0], [.05, .012], [.045, .026], [.05, .04], [.045, .054], [.05, .068], [.045, .08]], 24), M.rubber, press, x, .94, z); // stofhoes
      // moeren boven de bovenste dwarsbalk
      add(CYL(.085, .085, .008, 28), M.chrome, press, x, 2.424, z);
      add(CYL(.072, .072, .05, 6), M.bolt, press, x, 2.453, z);
      add(CYL(.052, .052, .012, 6), M.bolt, press, x, 2.484, z);
      add(CYLX(.0045, .1, 8), M.bolt, press, x, 2.453, z);
      add(TORUS(.011, .0028, 12), M.bolt, press, x + .052, 2.453, z);
      // bovenste vergrendelring onder de balk
      add(CYL(.062, .062, .03, 24), M.gun, press, x, 2.085, z);
    });

    // bovenste dwarsbalk
    add(BOX(1.16, .32, .98, .02), M.paint, press, 0, 2.26, 0);
    add(BOX(1.1, .02, .92, .006), M.gunDark, press, 0, 2.43, 0);
    PB.ring(0, 2.442, 0, 0, 1, 0, .26, 14, 1);
    [[-.5, -.4], [.5, -.4], [-.5, .4], [.5, .4]].forEach(([x, z]) => PB.add(x, 2.442, z, 0, 1, 0, 1.2));
    add(BOX(1.1, .05, .006, 0), M.hazard, press, 0, 2.2, .492, { cast: false });
    plate(press, .38, 2.28, .496, 0, .3, .1, ['MAX 120 TON', 'AM-HP 04'], {});
    // hydraulische cilinder bovenop
    add(LATHE([[0, 0], [.25, 0], [.25, .035], [.21, .045], [.21, .1], [.225, .105], [.225, .13], [.21, .135], [.21, .33], [.225, .335], [.225, .36], [.21, .365], [.21, .44], [.23, .45], [.2, .52], [0, .52]], 56), M.gunDark, press, 0, 2.44, 0);
    PB.ring(0, 2.481, 0, 0, 1, 0, .225, 12, 1.2);
    // poorten, hydraulische slangaansluitingen en positiesensor
    [[.0, 2.62, .21, 0], [.0, 2.82, -.21, Math.PI]].forEach(([x, y, z, ry]) => {
      add(CYLZ(.03, .12, 20), M.brass, press, x, y, z + Math.sign(z) * .06);
      add(CYLZ(.045, .02, 6), M.brass, press, x, y, z + Math.sign(z) * .13);
    });
    add(CYL(.02, .02, .55, 14), M.chrome, press, .27, 2.74, .05);
    add(BOX(.07, .09, .07, .01), M.gun, press, .27, 3.05, .05);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(.27, 3.1, .05), V3(.3, 3.2, .0), V3(.4, 3.1, -.2), V3(.5, 2.6, -.35), V3(.55, 2.2, -.45)]), 30, .008, 8), M.rubber, press);
    add(CYL(.018, .018, .06, 12), M.red, press, -.25, 2.98, .12);   // ontluchtingsschroef
    add(CYL(.015, .02, .07, 6), M.brass, press, .0, 2.975, 0);
    plate(press, -.226, 2.7, .1, -Math.PI / 2, .3, .1, ['RAM 04', '1580 PSI NOM'], { stripe: false });

    // bewegend deel: bovenste plaat met stamper
    const upper = group(scene, 0, OPEN_Y, 0);
    const UB = bolts(upper);
    add(CYL(.165, .165, .002, 80), M.nickel, upper, 0, .001, 0);
    add(CYL(.052, .052, .0022, 40), M.pol, upper, 0, -.0001, 0);
    add(BOX(.76, .12, .66, .012), M.gun, upper, 0, .062, 0);
    add(BOX(.8, .03, .7, .008), M.gunDark, upper, 0, .137, 0);
    add(BOX(.72, .006, .62, 0), M.pol, upper, 0, .153, 0);
    add(CYL(.09, .09, .045, 36), M.paintDark, upper, 0, .1735, 0);
    UB.ring(0, .196, 0, 0, 1, 0, .065, 6, 1);
    cols.forEach(([x, z]) => {
      add(BOX(.17, .15, .17, .01), M.gun, upper, x, .076, z);
      add(CYL(.062, .062, .17, 28), M.brass, upper, x, .076, z);
      add(CYL(.074, .074, .012, 28), M.brass, upper, x, .16, z);
      add(CYL(.074, .074, .012, 28), M.brass, upper, x, -.008, z);
      UB.ring(x, .168, z, 0, 1, 0, .058, 6, .75);
      add(LATHE([[0, 0], [.014, 0], [.014, .012], [.009, .016], [.009, .028], [.016, .034], [0, .036]], 12), M.brass, upper, x + .08, .1, z * .93); // smeernippel
    });
    // stoompoorten + thermokoppel + belastingcel
    [-.22, 0, .22].forEach(x => {
      add(CYLZ(.02, .06, 18), M.brass, upper, x, .07, -.36);
      add(CYLZ(.03, .016, 6), M.brass, upper, x, .07, -.395);
    });
    add(CYLX(.016, .03, 12), M.brass, upper, -.395, .06, -.15);
    add(CYLZ(.018, .03, 12), M.copper, upper, 0, .22, 0);
    add(CYLX(.008, .12, 12), M.pol, upper, -.43, .06, -.05);
    plate(upper, 0, .06, .332, 0, .26, .08, ['PLATEN 2', 'STEAM / COOL'], { stripe: false });

    // zuiger: gepolijst staal, schaalt mee met de plaat
    R.rod = add(CYL(.06, .06, 1, 40), M.pol, scene, 0, 1.6, 0);
    R.boot = add(LATHE(Array.from({ length: 14 }, (_, i) => [.082 + (i % 2 ? 0 : .014), i * .02]), 32), M.rubber, scene, 0, 1.82, 0);
    add(CYL(.1, .1, .02, 32), M.gun, press, 0, 2.1, 0);

    // stoomtoevoer: stijgleiding met kleppen en manometer links-achter
    {
      const x = -.68, z = -.5;
      const risers = [[x, .78, z], [x, 2.35, z]];
      pipeSeg(press, PB, risers[0], risers[1], .035, M.copper, true);
      [1.0, 1.75].forEach(y => {
        pipeSeg(press, PB, [x, y, z], [x + .24, y, z + .1], .026, M.copper, true);
        add(new THREE.SphereGeometry(.045, 16, 12), M.copper, press, x, y, z);
        valve(press, x + .2, y + .0, z + .09, { ry: .4, r: .045 });
      });
      pipeSeg(press, PB, [x, 1.0, z], [-.4, 1.0, -.45], .026, M.copper, false);
      pipeSeg(press, PB, [-.4, 1.0, -.45], [-.4, .86, -.36], .022, M.copper, false);
      add(CYL(.07, .07, .24, 24), M.gunDark, press, x - .07, 1.3, z - .1);      // condenspot
      PB.ring(x - .07, 1.43, z - .1, 0, 1, 0, .055, 6, .8);
      gauge(press, x - .08, 1.55, z - .1, .3, { r: .045, max: 200, majors: 10, minors: 2, red: 160, unit: 'BAR', name: 'STEAM' });
      add(CYL(.018, .018, .12, 12), M.brass, press, x - .06, 1.45, z - .1);
      // bevestiging aan de achterkant
      [.9, 1.5, 2.1].forEach(y => { add(BOX(.12, .04, .12, .006), M.gun, press, x, y, z - .05); add(BOX(.06, .1, .03, .004), M.gunDark, press, x, y, z - .13); });
      add(BOX(.04, 1.5, .02, 0), M.gun, press, x, 1.5, -.7);
      // veiligheidsklep bovenaan
      add(LATHE([[.02, 0], [.03, .03], [.03, .08], [.045, .1], [.045, .14], [.02, .16], [.02, .26], [.035, .27], [0, .3]], 20), M.red, press, x, 2.36, z);
      R.steamTop = V3(x, 2.66, z);
      R.hoseTee = V3(x + .02, 1.75, z + .1);
    }
    R.steamHose = new DynHose(M.hose, .022);
    R.tcCable = new DynHose(M.rubber, .008, 22);
    R.steamHose2 = new DynHose(M.hose, .02);

    // hydraulische hoofdslangen vanaf de pomp naar de cilinder
    {
      const mk = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', .4), 80, r, 10), mat, scene);
      mk([V3(1.18, .95, -.95), V3(1.1, 1.6, -.9), V3(.95, 2.3, -.7), V3(.55, 2.7, -.35), V3(.12, 2.66, .1), V3(.02, 2.65, .24)], .024, M.hose);
      mk([V3(1.26, .95, -.95), V3(1.18, 1.5, -.8), V3(.8, 2.4, -.55), V3(.35, 3.0, -.3), V3(.05, 2.9, -.3), V3(.0, 2.84, -.24)], .02, M.blueHose);
      [[1.1, 1.6, -.9], [.95, 2.3, -.7], [.55, 2.7, -.35]].forEach(([x, y, z]) => { add(BOX(.06, .05, .06, .008), M.gunDark, scene, x, y, z); });
      ferrule(scene, [.02, 2.65, .22], [0, 0, 1], .024);
      ferrule(scene, [1.18, .95, -.95], [0, -1, 0], .024);
    }

    // hydraulisch aggregaat (rechts-achter, buiten de armbaan)
    {
      const h = group(scene, 1.25, 0, -1.0), HB = bolts(h);
      add(BOX(1.0, .08, .8, .01), M.gun, h, 0, .04, 0);
      add(BOX(.9, .55, .7, .015), M.paint, h, 0, .36, 0);
      add(BOX(.92, .03, .72, .006), M.gun, h, 0, .645, 0);
      [-.4, .4].forEach(x => [-.3, .3].forEach(z => HB.add(x, .662, z, 0, 1, 0, 1.2)));
      // elektromotor met koelribben
      const motor = add(LATHE([[.0, -.2], [.13, -.2], [.13, -.16], [.16, -.15], ...Array.from({ length: 14 }, (_, i) => [i % 2 ? .165 : .15, -.12 + i * .02]), [.14, .18], [.12, .2], [0, .2]], 36), M.gunDark, h, -.18, .78, 0);
      motor.rotation.z = Math.PI / 2;
      add(BOX(.1, .08, .1, .01), M.gun, h, -.18, .93, 0);
      add(CYLZ(.03, .08, 14), M.brass, h, -.18, .98, 0);
      add(CYLX(.03, .1, 16), M.chrome, h, .02, .78, 0);
      // filter en peilglas
      add(CYL(.06, .06, .3, 24), M.gunDark, h, .26, .82, .1);
      add(CYL(.065, .065, .02, 24), M.gun, h, .26, .97, .1);
      add(CYL(.02, .02, .22, 12), M.glass, h, .38, .75, .33);
      add(BOX(.06, .26, .03, .004), M.gun, h, .38, .75, .35);
      add(CYL(.012, .012, .2, 10), M.copper, h, .38, .75, .33);
      add(CYLZ(.04, .03, 16), M.gun, h, -.2, .36, .36);
      plate(h, .1, .36, .355, 0, .36, .14, ['HYD PWR UNIT', 'OIL ISO VG46'], {});
      gauge(h, .26, .55, .36, 0, { r: .045, max: 2000, majors: 10, minors: 2, red: 1700, unit: 'PSI', name: 'SYS' });
      pipeRun(h, HB, [[.26, .99, .1], [.26, 1.12, .1], [.12, 1.12, -.1]], .02, M.gunDark);
      valve(h, .26, 1.12, .1, { r: .04 });
    }

    /* ------------------------------------------------------
       MATRIJS-/PUKINVOER (links van de pers)
       ------------------------------------------------------ */
    const feeder = group(scene), FB = bolts(feeder);
    add(BOX(1.04, .035, .34, .006), M.gun, feeder, -.88, .9165, 0);                // tafel (bovenkant .934)
    add(BOX(1.04, .02, .34, .004), M.pol, feeder, -.88, .934 - .01, 0);
    [-.07, .07].forEach(z => { add(BOX(1.0, .02, .01, .003), M.pol, feeder, -.88, .944, z); });   // geleiderails
    [-.17, .17].forEach(z => { add(BOX(1.04, .03, .012, .003), M.gunDark, feeder, -.88, .95, z); }); // zijkanten
    [[-1.3, -.12], [-1.3, .12], [-.5, -.12], [-.5, .12]].forEach(([x, z]) => {
      add(BOX(.06, .9, .06, .006), M.gun, feeder, x, .45, z);
      add(BOX(.12, .02, .12, .004), M.gun, feeder, x, .01, z);
      FB.add(x - .035, .01, z - .035, 0, 1, 0, 1.4); FB.add(x + .035, .01, z + .035, 0, 1, 0, 1.4);
    });
    add(BOX(.8, .03, .05, .004), M.gunDark, feeder, -.9, .45, -.12);
    add(BOX(.8, .03, .05, .004), M.gunDark, feeder, -.9, .45, .12);
    add(BOX(.04, .24, .05, .004), M.gunDark, feeder, -.5, .7, -.12);
    // magazijn met doorzichtige buis en bovenhuis
    // glazen buis zichtbaar tot net boven de derde puk; daarboven een dichte laadkop (daar verschijnt de volgende puk onzichtbaar)
    add(CYL(.066, .066, .115, 32), M.glass, feeder, -.9, 1.0125, 0, { cast: false });
    add(TORUS(.07, .01, 36).rotateX(Math.PI / 2), M.brass, feeder, -.9, .955, 0);
    add(TORUS(.07, .01, 36).rotateX(Math.PI / 2), M.brass, feeder, -.9, 1.07, 0);
    add(CYL(.072, .072, .33, 32), M.paint, feeder, -.9, 1.235, 0);
    add(CYL(.085, .085, .03, 32), M.gun, feeder, -.9, 1.415, 0);
    [-.058, .058].forEach(z => add(CYL(.007, .007, .115, 10), M.chrome, feeder, -.9, 1.0125, z * 1.2));
    add(BOX(.05, .8, .05, .006), M.gun, feeder, -.9, 1.0, -.2);
    add(BOX(.05, .04, .15, .004), M.gun, feeder, -.9, 1.235, -.13);
    add(BOX(.05, .04, .15, .004), M.gun, feeder, -.9, .985, -.13);
    FB.ring(-.9, 1.431, 0, 0, 1, 0, .065, 6, .8);
    plate(feeder, -.9, 1.235, .0725, 0, .1, .1, ['PUK', 'FEED'], { stripe: false });
    // puk-stapel: de onderste is de actieve puk
    R.pucks = [];
    for (let i = 0; i < 4; i++) { R.pucks.push(add(CYL(PUCK_R, PUCK_R, PUCK_H, 32), M.puck, scene, -.9, .949 + PUCK_H * (i + 1), 0)); }
    R.puck = add(CYL(PUCK_R, PUCK_R, PUCK_H, 40), M.puck, scene, -.9, .949, 0);
    // pneumatische duwer met trekankers, kussenschroeven en slangen
    const pushX = -1.62;
    add(BOX(.07, .08, .1, .006), M.gun, feeder, pushX - .02, .975, 0);
    add(BOX(.08, .09, .1, .006), M.gunDark, feeder, pushX + .34, .975, 0);
    add(CYLX(.035, .34, 28), M.pol, feeder, pushX + .17, .975, 0);
    [[-.035, -.035], [.035, -.035], [-.035, .035], [.035, .035]].forEach(([dy, dz]) => add(CYLX(.005, .4, 8), M.chrome, feeder, pushX + .17, .975 + dy, dz));
    add(CYLZ(.012, .03, 10), M.brass, feeder, pushX + .0, 1.02, 0);
    add(CYLZ(.012, .03, 10), M.brass, feeder, pushX + .34, 1.02, 0);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(pushX, 1.03, .02), V3(pushX - .1, 1.2, .1), V3(pushX - .3, 1.15, .3), V3(pushX - .3, .9, .45)]), 24, .007, 8), M.blueHose, feeder);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(pushX + .34, 1.03, .02), V3(pushX + .3, 1.28, .12), V3(pushX - .1, 1.3, .35), V3(pushX - .3, .95, .48)]), 24, .007, 8), M.blueHose, feeder);
    add(BOX(.16, .09, .11, .008), M.gun, feeder, pushX - .3, .87, .47);
    for (let k = 0; k < 3; k++) { add(BOX(.04, .08, .08, .005), M.gunDark, feeder, pushX - .38 + k * .05, .96, .48); lamp(feeder, pushX - .38 + k * .05, 1.0, .48, emissive(0x101010, k === 1 ? 0xffb020 : 0x43ff8f, 1.8), .008); }
    R.pushRod = add(CYLX(.012, 1, 16), M.chrome, scene, 0, .975, 0);
    R.pushPlate = add(BOX(.02, .036, .11, .003), M.pol, scene, 0, .952, 0);
    R.pushBase = pushX + .34;
    plate(feeder, pushX + .17, 1.025 + .0, .037, 0, .2, .05, ['PN-CYL 32x400'], { stripe: false });

    /* ------------------------------------------------------
       TRANSFERARM (rechts): draaiende open vakwerkarm op kolom
       ------------------------------------------------------ */
    const arm = group(scene, PIV, 0, 0), AB = bolts(arm);
    add(BOX(1.0, .04, 1.0, .01), M.gun, arm, 0, .02, 0);
    [[-.42, -.42], [.42, -.42], [-.42, .42], [.42, .42], [0, -.44], [0, .44], [-.44, 0], [.44, 0]].forEach(([x, z]) => AB.add(x, .04, z, 0, 1, 0, 2.6));
    add(CYL(.3, .34, .14, 48), M.paint, arm, 0, .11, 0);
    add(CYL(.21, .21, .88, 48), M.paint, arm, 0, .6, 0);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const g = add(BOX(.05, .26, .16, .008), M.paint, arm, Math.cos(a) * .22, .3, Math.sin(a) * .22); g.rotation.y = -a; }
    AB.ring(0, .185, 0, 0, 1, 0, .26, 12, 1.5);
    add(CYL(.27, .27, .05, 48), M.gun, arm, 0, 1.045, 0);
    add(TORUS(.25, .018, 48).rotateX(Math.PI / 2), M.chrome, arm, 0, 1.075, 0);
    AB.ring(0, 1.07, 0, 0, 1, 0, .235, 20, .9);
    plate(arm, 0, .68, .212, 0, .24, .1, ['ARM T-01', 'RTZ DRIVE'], {});
    add(BOX(.14, .22, .08, .008), M.gunDark, arm, .22, .5, .17).rotation.y = .5;

    const yaw = group(arm, 0, BOOM_Y, 0);
    add(BOX(.6, .28, .56, .02), M.paint, yaw, 0, -.2, 0);                 // draaikop
    add(BOX(.62, .06, .58, .01), M.gun, yaw, 0, -.34, 0);
    const YB = bolts(yaw);
    // giermotor met reductor
    add(CYL(.09, .09, .24, 28), M.gunDark, yaw, -.22, -.3, .34);
    add(CYL(.12, .12, .1, 28), M.gun, yaw, -.22, -.14, .34);
    add(BOX(.1, .1, .1, .01), M.gun, yaw, -.22, -.36, .34);
    for (let i = 0; i < 6; i++) add(BOX(.19, .006, .008, 0), M.gun, yaw, -.22, -.42 + i * .035, .34);
    // huis om het uitschuifbare vakwerk
    add(BOX(.66, .2, .34, .015), M.paint, yaw, .12, 0, 0);
    add(BOX(.68, .035, .36, .008), M.gunDark, yaw, .12, .115, 0);
    add(BOX(.68, .035, .36, .008), M.gunDark, yaw, .12, -.115, 0);
    [-.18, .02, .22, .42].forEach(x => [-1, 1].forEach(s => {
      add(CYLZ(.02, .03, 14), M.chrome, yaw, x, .0, s * .19);
      YB.add(x, .0, s * .205, 0, 0, s, .8);
    }));
    // tandheugel-aandrijving (rondsel onder het huis)
    R.pinion = group(yaw, .4, -.135, 0);
    add(CYLZ(.034, .05, 18), M.gunDark, R.pinion);
    inst(new THREE.BoxGeometry(.012, .016, .05), M.gun, Array.from({ length: 16 }, (_, i) => MX(Math.cos(i * TAU / 16) * .04, Math.sin(i * TAU / 16) * .04, 0, 0, 0, i * TAU / 16)), R.pinion);
    add(CYLZ(.012, .09, 10), M.chrome, yaw, .4, -.135, 0);
    add(BOX(.1, .06, .02, .005), M.gun, yaw, .4, -.135, .07);
    add(BOX(.1, .06, .02, .005), M.gun, yaw, .4, -.135, -.07);
    add(BOX(.04, .06, .15, .005), M.gun, yaw, .46, -.1, 0);

    // schuifdeel: vakwerk, tandheugel, wagen met pen en zuignappen
    const slide = group(yaw, 0, 0, 0);
    const SB = bolts(slide), LEN = 1.9;
    [[-.1, -.06], [.1, -.06], [-.1, .06], [.1, .06]].forEach(([z, y]) => add(CYLX(.0125, LEN, 14), M.paintDark, slide, LEN / 2, y, z));
    const posts = [], ties = [], teeth = [], diagMats = [];
    const nP = 12;
    for (let i = 0; i <= nP; i++) {
      const x = .03 + i * (LEN - .06) / nP;
      [-.1, .1].forEach(z => posts.push(MX(x, 0, z)));
      [-.06, .06].forEach(y => ties.push(MX(x, y, 0)));
    }
    // diagonalen: afwisselend omhoog en omlaag, lengte via schaal
    for (let i = 0; i < nP; i++) {
      const x0 = .03 + i * (LEN - .06) / nP, x1 = .03 + (i + 1) * (LEN - .06) / nP, up = i % 2 === 0;
      const len = Math.hypot(x1 - x0, .12), ang = Math.atan2(up ? .12 : -.12, x1 - x0);
      [-.1, .1].forEach(z => diagMats.push(MX((x0 + x1) / 2, 0, z, 0, 0, ang - Math.PI / 2, 1, len, 1)));
    }
    inst(new THREE.BoxGeometry(.016, .12, .016), M.paintDark, posts, slide);
    inst(new THREE.CylinderGeometry(.006, .006, 1, 8), M.gunDark, diagMats, slide);
    inst(new THREE.CylinderGeometry(.007, .007, .2, 8).rotateX(Math.PI / 2), M.gunDark, ties, slide);
    for (let x = .05; x < LEN - .05; x += .016) teeth.push(MX(x, -.1, 0));
    inst(new THREE.BoxGeometry(.008, .012, .026), M.gun, teeth, slide);
    add(BOX(LEN, .014, .034, .002), M.gun, slide, LEN / 2, -.085, 0);
    for (let x = .1; x < LEN; x += .3) { SB.add(x, .06, .1 + .0, 0, 1, 0, .8); SB.add(x, .06, -.1, 0, 1, 0, .8); }
    [-.125, .125].forEach(z => add(CYLX(.008, LEN - .1, 10), M.pol, slide, LEN / 2, 0, z));
    add(BOX(.03, .16, .26, .006), M.gunDark, slide, .015, 0, 0);
    // wagen met kolompen
    const head = group(slide, 1.78, 0, 0), HDB = bolts(head);
    add(BOX(.2, .14, .3, .015), M.paint, head, 0, 0, 0);
    add(BOX(.22, .02, .32, .006), M.gunDark, head, 0, .08, 0);
    add(BOX(.22, .02, .32, .006), M.gunDark, head, 0, -.08, 0);
    [-.07, .07].forEach(x => [-.125, .125].forEach(z => add(CYLZ(.02, .03, 14), M.chrome, head, x, 0, z * 1.25)));
    add(CYL(.045, .045, .15, 28), M.gunDark, head, 0, -.135, 0);
    add(CYL(.05, .05, .015, 28), M.gun, head, 0, -.205, 0);
    HDB.ring(0, -.2, 0, 0, -1, 0, .037, 6, .7);
    add(CYL(.018, .018, .09, 12), M.brass, head, .06, -.02, .17).rotation.x = Math.PI / 2;
    plate(head, 0, 0, .152, 0, .16, .08, ['HEAD', 'VAC-3'], { stripe: false });
    R.quillRod = add(CYL(.024, .024, .36, 24), M.chrome, head);
    // zuigkop: plaat met drie balgzuignappen en vacuümverdeler
    R.tip = group(head, 0, -.3, 0);
    add(CYL(.1, .1, .018, 40), M.gun, R.tip, 0, .047, 0);
    add(CYL(.045, .045, .03, 24), M.paintDark, R.tip, 0, .071, 0);
    [0, 1, 2].forEach(i => {
      const a = i * TAU / 3 + .5, x = Math.cos(a) * .068, z = Math.sin(a) * .068;
      add(LATHE([[.006, 0], [.026, 0], [.02, .008], [.026, .016], [.02, .024], [.016, .034], [.0, .034]], 20), M.rubber, R.tip, x, 0, z);
      add(CYL(.008, .008, .02, 10), M.brass, R.tip, x, .042, z);
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(x, .05, z), V3(x * .6, .08, z * .6), V3(0, .085, 0)]), 12, .005, 6), M.blueHose, R.tip);
    });
    R.vacLamp = lamp(head, .0, .095, .0, emissive(0x101010, 0x4cd8ff, 0), .012);
    R.vacLampMat = R.vacLamp.children[1].material;
    // kabelrups van de draaikop naar de wagen
    R.armHose = new DynHose(M.hose, .016, 28);
    R.armHose2 = new DynHose(M.rubber, .01, 28);

    // transportband rechts (hier verdwijnt de plaat uit beeld)
    const conv = group(scene, 5.1, 0, 0), CB = bolts(conv);
    add(BOX(3.0, .1, .5, .01), M.gun, conv, 0, .86, 0);
    add(BOX(3.0, .02, .06, .004), M.pol, conv, 0, .93, -.27);
    add(BOX(3.0, .02, .06, .004), M.pol, conv, 0, .93, .27);
    const beltTex = T.belt.clone();
    beltTex.repeat.set(2.98 / .32, .42 / .32); beltTex.needsUpdate = true;
    R.belt = add(new THREE.BoxGeometry(2.98, .01, .42), new THREE.MeshStandardMaterial({ map: beltTex, roughness: .8, metalness: 0 }), conv, 0, .925, 0);
    [[-1.4, -.2], [-1.4, .2], [1.4, -.2], [1.4, .2], [0, -.2], [0, .2]].forEach(([x, z]) => {
      add(BOX(.07, .86, .07, .006), M.gun, conv, x, .43, z);
      add(BOX(.14, .02, .14, .004), M.gun, conv, x, .01, z);
      CB.add(x - .03, .02, z - .03, 0, 1, 0, 1.3); CB.add(x + .03, .02, z + .03, 0, 1, 0, 1.3);
    });
    [-1.5, 1.5].forEach(x => add(CYLZ(.06, .46, 24), M.pol, conv, x, .915, 0));
    add(BOX(.3, .3, .3, .01), M.paint, conv, -1.62, .65, .45);   // aandrijfmotor
    add(CYLX(.07, .2, 24), M.gunDark, conv, -1.62, .65, .65);
    plate(conv, -1.62, .75, .6, 0, .3, .1, ['CONV C-02', '0.9 M/S'], {});
    R.beltTex = beltTex;
    // zichtbaar ontvangststation (hier legt de arm de plaat neer)
    add(CYL(.17, .17, .006, 40), M.pol, conv, -.7, .936, 0);
    plate(conv, -.7, .95, .27, 0, .2, .05, ['DROP ZONE'], { stripe: false });

    /* ------------------------------------------------------
       BESTURINGSKAST met monitor en schakelaars (links)
       ------------------------------------------------------ */
    const cab = group(scene, -2.45, 0, .55); cab.rotation.y = .75;
    const CAB = bolts(cab);
    add(BOX(.96, .07, .68, .01), M.gun, cab, 0, .035, 0);
    add(BOX(.9, .95, .62, .018), M.paint, cab, 0, .545, 0);
    add(BOX(.9, .03, .66, .008), M.gunDark, cab, 0, 1.03, 0);
    // deurnaden, handgrepen, scharnieren, sleutelslot
    add(BOX(.006, .85, .008, 0), M.rubber, cab, 0, .5, .312, { cast: false });
    [-.22, .22].forEach(x => { add(CYLX(.01, .08, 12), M.chrome, cab, x * .5, .5, .335); });
    [.2, .8].forEach(y => [-.45, .45].forEach(x => { add(CYL(.012, .012, .09, 12), M.gun, cab, x, y, .31).rotation.x = Math.PI / 2; }));
    [[-.4, .14], [.4, .14], [-.4, .85], [.4, .85]].forEach(([x, y]) => CAB.add(x, y, .313, 0, 0, 1, 1));
    for (let k = 0; k < 8; k++) add(BOX(.012, .26, .012, .002), M.gun, cab, .451, .45 + .0, -.2 + k * .05, { cast: false }).rotation.z = 0;
    // schuine bedieningsconsole
    const con = group(cab, 0, 1.06, .2); con.rotation.x = .5;
    add(BOX(.88, .03, .38, .008), M.gunDark, con, 0, 0, 0);
    plate(con, 0, .0165, -.12, 0, .7, .09, ['AM PRESS-04 CONTROL', 'CYCLE AUTO · STEAM · HYD · ARM'], { stripe: true }).rotation.x = -Math.PI / 2;
    // tuimelschakelaars
    for (let k = 0; k < 6; k++) {
      const x = -.34 + k * .1, on = k % 3 !== 1;
      add(CYL(.016, .02, .012, 16), M.chrome, con, x, .02, .02);
      add(CYL(.0135, .0135, .012, 6), M.bolt, con, x, .03, .02);
      const lever = add(CYL(.0045, .0045, .045, 8), M.chrome, con, x, .052, .02 + (on ? -.01 : .01));
      lever.rotation.x = on ? .35 : -.35;
      add(new THREE.SphereGeometry(.008, 10, 8), M.chrome, con, x, .072, .02 + (on ? -.018 : .018));
      add(BOX(.04, .002, .014, 0), M.gun, con, x, .0175, .065, { cast: false });
    }
    // drukknoppen, noodstop, sleutelschakelaar, signaallampen
    const btn = [0xc8261c, 0x2a8c3a, 0xd9a210, 0x1f5fb0];
    btn.forEach((c, k) => {
      const x = -.34 + k * .085;
      add(CYL(.026, .026, .012, 20), M.gun, con, x, .02, -.06);
      add(CYL(.019, .019, .018, 20), new THREE.MeshStandardMaterial({ color: c, roughness: .4, metalness: .1, emissive: c, emissiveIntensity: .25 }), con, x, .032, -.06);
    });
    add(CYL(.052, .052, .014, 28), M.yellow, con, .36, .021, -.04);
    R.estop = add(CYL(.036, .03, .036, 28), new THREE.MeshStandardMaterial({ color: 0xc8261c, roughness: .35, metalness: .1 }), con, .36, .046, -.04);
    add(CYL(.012, .012, .022, 12), M.gun, con, .36, .028, -.04);
    add(CYL(.026, .026, .014, 20), M.gun, con, .27, .02, .06);
    add(BOX(.008, .028, .006, .001), M.brass, con, .27, .04, .06);
    R.cLamps = [0x43ff8f, 0xffb020, 0xff4a3d, 0x4cd8ff, 0x43ff8f].map((c, k) => {
      const mat = emissive(0x101010, c, .0); lamp(con, .13 + k * .036, .0, .1, mat, .011).position.y = .015; return mat;
    });
    // monitor met bol scherm
    const mon = group(cab, 0, 1.045, -.02); mon.rotation.x = -.06;
    add(BOX(.64, .52, .52, .02), M.paintDark, mon, 0, .26, -.02);
    add(BOX(.56, .46, .06, .02), M.gun, mon, 0, .26, .26);
    const scrGeo = new THREE.PlaneGeometry(.46, .345, 24, 18);
    const sp = scrGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i); sp.setZ(i, (.5 - (x * x + y * y) * 1.4) * .04); }
    scrGeo.computeVertexNormals();
    add(scrGeo, M.screen, mon, 0, .27, .295, { cast: false });
    const gl = add(scrGeo.clone(), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .04, metalness: 0, transparent: true, opacity: .1, clearcoat: 1, depthWrite: false }), mon, 0, .27, .298, { cast: false });
    add(BOX(.5, .02, .03, .004), M.gunDark, mon, 0, .02, .275);
    for (let k = 0; k < 12; k++) add(BOX(.5, .006, .008, 0), M.rubber, mon, 0, .52, -.12 + k * .02, { cast: false });
    plate(mon, .21, .02, .31, 0, .12, .035, ['MON-1'], { stripe: false, accent: '#d8d4c0' });
    lamp(mon, -.25, .02, .31, emissive(0x101010, 0x43ff8f, 2.2), .007, [Math.PI / 2, 0, 0]);
    crtGlow.position.set(-2.1, 1.35, 1.05);
    // zijpaneel met ventilator en kabeldoorvoeren, kabels naar de pers
    const fan = group(cab, .456, .6, 0); fan.rotation.y = Math.PI / 2;
    add(CYLZ(.13, .02, 36), M.gun, fan);
    add(TORUS(.12, .01, 36), M.chrome, fan, 0, 0, .012);
    for (let i = 0; i < 4; i++) { const b = add(BOX(.2, .02, .005, .002), M.rubber, fan, 0, 0, .008); b.rotation.z = i * Math.PI / 4; }
    CAB.ring(.457, .6, 0, 1, 0, 0, .15, 8, 1);
    gauge(cab, -.25, .74, .312, 0, { r: .05, max: 2000, majors: 10, minors: 2, red: 1700, unit: 'PSI', name: 'RAM' });
    gauge(cab, .0, .74, .312, 0, { r: .05, max: 200, majors: 10, minors: 2, red: 160, unit: '°C', name: 'PLATEN' });
    R.cabNeedleP = gauge(cab, .25, .74, .312, 0, { r: .05, max: 100, majors: 10, minors: 2, red: 80, unit: '%', name: 'CYCLE' });
    plate(cab, 0, .56, .313, 0, .4, .12, ['AM-CTRL 04', 'EXT 480V 3PH', 'DO NOT OPEN LIVE'], { stripe: false });
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(.1, .06, .3), V3(.5, .02, .8), V3(1.3, .012, 1.2), V3(2.0, .012, 1.0), V3(2.3, .5, .6), V3(2.4, .8, .62)]), 80, .03, 10), M.rubber, cab);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-.2, .06, .3), V3(.3, .02, 1.0), V3(1.2, .012, 1.35), V3(2.1, .012, 1.15)]), 80, .018, 10), M.rubber, cab);

    // montage-details: alle bouten bouwen
    allBolts.forEach(b => b.build());

    /* ------------------------------------------------------
       Deeltjes: stoom, stof
       ------------------------------------------------------ */
    const puffs = [];
    for (let i = 0; i < 90; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.smoke, color: 0x9aa6aa, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s);
      puffs.push({ s, life: 1, max: 1, v: V3(), size: .2, peak: .4, grow: 3 });
    }
    let puffI = 0;
    function steam(x, y, z, n, o = {}) {
      for (let k = 0; k < n; k++) {
        const p = puffs[puffI++ % puffs.length];
        p.life = 0; p.max = (o.life ?? 2.2) * rr(.7, 1.2); p.size = (o.size ?? .16) * rr(.7, 1.3); p.peak = (o.peak ?? .32) * rr(.6, 1);
        p.grow = o.grow ?? 3.2;
        p.s.position.set(x + rr(-1, 1) * (o.spread ?? .05), y + rr(-1, 1) * (o.spread ?? .05), z + rr(-1, 1) * (o.spread ?? .05));
        p.v.set((o.vx ?? 0) + rr(-.12, .12), (o.vy ?? .35) + rr(-.08, .1), (o.vz ?? 0) + rr(-.12, .12));
        p.s.material.rotation = rnd() * TAU; p.s.visible = true;
      }
    }
    function updatePuffs(dt) {
      for (const p of puffs) {
        if (!p.s.visible) continue;
        p.life += dt;
        const k = p.life / p.max;
        if (k >= 1) { p.s.visible = false; continue; }
        p.s.position.addScaledVector(p.v, dt);
        p.v.multiplyScalar(1 - dt * .7); p.v.y += dt * .12;
        p.s.scale.setScalar(p.size * (1 + k * p.grow));
        p.s.material.opacity = p.peak * (k < .12 ? k / .12 : 1 - (k - .12) / .88);
      }
    }
    const dust = (() => {
      const n = 420, pos = new Float32Array(n * 3), vel = [];
      for (let i = 0; i < n; i++) { pos.set([rr(-3.5, 5.5), rr(.2, 3.8), rr(-2.8, 3.2)], i * 3); vel.push([rr(-.015, .015), rr(-.006, .018), rr(-.015, .015)]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .022, map: T.dot, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xaecbc6 }));
      pts.frustumCulled = false; scene.add(pts);
      return { pos, vel, g, n };
    })();
    const leaks = [ // lekkende flenzen en pakkingen: constante dunne stoomsliertjes
      { p: V3(-.68 + .24, 1.75, -.4), vx: .05, vy: .35, vz: .1, t: 0, rate: .22 },
      { p: V3(-3.7, 2.3, -2.9), vx: 0, vy: .25, vz: .2, t: 0, rate: .3 },
      { p: V3(1.55, .9, -2.95), vx: .1, vy: .2, vz: .25, t: 0, rate: .35 },
    ];

    /* ------------------------------------------------------
       Record (puck → plaat)
       ------------------------------------------------------ */
    const rec = group(scene);
    add(new THREE.CylinderGeometry(REC_R, REC_R, REC_T, 96), [M.vinylSide, M.vinyl, M.vinylSide], rec, 0, 0, 0, { recv: true });
    add(new THREE.CircleGeometry(.05, 48).rotateX(-Math.PI / 2), M.label, rec, 0, REC_T / 2 + .0002, 0, { cast: false });
    add(new THREE.CircleGeometry(.0035, 16).rotateX(-Math.PI / 2), M.rubber, rec, 0, REC_T / 2 + .0004, 0, { cast: false });
    rec.visible = false;

    /* ------------------------------------------------------
       Tijdlijn van één cyclus (30 s)
       ------------------------------------------------------ */
    function pose(t) {
      const p = {};
      p.puckX = ease(prog(t, .3, 1.6));                             // de puk blijft in het midden liggen...
      p.pushExt = ease(prog(t, .3, 1.6)) - ease(prog(t, 1.9, 2.6)); // ...terwijl de duwer terugtrekt
      p.stack = ease(prog(t, .9, 1.3));
      const close = ease(prog(t, 2.8, 5.5)), open = ease(prog(t, 12.5, 15.3));
      p.platen = t < 12.5 ? lerp(OPEN_Y, CLOSED_Y, close) : lerp(CLOSED_Y, OPEN_Y, open);
      p.psi = ease(prog(t, 5.2, 5.7)) * (1580 + 22 * Math.sin(t * 7)) * (1 - ease(prog(t, 12.4, 12.9)));
      if (t < 2.8) p.temp = 38;
      else if (t < 5.6) p.temp = lerp(38, 60, prog(t, 2.8, 5.6));
      else if (t < 8.6) p.temp = lerp(60, 146, ease(prog(t, 5.6, 8.6)));
      else if (t < 12.4) p.temp = lerp(146, 62, ease(prog(t, 8.6, 12.4)));
      else p.temp = lerp(62, 38, prog(t, 12.4, 30));
      // arm: gier (π = geparkeerd rechts, 0 = boven de pers), reikwijdte, pen, vacuüm
      const swingIn = ease(prog(t, 14.5, 16.5)), swingOut = ease(prog(t, 22, 24.5));
      p.theta = Math.PI * (1 - swingIn + swingOut);
      p.r = .7 + 1.5 * (ease(prog(t, 16.5, 18)) - ease(prog(t, 20.6, 22)) + ease(prog(t, 24.5, 26)) - ease(prog(t, 28.5, 29.5)));
      p.quill = ease(prog(t, 18, 19)) - ease(prog(t, 19.6, 20.6)) + ease(prog(t, 26, 27)) - ease(prog(t, 27.5, 28.5));
      p.vac = ease(prog(t, 19, 19.6)) - ease(prog(t, 27, 27.5));
      p.heat = t >= 5.6 && t < 8.6;
      p.state = t < 2.8 ? 'PUK INVOEREN' : t < 5.5 ? 'PERS SLUIT' : t < 8.6 ? 'VERWARMEN' : t < 12.5 ? 'KOELEN · HOUDEN' : t < 15.3 ? 'PERS OPENT'
        : t < 18 ? 'ARM NAAR PERS' : t < 20.6 ? 'PLAAT PAKKEN' : t < 24.5 ? 'TRANSPORT' : t < 28.5 ? 'PLAAT AFGEVEN' : 'ARM TERUG';
      return p;
    }

    /* ------------------------------------------------------
       Geluid (gesynthetiseerd, standaard uit)
       ------------------------------------------------------ */
    const audio = (() => {
      let ctx = null, master = null, on = false, hyd = null, srv = null, buf = null;
      const noise = () => {
        const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        return b;
      };
      const init = () => {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
        buf = noise();
        // laag brommen van de hal
        [[50, 'sawtooth', .05], [100.4, 'triangle', .03]].forEach(([f, type, v]) => {
          const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
          o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 220; g.gain.value = v;
          o.connect(lp).connect(g).connect(master); o.start();
        });
        const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain();
        n.buffer = buf; n.loop = true; nf.type = 'lowpass'; nf.frequency.value = 380; ng.gain.value = .05;
        n.connect(nf).connect(ng).connect(master); n.start();
        // continue stemmen: hydrauliek en servo
        const voice = (type, f, lpf) => { const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = lpf; g.gain.value = 0; o.connect(lp).connect(g).connect(master); o.start(); return { o, g }; };
        hyd = voice('sawtooth', 82, 260); srv = voice('square', 190, 700);
      };
      const burst = (dur, vol, freq, q = .8, type = 'bandpass') => {
        if (!on) return;
        const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q;
        g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .04); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + .05);
      };
      const thump = (f = 70, vol = .7, dur = .4) => {
        if (!on) return;
        const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .4, t + dur);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
        o.connect(g).connect(master); o.start(t); o.stop(t + dur + .05);
      };
      return {
        get on() { return on; },
        toggle() { if (!ctx) init(); if (ctx.state === 'suspended') ctx.resume(); on = !on; master.gain.setTargetAtTime(on ? .85 : 0, ctx.currentTime, .15); return on; },
        steam: (dur = 1.2, vol = .25) => burst(dur, vol, 3800, .5, 'highpass'),
        mist: () => burst(2.2, .12, 5200, .4, 'highpass'),
        clunk: (f = 90, vol = .8) => { thump(f, vol, .45); burst(.25, .3, 900, 1.2, 'lowpass'); },
        pneu: () => { burst(.18, .18, 2600, 1.2); thump(180, .15, .1); },
        vac: () => { burst(.5, .12, 1600, .8); },
        drive(h, s) { if (!on) return; const t = ctx.currentTime; hyd.g.gain.setTargetAtTime(h * .09, t, .08); hyd.o.frequency.setTargetAtTime(70 + h * 55, t, .1); srv.g.gain.setTargetAtTime(s * .028, t, .08); srv.o.frequency.setTargetAtTime(150 + s * 160, t, .1); },
      };
    })();

    // gebeurtenissen die geluid en stoom activeren
    const events = [
      [.28, () => audio.pneu()], [1.7, () => audio.pneu()],
      [5.45, () => { audio.clunk(60, 1); audio.steam(1.6, .32); steam(-.38, 1.0, .34, 8, { vx: -.5, vy: .3, life: 2.4 }); steam(.38, 1.0, .34, 8, { vx: .5, vy: .3, life: 2.4 }); steam(0, 1.0, .36, 6, { vz: .6, life: 2 }); }],
      [8.6, () => { audio.mist(); }],
      [12.5, () => { audio.clunk(80, .7); audio.steam(1.4, .3); steam(-.4, 1.0, .34, 7, { vx: -.5, vy: .35 }); steam(.4, 1.0, .34, 7, { vx: .5, vy: .35 }); steam(0, 1.0, .38, 5, { vz: .6 }); }],
      [19, () => audio.vac()], [27.2, () => audio.pneu()],
    ];
    let flickerT = 0, flickerOn = 0;

    /* ------------------------------------------------------
       Bewegingen per frame
       ------------------------------------------------------ */
    const tmp = V3(), tmp2 = V3();
    const hud = { state: $('#r-state'), press: $('#r-press'), temp: $('#r-temp'), count: $('#r-count'), bar: $('#r-bar'), time: $('#r-time') };
    let lastCrt = 0;

    function drawCRT(p, t, time) {
      const { ctx: g, tex } = T.monitor, W = 512, H = 384;
      g.fillStyle = '#020603'; g.fillRect(0, 0, W, H);
      g.font = '600 22px "Cascadia Mono",Consolas,monospace'; g.textBaseline = 'top';
      const line = (s, y, col = '#8cffa6') => { g.fillStyle = col; g.fillText(s, 24, y); };
      line('ARMMECH PRESS-04  /// ONLINE', 20, '#c9ffd5');
      line('────────────────────────────', 44, '#3d8a52');
      line(`CYCLE ${String(cycle + 1).padStart(5, '0')}   T+${t.toFixed(1).padStart(4, '0')}s`, 76);
      line(`STATE  ${p.state}`, 106, p.state.startsWith('ARM') || p.state.startsWith('PLAAT') || p.state === 'TRANSPORT' ? '#ffd17a' : '#8cffa6');
      line(`RAM    ${String(Math.round(p.psi)).padStart(4, ' ')} PSI`, 146);
      line(`PLATEN ${String(Math.round(p.temp)).padStart(4, ' ')} C`, 176, p.temp > 130 ? '#ffd17a' : '#8cffa6');
      const bars = Math.round(clamp(p.psi / 1600, 0, 1) * 22);
      line('[' + '█'.repeat(bars) + '·'.repeat(22 - bars) + ']', 206, '#7dffae');
      const tb = Math.round(clamp((p.temp - 30) / 130, 0, 1) * 22);
      line('[' + '█'.repeat(tb) + '·'.repeat(22 - tb) + ']', 232, '#ffb454');
      line(`PRESSED ${String(count()).padStart(5, '0')}`, 272);
      line(`VAC ${p.vac > .5 ? 'ON ' : 'OFF'}   STEAM ${p.heat ? 'OPEN ' : 'SHUT'}`, 302);
      line((Math.floor(time * 2) % 2 ? '> SYS NOMINAL █' : '> SYS NOMINAL  '), 340, '#c9ffd5');
      // scanlijnen, rollende lichtband en ruis
      g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
      const by = (time * 90) % (H + 80) - 40; const gr = g.createLinearGradient(0, by - 30, 0, by + 30);
      gr.addColorStop(0, 'rgba(120,255,160,0)'); gr.addColorStop(.5, 'rgba(120,255,160,.07)'); gr.addColorStop(1, 'rgba(120,255,160,0)');
      g.fillStyle = gr; g.fillRect(0, by - 30, W, 60);
      for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(140,255,170,${Math.random() * .08})`; g.fillRect(Math.random() * W, Math.random() * H, Math.random() * 30, 1); }
      tex.needsUpdate = true;
    }

    let cycle = Math.floor(Number(params.get('n')) || 0);
    let tCycle = clamp(Number(params.get('t')) || 0, 0, CYCLE - .001);
    const count = () => cycle + (tCycle >= 27.2 ? 1 : 0);
    let paused = params.get('pause') === '1', speed = 1;
    let prevT = tCycle;
    let platenPrev = OPEN_Y, thPrev = Math.PI, rPrev = .7;
    const rodTop = 2.3;

    const upperDyn = V3(), tcFixed = V3(.62, .2, .5);

    function apply(dt, time) {
      const t = tCycle, p = pose(t);

      // --- persbewegingen ---
      upper.position.y = p.platen;
      const platTop = p.platen + .153 + .045;
      R.rod.scale.y = rodTop - platTop; R.rod.position.y = (rodTop + platTop) / 2;
      R.boot.scale.y = clamp((2.1 - platTop) / .26, .35, 1.4);
      R.boot.position.y = 2.1 - R.boot.scale.y * .26;
      R.gPress.set(p.psi / 2000); R.gTemp.set(p.temp / 200); R.cabNeedleP.set(t / CYCLE);

      // --- puk invoer ---
      const px = lerp(-.9, 0, p.puckX);
      const plateFront = lerp(-.9, 0, p.pushExt) - PUCK_R - .01;
      R.pushPlate.position.x = plateFront - .01; R.pushRod.position.x = (R.pushBase + plateFront - .02) / 2;
      R.pushRod.scale.x = Math.max(.001, plateFront - .02 - R.pushBase);
      const m = clamp((STAMP_TOP + PUCK_H - p.platen) / (STAMP_TOP + PUCK_H - CLOSED_Y), 0, 1);
      const pressedNow = t >= 5.45;
      R.puck.visible = !pressedNow;
      if (!pressedNow) {
        const sy = lerp(1, REC_T / PUCK_H, m), sxz = lerp(1, REC_R / PUCK_R, m);
        R.puck.scale.set(sxz, sy, sxz);
        R.puck.position.set(px, STAMP_TOP + PUCK_H * sy / 2, 0);
      }
      R.pucks.forEach((pk, i) => { pk.position.y = STAMP_TOP + PUCK_H / 2 + PUCK_H * (i + 1) - PUCK_H * p.stack; });

      // --- arm ---
      const thetaDeg = p.theta;
      yaw.rotation.y = Math.PI - thetaDeg;
      slide.position.x = p.r - 1.75;
      R.pinion.rotation.z = -p.r / .04;
      const tipY = lerp(TIP_UP, TIP_DOWN, p.quill) - BOOM_Y;
      R.tip.position.y = tipY;
      R.quillRod.position.y = tipY + .055 + .18;
      R.vacLampMat.emissiveIntensity = p.vac * 2.5;

      // --- plaat: puck → plaat → arm → band ---
      scene.updateMatrixWorld(true);
      let recVis = false;
      if (t >= 5.45 && t < 19.3) { rec.position.set(0, STAMP_TOP + REC_T / 2, 0); rec.rotation.set(0, 0, 0); recVis = true; }
      else if (t >= 19.3 && t < 27.2) { R.tip.getWorldPosition(tmp); rec.position.set(tmp.x, tmp.y - REC_T / 2, tmp.z); rec.rotation.set(0, yaw.rotation.y, 0); recVis = true; }
      else if (t >= 27.2) { const bx = PIV + 2.2 + (t - 27.2) * .9; if (bx < 6.5) { rec.position.set(bx, .93 + REC_T / 2 + .0, 0); rec.rotation.set(0, 0, 0); recVis = true; } }
      rec.visible = recVis;
      R.beltTex.offset.x = -((time * .9 / .32) % 1);

      // --- slangen (volgen bewegende delen) ---
      const sx = -.68, sz = -.5;
      // stoomslang van de stijgleiding naar de bewegende plaat (achterzijde)
      const hoseA = V3(sx + .02, 1.75, sz + .1), hoseB = V3(-.22, p.platen + .07, -.41);
      const mid = hoseA.clone().lerp(hoseB, .5); mid.y -= .1 + .14 * (p.platen - CLOSED_Y); mid.z -= .12;
      R.steamHose.set([hoseA, hoseA.clone().add(V3(.1, .02, .0)), mid, hoseB.clone().add(V3(-.05, .1, -.1)), hoseB]);
      // thermokoppelkabel van de bovenplaat naar de aansluitkast op de stijgleiding
      const tcA = V3(-.66, 1.3, -.32), tcB = V3(-.5, p.platen + .06, -.05);
      const tm = tcA.clone().lerp(tcB, .5); tm.y -= .12; tm.x -= .08; tm.z += .1;
      R.tcCable.set([tcA, tcA.clone().add(V3(.02, -.05, .08)), tm, tcB.clone().add(V3(-.05, .06, .0)), tcB]);
      R.steamHose2.set([V3(sx + .1, 1.0, sz + .13), V3(sx + .2, .94, sz + .28), V3(-.3, .88, .25), V3(-.22 + .0, .85, .4)]);
      yaw.updateWorldMatrix(true, true);
      const hA = yaw.localToWorld(V3(-.2, .02, .26)), hB = head.localToWorld(V3(-.1, .1, .17));
      const hm = hA.clone().lerp(hB, .5); hm.y -= .22 + .1 * Math.abs(Math.cos(thetaDeg)); hm.add(yaw.localToWorld(V3(0, 0, .12)).sub(yaw.localToWorld(V3())).multiplyScalar(1));
      R.armHose.set([hA, hA.clone().add(V3(0, .14, 0)), hm, hB.clone().add(V3(0, -.12, 0)), hB]);
      const hA2 = yaw.localToWorld(V3(-.2, -.05, -.2)), hB2 = head.localToWorld(V3(-.1, .05, -.17));
      const hm2 = hA2.clone().lerp(hB2, .5); hm2.y -= .28;
      R.armHose2.set([hA2, hA2.clone().add(V3(0, -.1, 0)), hm2, hB2.clone().add(V3(0, -.1, 0)), hB2]);

      // --- licht en effecten ---
      underGlow.position.set(0, p.platen - .06, .45);
      underGlow.intensity = p.heat ? 9 : lerp(2, 9, clamp((p.temp - 38) / 108, 0, 1));
      R.cLamps[0].emissiveIntensity = t > 15.3 || t < 2.8 ? 2.4 : .15;
      R.cLamps[1].emissiveIntensity = p.heat ? 2.6 : .1;
      R.cLamps[2].emissiveIntensity = p.psi > 200 ? 2.6 : .1;
      R.cLamps[3].emissiveIntensity = p.vac > .5 ? 2.6 : .1;
      R.cLamps[4].emissiveIntensity = Math.floor(time * 1.6) % 2 ? 2.2 : .3;

      // stoom uit lekken en uit de persplaten tijdens het koelen
      leaks.forEach(l => { l.t += dt; if (l.t > l.rate) { l.t = 0; steam(l.p.x, l.p.y, l.p.z, 1, { vx: l.vx, vy: l.vy, vz: l.vz, size: .07, peak: .22, life: 1.8, spread: .01, grow: 4 }); } });
      if (t > 8.6 && t < 12.4 && Math.random() < dt * 9) { const s = Math.random() < .5 ? -1 : 1; steam(s * .4, 1.0, rr(-.25, .3), 1, { vx: s * .35, vy: .2, size: .09, peak: .2, life: 1.6 }); }
      if (p.heat && Math.random() < dt * 7) steam(rr(-.3, .3), 1.0, .35, 1, { vz: .3, vy: .15, size: .07, peak: .16, life: 1.4 });
      if (t > 5.5 && t < 6.5 && Math.random() < dt * 20) steam(rr(-.3, .3), .95, .34, 1, { vz: .5, vy: .1, size: .11, peak: .22, life: 1.4 });

      // draaibaken: roterend oranje licht
      beacon.rotation.y += dt * 4.2;

      // geluid volgt de bewegingssnelheid
      const sp1 = Math.abs(p.platen - platenPrev) / Math.max(dt, 1e-3);
      const sp2 = (Math.abs(thetaDeg - thPrev) + Math.abs(p.r - rPrev)) / Math.max(dt, 1e-3);
      audio.drive(clamp(sp1 * 1.4, 0, 1), clamp(sp2 * .5, 0, 1));
      platenPrev = p.platen; thPrev = thetaDeg; rPrev = p.r;

      return p;
    }

    // waarschuwingsbaken op de bovenste dwarsbalk (achter-links)
    const beacon = group(scene, -.58, 2.46, -.4);
    add(CYL(.07, .08, .05, 24), M.gun, beacon.parent, -.58, 2.46 + .025, -.4);
    {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(.07, 24, 14, 0, TAU, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0xff8a1a, emissive: 0xff6a00, emissiveIntensity: 1.6, roughness: .12, transparent: true, opacity: .75 }));
      dome.position.y = .05; beacon.add(dome);
      const refl = add(new THREE.CylinderGeometry(.03, .03, .01, 16), M.chrome, beacon, 0, .05, 0);
      add(BOX(.05, .05, .01, .003), M.chrome, beacon, .03, .08, 0);
      const sl = new THREE.SpotLight(0xff8a2a, 80, 9, .45, .6, 2); sl.position.set(0, .09, 0);
      const tg = new THREE.Object3D(); tg.position.set(4, -.5, 0); beacon.add(tg); sl.target = tg; beacon.add(sl);
    }

    /* ------------------------------------------------------
       Interface
       ------------------------------------------------------ */
    let tween = null;
    const goCam = name => {
      const c = CAMS[name]; if (!c) return;
      tween = { k: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: V3(...c.p), t1: V3(...c.t) };
      document.querySelectorAll('[data-cam]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cam === name)));
    };
    document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => goCam(b.dataset.cam)));
    const speeds = [.5, 1, 2];
    $('#b-speed').addEventListener('click', e => { speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length]; e.currentTarget.textContent = `Snelheid ${speed}×`; });
    const setPause = v => { paused = v; $('#b-pause').setAttribute('aria-pressed', String(paused)); };
    $('#b-pause').addEventListener('click', () => setPause(!paused));
    $('#b-sound').addEventListener('click', e => e.currentTarget.setAttribute('aria-pressed', String(audio.toggle())));
    addEventListener('keydown', e => {
      if (e.code === 'Space') { e.preventDefault(); setPause(!paused); }
      const n = Number(e.key); if (n >= 1 && n <= 4) goCam(['overview', 'press', 'arm', 'control'][n - 1]);
    });
    $('#b-pause').setAttribute('aria-pressed', String(paused));

    /* ------------------------------------------------------
       Hoofdlus
       ------------------------------------------------------ */
    $('#boot-msg').textContent = 'Systeem opstarten';
    await tick();
    let last = performance.now(), hudT = 0;
    const clock0 = performance.now();

    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const time = (now - clock0) / 1000;
      if (!paused) {
        prevT = tCycle;
        tCycle += dt * speed;
        if (tCycle >= CYCLE) { tCycle -= CYCLE; cycle++; }
        const a = prevT, b = tCycle;
        for (const [te, fn] of events) { if (a <= b ? (te > a && te <= b) : (te > a || te <= b)) fn(); }
      }
      const p = apply(paused ? 0 : dt, time);

      // camera-overgang
      if (tween) {
        tween.k = Math.min(1, tween.k + dt / 1.5);
        const e = ease(tween.k);
        camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.t0, tween.t1, e);
        if (tween.k >= 1) tween = null;
      }
      controls.update();

      // flikkerend tl-licht
      flickerT -= dt;
      if (flickerT <= 0) { flickerT = rr(5, 12); flickerOn = rr(.12, .4); }
      let fk = 1; if (flickerOn > 0) { flickerOn -= dt; fk = Math.random() < .5 ? .15 : .8; }
      key2.intensity = 150 * fk; if (flicker.tube) flicker.tube.material.emissiveIntensity = 3.2 * fk;
      key.intensity = 340 * (.97 + .03 * Math.sin(time * 37));

      // stof
      const pa = dust.g.attributes.position;
      for (let i = 0; i < dust.n; i++) {
        let x = dust.pos[i * 3] + dust.vel[i][0] * dt * 60, y = dust.pos[i * 3 + 1] + dust.vel[i][1] * dt * 60, z = dust.pos[i * 3 + 2] + dust.vel[i][2] * dt * 60;
        if (y > 3.9) y = .2; if (x > 5.5) x = -3.5; if (x < -3.5) x = 5.5; if (z > 3.2) z = -2.8; if (z < -2.8) z = 3.2;
        dust.pos[i * 3] = x; dust.pos[i * 3 + 1] = y; dust.pos[i * 3 + 2] = z;
      }
      pa.needsUpdate = true;
      updatePuffs(dt);

      // schermen en uitlezing (10 Hz)
      if (now - lastCrt > 100) { lastCrt = now; drawCRT(p, tCycle, time); }
      hudT += dt;
      if (hudT > .1) {
        hudT = 0;
        hud.state.textContent = p.state; hud.press.textContent = `${Math.round(p.psi)} psi`; hud.temp.textContent = `${Math.round(p.temp)} °C`;
        hud.count.textContent = String(count()); hud.bar.style.width = `${(tCycle / CYCLE) * 100}%`; hud.time.textContent = `${tCycle.toFixed(1).padStart(4, '0')} / ${CYCLE} s`;
      }
      film.uniforms.time.value = time % 100;
      composer.render();
    }

    requestAnimationFrame(frame);
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#boot').classList.add('is-done'); window.__pressReady = true; }));
  }
})();
