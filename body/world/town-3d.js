// THE TOWN, IN THREE DIMENSIONS (K7D2DBZ). Draws /api/world/town: buildings the
// citizens designed piece by piece (vintinuum-api world/world-town.js). Each piece
// carries the world minute it is raised in, so a building is seen going up as it
// happens, and the whole town can be replayed from its first stone. A world day is
// 24 minutes long, and the light follows it. Nothing here is invented scenery:
// every wall and tree standing on a lot was placed by a citizen.
import * as THREE from 'three';
import { OrbitControls } from '/assets/three-0.160/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const API = (window.__VINTINUUM_API_BASE || 'https://api.vintaclectic.com').replace(/\/$/, '');
const q = new URLSearchParams(location.search);
if (q.has('embed')) document.documentElement.classList.add('embed');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let town = null, selected = null, skew = 0, replay = null;
const tickNow = () => replay ? replay.tick : town ? town.tick + Math.min(3, Math.max(0, (Date.now() / 1000 + skew - town.last_tick_at) / 60)) : 0;
const pitch = () => town.lot + town.street;

// ── shapes, each one unit in size with its bottom at 0 ───────────────────────
const up = (g, y = 0.5) => (g.translate(0, y, 0), g);
function extruded(shape, turnY) { const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, -0.5); if (turnY) g.rotateY(Math.PI / 2); return g; }
const tri = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
const gate = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(-0.33, 0), new THREE.Vector2(-0.33, 0.5)]);
gate.absarc(0, 0.5, 0.33, Math.PI, 0, true); gate.lineTo(0.33, 0); gate.lineTo(0.5, 0); gate.lineTo(0.5, 1); gate.lineTo(-0.5, 1); gate.closePath();
const GEO = {
  box: up(new THREE.BoxGeometry(1, 1, 1)), cylinder: up(new THREE.CylinderGeometry(0.5, 0.5, 1, 20)), cone: up(new THREE.ConeGeometry(0.5, 1, 20)),
  dome: new THREE.SphereGeometry(0.5, 22, 11, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1),
  pyramid: up(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).toNonIndexed().rotateY(Math.PI / 4)), gable: extruded(tri, true), arch: extruded(gate),
  blob: up(new THREE.IcosahedronGeometry(0.5, 1)),
};
GEO.pyramid.computeVertexNormals();

// ── materials: one shader draws brick, boards, tile and straw from the piece's own size ──
const KIND = { timber: 1, brick: 2, stone: 3, tile: 4, thatch: 5, cloth: 5, metal: 7 };
const COLOR = { timber: '#8a6039', plaster: '#e6d8bd', thatch: '#c2a25a', cloth: '#b8503f', stone: '#96938c', brick: '#a4553d', tile: '#9a4a34', glass: '#9cc4cc', metal: '#7d878b', earth: '#6d5a41', leaf: '#55793f', water: '#4f8f9a' };
function surface(opts) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...opts });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSize; varying vec3 vAt; varying vec3 vFace; varying float vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * aSize.xyz; vFace = normalize(normal / max(aSize.xyz, vec3(0.05))); vKind = aSize.w;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; varying vec3 vFace; varying float vKind;
float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float joint(vec2 uv, vec2 size, float gap, out vec2 id){ float row = floor(uv.y / size.y); uv.x += mod(row, 2.) * size.x * .5; id = vec2(floor(uv.x / size.x), row); vec2 f = fract(uv / size) * size; vec2 e = min(f, size - f); return smoothstep(0., gap, min(e.x, e.y)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 n = abs(vFace); vec2 uv = n.y > .8 ? vAt.xz : n.x > n.z ? vAt.zy : vAt.xy; vec2 id; float near = 1. - smoothstep(.04, .16, length(fwidth(uv)));
  int k = int(vKind + .5); float t = 1.;
  if (k == 1) { float j = joint(uv.yx, vec2(40., .24), .02, id); t = mix(.62, 1., j) * (.9 + .2 * h21(id)) * (.96 + .08 * sin(uv.x * 70. + sin(uv.y * 3.) * 2.)); }
  else if (k == 2) { float j = joint(uv, vec2(.5, .17), .02, id); t = mix(1.25, .84 + .3 * h21(id), j); }
  else if (k == 3) { float j = joint(uv, vec2(.95, .46), .025, id); t = mix(.68, .88 + .22 * h21(id), j); }
  else if (k == 4) { float j = joint(uv, vec2(.3, .3), .03, id); t = mix(.6, .82 + .34 * h21(id), j); }
  else if (k == 5) { t = .86 + .28 * h21(vec2(floor(uv.x * 34.), floor(uv.y * 2.5))); }
  diffuseColor.rgb *= mix(1., t, near); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vKind > 6.5) roughnessFactor = .38;');
  };
  return m;
}
const MAT = {
  solid: surface({}),
  glass: surface({ roughness: 0.15, emissive: '#ffb655', emissiveIntensity: 0 }),
  glow: surface({ color: '#fff3d6', emissive: '#ffcf7a', emissiveIntensity: 0.3 }),
  water: surface({ roughness: 0.08, metalness: 0.2 }),
};

// ── the scene ────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.6 : 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.domElement.setAttribute('aria-label', 'The town seen from above. Drag to look around, pinch or scroll to come closer.');
$('stage').prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#a9c3c0', 120, 520); scene.background = new THREE.Color();
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1200); camera.position.set(40, 26, 52);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, maxPolarAngle: 1.5, minDistance: 7, maxDistance: 320, autoRotate: !calm, autoRotateSpeed: 0.35 });
controls.addEventListener('start', () => { controls.autoRotate = false; flight = null; });
const sun = new THREE.DirectionalLight('#fff', 2.5), sky = new THREE.HemisphereLight('#cfe4ea', '#5f6b4c', 1);
sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target, sky);
const flat = (geo, color, y) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 1 })); m.position.y = y; m.receiveShadow = true; scene.add(m); return m; };
const sea = flat(new THREE.CircleGeometry(1000, 48), '#2f6f78', -1.6); sea.material.roughness = 0.25;
flat(new THREE.CircleGeometry(176, 72), '#c8b88d', -0.7); flat(new THREE.CircleGeometry(170, 72), '#7c9460', -0.06);
const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: '#fff', size: 1.6, sizeAttenuation: false, transparent: true, fog: false }));
stars.geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 500 }, () => { const a = Math.random() * 6.283, e = Math.random() * 1.4 + 0.05; return [Math.cos(a) * Math.cos(e) * 900, Math.sin(e) * 900, Math.sin(a) * Math.cos(e) * 900]; }).flat(), 3));
scene.add(stars);
const streets = new THREE.Group(); scene.add(streets);
const ring = new THREE.Mesh(new THREE.RingGeometry(8.3, 8.7, 4, 1).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f4b65f' })); ring.position.y = 0.07; ring.visible = false; scene.add(ring);

function light() {
  const hour = tickNow() % 24, a = (hour - 6) / 12 * Math.PI, h = Math.sin(a);   // up at 6, down at 18
  const day = THREE.MathUtils.smoothstep(h, -0.12, 0.32), low = day * (1 - THREE.MathUtils.smoothstep(h, 0.15, 0.6));
  const c = (x, y) => new THREE.Color(x).lerp(new THREE.Color(y), day);
  const air = c('#1b2c4a', '#a9cbd0').lerp(new THREE.Color('#e8a878'), low * 0.55);
  scene.background.copy(air); scene.fog.color.copy(air);
  // the moon takes over from the sun, from the other side
  const d = h > -0.05 ? new THREE.Vector3(Math.cos(a), Math.max(0.16, h), 0.45) : new THREE.Vector3(-Math.cos(a) * 0.6, 0.8, -0.4);
  sun.position.copy(controls.target).addScaledVector(d.normalize(), 120); sun.target.position.copy(controls.target);
  sun.color.copy(h > -0.05 ? new THREE.Color('#fff4e0').lerp(new THREE.Color('#ff9d5c'), low) : new THREE.Color('#9db8ff'));
  sun.intensity = 1.5 + day * 1.7; sky.intensity = 1.5 - day * 0.1; sky.color.copy(c('#8ea6dc', '#cfe4ea'));
  MAT.glass.emissiveIntensity = (1 - day) * 1.3; MAT.glow.emissiveIntensity = 0.3 + (1 - day) * 2.4; stars.material.opacity = 1 - day; stars.visible = day < 0.95;
  const r = Math.min(150, Math.max(22, camera.position.distanceTo(controls.target) * 0.75)), s = sun.shadow.camera;
  if (Math.abs(s.right - r) > r * 0.1) { s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 320; s.updateProjectionMatrix(); }
}

// ── pieces into instances ────────────────────────────────────────────────────
// One drawn thing: [geometry, material, x, y, z, w, h, d, turn, colour, kind, building, raised-in minute]
let things = [], meshes = [], lastStill = -1;
function expand(b, p, out) {
  const [ox, oz] = b.lot.map((v) => v * pitch()), a = -(p.r || 0) * Math.PI / 180, [w, h, d] = p.d, color = p.c || COLOR[p.m];
  const put = (g, m, x, y, z, sw, sh, sd, c, k) => out.push([g, m, ox + p.p[0] + x * Math.cos(a) + z * Math.sin(a), p.p[1] + y, oz + p.p[2] - x * Math.sin(a) + z * Math.cos(a), sw, sh, sd, a, c, k, b.id, p.t]);
  if (p.s === 'tree') {
    put('cylinder', 'solid', 0, 0, 0, w * 0.14, h * 0.5, d * 0.14, '#5b4330', 1);
    put('blob', 'solid', 0, h * 0.32, 0, w, h * 0.55, d, color, 0); put('blob', 'solid', w * 0.08, h * 0.58, -d * 0.06, w * 0.7, h * 0.42, d * 0.7, color, 0);
  } else if (p.s === 'lamp') {
    const g = Math.max(0.24, Math.min(0.6, h * 0.13));
    put('cylinder', 'solid', 0, 0, 0, Math.min(w, 0.14), h - g, Math.min(d, 0.14), color, 7); put('blob', 'glow', 0, h - g, 0, g, g, g, '#fff3d6', 0);
  } else if (p.s === 'stairs') {
    const n = Math.max(2, Math.min(14, Math.round(h / 0.2)));
    for (let i = 0; i < n; i++) put('box', 'solid', 0, 0, d / 2 - (i + 0.5) * d / n, w, h * (i + 1) / n, d / n, color, KIND[p.m] || 0);
  } else put(p.s, p.m === 'glass' ? 'glass' : p.m === 'water' ? 'water' : 'solid', 0, 0, 0, w, h, d, color, KIND[p.m] || 0);
}
function scaffold(b, out) {
  const top = Math.max(2, ...b.parts.map((p) => p.p[1] + p.d[1])) + 0.6, [ox, oz] = b.lot.map((v) => v * pitch());
  for (const x of [-5.85, 5.85]) for (const z of [-5.85, 5.85]) out.push(['cylinder', 'solid', ox + x, 0, oz + z, 0.13, top, 0.13, 0, '#b08a55', 1, b.id, -1]);
  for (let y = 1.9; y < top; y += 2.2) { for (const s of [-5.85, 5.85]) { out.push(['box', 'solid', ox, y, oz + s, 11.8, 0.09, 0.16, 0, '#b08a55', 1, b.id, -1]); out.push(['box', 'solid', ox + s, y, oz, 0.16, 0.09, 11.8, 0, '#b08a55', 1, b.id, -1]); } }
}
function build() {
  things = [];
  for (const b of town.buildings) for (const p of b.parts) expand(b, p, things);
  const poles = []; for (const b of town.buildings) if (b.parts.length) { const list = []; scaffold(b, list); for (const t of list) { t[12] = -1; t[13] = b; poles.push(t); } }
  things.push(...poles);
  for (const m of meshes) { scene.remove(m); m.geometry.dispose(); m.dispose(); }
  const groups = new Map(); for (const t of things) { const k = `${t[0]}|${t[1]}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  const color = new THREE.Color();
  meshes = [...groups].map(([k, list]) => {
    const [g, m] = k.split('|'), geo = GEO[g].clone(), mesh = new THREE.InstancedMesh(geo, MAT[m], list.length), size = new Float32Array(list.length * 4);
    list.forEach((t, i) => { size.set([t[5], t[6], t[7], t[10]], i * 4); mesh.setColorAt(i, color.set(t[9])); });
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 4));
    Object.assign(mesh, { castShadow: m !== 'glow', receiveShadow: true, frustumCulled: false }); mesh.userData.list = list; scene.add(mesh); return mesh;
  });
  streets.clear();
  const P = pitch(), used = new Set(town.buildings.filter((b) => b.parts.length).map((b) => b.lot.join()));
  used.add('0,0');
  const road = new THREE.MeshStandardMaterial({ color: '#a39a86', roughness: 1 }), yard = new THREE.MeshStandardMaterial({ color: '#8b9a68', roughness: 1 }), plaza = new THREE.MeshStandardMaterial({ color: '#b9ae97', roughness: 1 });
  const tile = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const key of used) {
    const [x, y] = key.split(',').map(Number);
    for (const [size, mat, h] of [[P + town.street, road, 0], [town.lot, key === '0,0' ? plaza : yard, 0.03]]) { const m = new THREE.Mesh(tile, mat); m.scale.set(size, 1, size); m.position.set(x * P, h, y * P); m.receiveShadow = true; streets.add(m); }
  }
  lastStill = -1; raise();
}
// Sets every piece where it stands at this moment. Returns true while anything is moving.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), S = new THREE.Vector3();
function raise() {
  const t = tickNow(), firstT = (b) => b.parts.reduce((m, p) => Math.min(m, p.t), Infinity) - 1;
  const busy = new Map(town.buildings.map((b) => [b, t >= firstT(b) && t < b.done_tick]));
  const key = [...busy.values()].join() + (Math.floor(t * 20)); if (key === lastStill) return; lastStill = key;
  for (const mesh of meshes) {
    mesh.userData.list.forEach((x, i) => {
      let g = x[12] === -1 ? (busy.get(x[13]) ? 1 : 0) : Math.min(1, Math.max(0, t - x[12] + 1));
      const drop = x[12] === -1 ? 0 : (1 - g) ** 3 * 5; if (g > 0 && x[12] !== -1) g = Math.min(1, 0.25 + g * 3);
      M.compose(V.set(x[2], x[3] + drop, x[4]), Q.setFromAxisAngle(Y, x[8]), g > 0 ? S.set(x[5], x[6], x[7]).multiplyScalar(g) : S.set(0, 0, 0)); mesh.setMatrixAt(i, M);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.boundingSphere = null;
  }
}

// ── looking around ───────────────────────────────────────────────────────────
let flight = null;
function fly(target, dist, quick) {
  const dir = camera.position.clone().sub(controls.target); dir.y = dir.length() * 0.36; dir.normalize();
  const to = { t: target, p: target.clone().addScaledVector(dir, dist) };
  if (quick || calm) { controls.target.copy(to.t); camera.position.copy(to.p); return; }
  flight = { at: performance.now(), ft: controls.target.clone(), fp: camera.position.clone(), ...to };
}
function seeAll(quick) {
  const lots = town.buildings.filter((b) => b.parts.length).map((b) => b.lot.map((v) => v * pitch())); if (!lots.length) lots.push([0, 0]);
  const xs = lots.map((l) => l[0]), zs = lots.map((l) => l[1]), c = new THREE.Vector3((Math.min(...xs) + Math.max(...xs)) / 2, 2, (Math.min(...zs) + Math.max(...zs)) / 2);
  const r = Math.max(...lots.map((l) => Math.hypot(l[0] - c.x, l[1] - c.z))) + 10;
  fly(c, r / Math.sin(camera.fov * Math.PI / 360) / Math.min(1, camera.aspect) * 0.82, quick);
}
function choose(id) {
  selected = id; const b = town.buildings.find((x) => x.id === id); ring.visible = !!b; panel(); if (!b) return;
  const top = Math.max(3, ...b.parts.map((p) => p.p[1] + p.d[1])), x = b.lot[0] * pitch(), z = b.lot[1] * pitch(); ring.position.set(x, 0.07, z);
  controls.autoRotate = !calm; fly(new THREE.Vector3(x, top * 0.4, z), Math.max(20, top * 2.3) / Math.min(1, camera.aspect));
}
const ray = new THREE.Raycaster(); let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || !town || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
  const hit = ray.intersectObjects(meshes)[0]; if (hit) choose(hit.object.userData.list[hit.instanceId][11]);
});

// ── words ────────────────────────────────────────────────────────────────────
const standing = (b) => b.parts.filter((p) => p.t <= tickNow()).length;
const state = (b) => { const left = Math.ceil(b.done_tick - tickNow()); return left > 0 ? `going up, ${standing(b)} of ${b.parts.length} pieces, ${left} min left` : `${b.parts.length} pieces`; };
const html = new WeakMap(); const set = (el, s) => { if (html.get(el) !== s) { html.set(el, s); el.innerHTML = s; } };
function panel() {
  const list = town.buildings.filter((b) => b.parts.length).sort((a, b) => b.done_tick - a.done_tick), going = list.filter((b) => b.done_tick > tickNow()).length;
  const b = list.find((x) => x.id === selected) || null;
  const hour = Math.floor(tickNow() % 24);
  $('now').textContent = replay ? 'Replaying' : list.length ? `${list.length} building${list.length === 1 ? '' : 's'}, ${going ? `${going} going up now` : 'none going up right now'}. It is ${String(hour).padStart(2, '0')}:00 there.` : '';
  const others = b ? b.builders.filter((n) => n !== b.founder_name) : [];
  set($('card'), b ? `<h2>${esc(b.name)}</h2><p class="by">${esc(b.kind ? b.kind + ' by ' : 'By ')}${esc(b.founder_name)}${others.length ? `, with ${esc(others.join(', '))}` : ''}. ${esc(state(b))}.</p>${b.purpose ? `<p>${esc(b.purpose)}</p>` : ''}`
    : '<p class="by">The citizens choose the lots, draw every piece and pay for it in their own goods. Pick a building to walk up to it.</p>');
  set($('list'), list.map((x) => `<button type="button" class="b${x.done_tick > tickNow() ? ' up' : ''}" data-draggable="false" data-id="${x.id}" aria-pressed="${x.id === selected}"><span>${esc(x.name)}</span><small>${x.done_tick > tickNow() ? esc(state(x)) : esc(x.founder_name)}</small></button>`).join(''));
}
$('list').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) choose(+b.dataset.id); });
$('all').addEventListener('click', () => { selected = null; ring.visible = false; panel(); seeAll(); });
$('replay').addEventListener('click', () => {
  if (replay) { replay = null; $('replay').textContent = 'Replay'; panel(); return; }
  // Minutes when nothing rose are skipped, so the reel is all building.
  const ticks = [...new Set(town.buildings.flatMap((b) => b.parts.map((p) => p.t)))].filter((t) => t <= tickNow()).sort((a, b) => a - b); if (!ticks.length) return;
  replay = { ticks, at: performance.now(), ms: Math.min(40000, 6000 + ticks.length * 90), tick: ticks[0] - 1 }; $('replay').textContent = 'Back to now';
  selected = null; ring.visible = false; seeAll(); panel();
});

// ── the loop ─────────────────────────────────────────────────────────────────
function size() { const r = $('stage').getBoundingClientRect(); if (!r.width || !r.height) return; renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
new ResizeObserver(size).observe($('stage')); size();
let seen = true; new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe($('stage'));
renderer.setAnimationLoop(() => {
  if (!town || !seen) return;
  if (replay) {
    const f = (performance.now() - replay.at) / replay.ms, i = f * replay.ticks.length;
    if (f >= 1) $('replay').click(); else replay.tick = replay.ticks[Math.floor(i)] - 1 + (i % 1);
  }
  if (flight) { let f = Math.min(1, (performance.now() - flight.at) / 1400); f = f * f * (3 - 2 * f); controls.target.lerpVectors(flight.ft, flight.t, f); camera.position.lerpVectors(flight.fp, flight.p, f); if (f === 1) flight = null; }
  raise(); controls.update(); light(); renderer.render(scene, camera);
});
setInterval(() => { if (town && !document.hidden) panel(); }, 5000);

let stamp = '';
async function pull() {
  try {
    const r = await fetch(API + '/api/world/town', { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(r.status);
    const d = await r.json(), first = !town, next = JSON.stringify(d.buildings);
    const at = Date.parse(r.headers.get('date') || ''); if (at) skew = (at - Date.now()) / 1000;
    if (replay) { pull.next = setTimeout(pull, 20000); return; }
    town = d; if (next !== stamp) { stamp = next; build(); }
    const any = d.buildings.some((b) => b.parts.length);
    $('empty').hidden = any; if (!any) $('empty').innerHTML = '<div><strong>Nothing stands here yet</strong>The first citizen is choosing a lot. This page shows it the moment the first stone is laid.</div>';
    $('replay').disabled = $('all').disabled = !any;
    if (first || (any && pull.bare)) seeAll(true); pull.bare = !any;
    panel();
  } catch (e) { if (!town) $('empty').innerHTML = '<div><strong>The town is out of reach</strong>The world did not answer. Trying again in a moment.</div>'; else $('now').textContent = 'The world is not answering. Showing the town as last seen.'; }
  setTimeout(pull, 20000);
}
pull();
window.VintTown = { renderer, scene, camera, get town() { return town; }, set: (d) => { town = d; build(); } };
