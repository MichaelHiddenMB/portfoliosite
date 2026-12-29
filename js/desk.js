// The 3D desk. What each object does is listed under "Things you can click".
import * as THREE from "../vendor/three.min.js";
import * as sound from "./sound.js";

const $ = (id) => document.getElementById(id);
const ui = {
  canvas: $("scene"), monitor: $("monitor"), back: $("back"), caption: $("caption"), label: $("label"),
  found: $("found"), takeOff: $("take-off"), skip: $("skip"), loading: $("loading"), hint: $("hint"), buttons: $("desk-buttons"),
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Smiskis: edit names and captions here ----------
// from: where the camera sits relative to the figure (right, up, front), in its own direction.
const SMISKIS = {
  Smiski_Bulb: { name: "Idea Smiski", text: "Just had an idea. Won't say what.", from: V(0.1, 0.8, 1) },
  Smiski_Hugging: { name: "Under-desk Smiski", text: "It's nice and dark down here.", from: V(0, 0.25, 1) },
  Smiski_Sweater: { name: "Sweater Smiski", text: "Got stuck getting dressed in the drawer.", from: V(0.1, 1.0, 1) },
  Smiski_Pen: { name: "Pen Smiski", text: "Borrowed your pen. Not giving it back.", from: V(-0.1, 0.75, 1) },
  Smiski_Sleepy: { name: "Sleepy Smiski", text: "Napping on the job.", from: V(-0.25, 0.3, 1) },
  Smiski_Upside_Down: { name: "Upside-down Smiski", text: "The office looks better this way.", from: V(0.1, 0.45, 1) },
  Smiski_Shy: { name: "Shy Smiski", text: "Saving your seat.", from: V(0.1, 1.15, 1) },
};

// ---------- Scene ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: ui.canvas, antialias: true });
} catch (e) {
  location.replace("home.html"); // no WebGL: go straight to the site
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping; // matches the Blender renders
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#c9d3c4");
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 60);
scene.add(camera);

scene.add(new THREE.HemisphereLight("#fffaf0", "#a9c3a2", 2.4));
const key = new THREE.DirectionalLight("#ffe8cc", 1.9);
key.position.set(-1.3, 4, 2.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 0.5, far: 9 });
key.shadow.normalBias = 0.015;
key.shadow.radius = 6;
scene.add(key);
const fill = new THREE.DirectionalLight("#dcefff", 0.6);
fill.position.set(4, 1.5, 1);
scene.add(fill);

// ---------- Tiny animation helper ----------
const running = new Map(); // key -> { time, length, step, done }
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
function animate(id, length, step, curve = ease) {
  return new Promise((done) => {
    running.get(id)?.done(false); // a newer animation replaces the old one
    running.set(id, { time: 0, length: calm ? 0.001 : length, step: (t) => step(curve(t), t), done });
  });
}
const linear = (t) => t;

// Quick clay squash, for things that only react.
function squish(node, amount = 0.12) {
  node.userData.scale ??= node.scale.clone();
  const base = node.userData.scale;
  animate(node.uuid + "squish", 0.55, (_, t) => {
    const k = Math.sin(t * Math.PI * 3) * (1 - t) ** 1.5 * amount;
    node.scale.set(base.x * (1 + k * 0.6), base.y * (1 - k), base.z * (1 + k * 0.6));
  }, linear);
}

function hop(node, height, id = node.uuid + "hop", length = 0.6) {
  node.userData.pos ??= node.position.clone();
  return animate(id, length, (_, t) => {
    node.position.copy(node.userData.pos);
    node.position.y += Math.sin(t * Math.PI) * height;
  }, linear);
}

// ---------- Camera ----------
const LENS = 30; // vertical degrees on a wide window
const ASPECT = 1.5; // narrower windows see a taller slice instead of cropping the sides
const view = { pos: V(0, 2, 4), target: V(0, 0.6, 0) };
const home = { pos: V(0, 2, 4), target: V(0, 0.6, 0) };
let place = "home"; // what the camera is looking at
let orbit = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };

function homeView() {
  const s = new THREE.Spherical().setFromVector3(home.pos.clone().sub(home.target));
  s.theta += orbit.yaw;
  s.phi = THREE.MathUtils.clamp(s.phi + orbit.pitch, 0.6, 1.5);
  return { pos: V(0, 0, 0).setFromSpherical(s).add(home.target), target: home.target };
}

function flyTo(name, getView, length = 1.3) {
  place = name;
  const p0 = view.pos.clone(), t0 = view.target.clone();
  ui.back.hidden = name === "home";
  ui.skip.hidden = name !== "home";
  hideLabel();
  return animate("camera", length, (t) => {
    const to = getView();
    view.pos.lerpVectors(p0, to.pos, t);
    view.target.lerpVectors(t0, to.target, t);
  });
}

function goHome() {
  if (place === "home") return;
  closeMonitor();
  if (binder.open) toggleBinder(false);
  ui.caption.textContent = "";
  orbit.toYaw = orbit.toPitch = 0;
  orbit.yaw = orbit.pitch = 0;
  flyTo("home", homeView);
}

// Leave whatever is open before looking at something else.
function lookAt(name, getView, caption = "") {
  closeMonitor();
  if (name !== "Binder" && binder.open) toggleBinder(false);
  ui.caption.textContent = caption;
  return flyTo(name, getView);
}

const center = (node) => new THREE.Box3().setFromObject(node).getCenter(V(0, 0, 0));
// Camera spot at `dir` from a node, `dist` away, with dir in the node's own directions.
function facing(node, dir, dist) {
  const target = center(node);
  const pos = dir.clone().normalize().applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion()));
  return { target, pos: pos.multiplyScalar(dist).add(target) };
}

// ---------- Monitor: the real site, laid over the screen ----------
let parts; // named nodes from the model
const SCREEN = { w: 0.385, h: 0.289 };

function monitorView() {
  const target = parts.Screen.getWorldPosition(V(0, 0, 0));
  const normal = V(0, 1, 0).applyQuaternion(parts.Screen.getWorldQuaternion(new THREE.Quaternion()));
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(SCREEN.h / (2 * half * 0.86), SCREEN.w / (2 * half * camera.aspect * 0.94));
  return { target, pos: normal.multiplyScalar(dist + 0.016).add(target) };
}

function placeMonitor() {
  const s = ui.monitor.style;
  if (innerWidth < 700) { // phones: the site takes the whole window
    Object.assign(s, { left: 0, top: 0, width: "100%", height: "100%", borderRadius: 0 });
    return;
  }
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const px = innerHeight / (2 * half * view.pos.distanceTo(view.target));
  const w = SCREEN.w * px, h = SCREEN.h * px;
  Object.assign(s, {
    left: `${(innerWidth - w) / 2}px`, top: `${(innerHeight - h) / 2}px`,
    width: `${w}px`, height: `${h}px`, borderRadius: `${0.034 * px}px`,
  });
}

async function openMonitor() {
  if (place === "Monitor") return;
  sound.pop(0.8);
  if (!ui.monitor.getAttribute("src")) ui.monitor.src = "home.html";
  const arrived = await lookAt("Monitor", monitorView, "");
  if (!arrived || place !== "Monitor") return;
  placeMonitor();
  ui.monitor.hidden = false;
  requestAnimationFrame(() => ui.monitor.classList.add("on"));
}

function closeMonitor() {
  ui.monitor.classList.remove("on");
  ui.monitor.hidden = true;
}
ui.monitor.addEventListener("load", () => {
  ui.monitor.contentWindow.addEventListener("keydown", (e) => e.key === "Escape" && goHome());
});

// ---------- Binder ----------
const binder = { open: false };
function toggleBinder(open) {
  binder.open = open;
  const cover = parts.Binder_Cover;
  const from = cover.rotation.z, to = open ? Math.PI * 0.985 : 0;
  sound.thud();
  // The spine is as thick as the binder, so the cover drops to the desk as it turns.
  const y0 = cover.position.y;
  cover.userData.y ??= y0;
  const y1 = cover.userData.y - (open ? 0.036 : 0);
  animate("binder", 0.9, (t) => {
    cover.rotation.z = from + (to - from) * t;
    cover.position.y = y0 + (y1 - y0) * t;
  });
}
function clickBinder() {
  if (place === "Binder") {
    toggleBinder(!binder.open);
  } else {
    const spot = V(-0.63, 0.8, 0.17);
    lookAt("Binder", () => ({ target: spot, pos: spot.clone().add(V(0.05, 0.95, 0.42)) }));
    toggleBinder(true);
  }
  ui.caption.textContent = binder.open ? "Card collection coming soon." : "";
}

// ---------- Headphones ----------
const phones = { on: false, worn: 0 };
const phonesRest = { pos: V(0, 0, 0), quat: new THREE.Quaternion() };
function toggleHeadphones() {
  phones.on = !phones.on;
  ui.takeOff.hidden = !phones.on;
  hideLabel();
  const from = phones.worn;
  if (phones.on) sound.pop(1.2);
  else sound.stopMusic();
  animate("phones", phones.on ? 1.6 : 1.1, (t) => { phones.worn = from + ((phones.on ? 1 : 0) - from) * t; }, linear)
    .then((finished) => { if (finished && phones.on) { sound.thud(); sound.playMusic(); } });
}

// Path: off the stand, up to your face, then over your head until only the cups show at the edges.
const q1 = new THREE.Quaternion(), p1 = V(0, 0, 0), p2 = V(0, 0, 0);
function placeHeadphones() {
  const node = parts.Headphones, w = phones.worn;
  if (w === 0) {
    node.position.copy(phonesRest.pos);
    node.quaternion.copy(phonesRest.quat);
    return;
  }
  const lift = ease(Math.min(w / 0.6, 1)), on = ease(Math.max((w - 0.6) / 0.4, 0));
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const near = 0.066 / (half * camera.aspect * 0.86); // only the cushions peek in at the sides
  const far = Math.max(0.17 / half, 0.2 / (half * camera.aspect));
  p2.set(0, 0.02 * (1 - on), -(far + (near - far) * on));
  camera.localToWorld(p2);
  p1.copy(phonesRest.pos);
  p1.y += Math.sin(lift * Math.PI) * 0.25; // clear the stand first
  node.position.lerpVectors(p1, p2, lift);
  q1.copy(camera.quaternion);
  node.quaternion.slerpQuaternions(phonesRest.quat, q1, lift);
}

// ---------- Drawers, chair, and the rest ----------
const drawers = {};
function toggleDrawer(name, open = !drawers[name]) {
  if (!!drawers[name] === open) return;
  drawers[name] = open;
  const node = parts[name];
  node.userData.z ??= node.position.z;
  const from = node.position.z, to = node.userData.z + (open ? 0.27 : 0);
  sound.thud();
  animate(name, 0.7, (t) => { node.position.z = from + (to - from) * t; });
}

function spinChair() {
  const from = parts.Chair.rotation.y;
  parts.Chair.userData.turn = (parts.Chair.userData.turn ?? from) + Math.PI * 2;
  const to = parts.Chair.userData.turn;
  sound.pop(0.6);
  animate("chair", 2.4, (t) => { parts.Chair.rotation.y = from + (to - from) * t; }, (t) => 1 - (1 - t) ** 3);
}

function pullTissue() {
  const node = parts.Tissue;
  node.userData.pos ??= node.position.clone();
  const { x, y, z } = node.userData.pos;
  sound.pop(1.5);
  animate("tissue", 1.5, (_, t) => {
    const fly = Math.min(t / 0.75, 1), grow = Math.max((t - 0.75) / 0.25, 0);
    if (grow > 0) { // the next tissue pops up
      node.position.set(x, y - 0.05 * (1 - grow), z);
      node.rotation.set(0, 0, 0);
      node.scale.setScalar(Math.max(grow, 0.001));
    } else {
      node.position.set(x + Math.sin(fly * 9) * 0.05, y + fly * 0.55, z + fly * 0.15);
      node.rotation.set(fly * 2, fly * 5, Math.sin(fly * 8) * 0.5);
      node.scale.setScalar(Math.max(1 - fly ** 4, 0.001));
    }
  }, linear);
}

// ---------- Smiski hunt ----------
const found = new Set();
function clickSmiski(id) {
  const { name, text, from } = SMISKIS[id];
  if (place !== id) {
    if (id === "Smiski_Sweater") toggleDrawer("Drawer_Bottom", true);
    lookAt(id, () => facing(parts[id], from, 0.55), `${name}: ${text}`);
  }
  found.add(id);
  const total = Object.keys(SMISKIS).length;
  ui.found.hidden = false;
  ui.found.textContent = found.size === total ? `All ${total} Smiskis found!` : `Smiskis found: ${found.size} of ${total}`;
  sound.pop(1 + found.size * 0.12);
  hop(parts[id], 0.03);
  squish(parts[id], 0.2);
}

// ---------- Things you can click ----------
// Node name in the model -> what it says on hover and what it does.
const THINGS = {
  Monitor: { label: "Open my site", click: openMonitor },
  Binder: { label: "Card binder", click: clickBinder },
  Headphones: { label: () => (phones.on ? "Take off headphones" : "Put on headphones"), click: toggleHeadphones },
  Headphone_Stand: { label: "Put on headphones", click: toggleHeadphones, hidden: true },
  Drawer_Top: { label: () => (drawers.Drawer_Top ? "Close drawer" : "Top drawer"), click: () => toggleDrawer("Drawer_Top") },
  Drawer_Bottom: { label: () => (drawers.Drawer_Bottom ? "Close drawer" : "Bottom drawer"), click: () => toggleDrawer("Drawer_Bottom") },
  Keyboard: { label: "Keyboard", click: () => { sound.typing(); squish(parts.Keyboard_Keys, 0.5); squish(parts.Keyboard_Keys_Accent, 0.5); } },
  Chair: { label: "Spin the chair", click: spinChair },
  Pencils: {
    label: "Pencils",
    click: () => { sound.pop(1.4); parts.Pencils.children.forEach((p, i) => hop(p, 0.08 + i * 0.03, undefined, 0.5 + i * 0.1)); },
  },
  Pencil_Cup: { label: "Pencil cup", click: () => { THINGS.Pencils.click(); squish(parts.Pencil_Cup); }, hidden: true },
  Tape_Dispenser: { label: "Tape", click: () => { sound.pop(0.9); squish(parts.Tape_Dispenser, 0.25); hop(parts.Tape_Roll, 0.06); } },
  Tape_Roll: { label: "Tape", click: () => THINGS.Tape_Dispenser.click(), hidden: true },
  Tissue: { label: "Take a tissue", click: pullTissue },
  Tissue_Box: { label: "Take a tissue", click: () => { pullTissue(); squish(parts.Tissue_Box); }, hidden: true },
  Note: {
    label: "Note",
    click: () => {
      sound.pop();
      lookAt("Note", () => { const target = center(parts.Note); return { target, pos: target.clone().add(V(0.05, 0.02, 0.75)) }; }, "Nothing written here yet.");
    },
  },
  Note_Pin: { label: "Note", click: () => THINGS.Note.click(), hidden: true },
};
for (const id of Object.keys(SMISKIS)) {
  // The hover label stays vague so finding them is the fun part.
  THINGS[id] = { label: () => (found.has(id) ? SMISKIS[id].name : "Who's that?"), click: () => clickSmiski(id), hidden: true };
}
// Furniture just squishes.
const SQUISHY = ["Desk", "Partitions"];

function thingAt(object) {
  for (let n = object; n; n = n.parent) {
    if (THINGS[n.name]) return THINGS[n.name];
    if (SQUISHY.includes(n.name)) return { click: () => { sound.thud(); squish(object, 0.05); } };
  }
  return null;
}

// ---------- Pointer and keyboard ----------
const ray = new THREE.Raycaster();
const pointer = { x: 0, y: 0, moved: false, down: null, inside: false };

function pick(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const hit = ray.intersectObject(parts.root, true)[0];
  return hit ? thingAt(hit.object) : null;
}
function hideLabel() {
  ui.label.classList.remove("on");
  ui.canvas.style.cursor = "";
}
function hover() {
  const thing = pointer.inside && !pointer.down?.drag ? pick(pointer.x, pointer.y) : null;
  ui.canvas.style.cursor = thing ? "pointer" : place === "home" ? "grab" : "";
  if (!thing?.label) return ui.label.classList.remove("on");
  ui.label.textContent = typeof thing.label === "function" ? thing.label() : thing.label;
  const w = ui.label.offsetWidth;
  const x = Math.min(Math.max(pointer.x - w / 2, 8), innerWidth - w - 8);
  ui.label.style.transform = `translate(${x}px, ${Math.max(pointer.y - 52, 8)}px)`;
  ui.label.classList.add("on");
}

ui.canvas.addEventListener("pointermove", (e) => {
  Object.assign(pointer, { x: e.clientX, y: e.clientY, moved: true, inside: e.pointerType === "mouse" });
  const d = pointer.down;
  if (!d) return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) d.drag = true;
  if (d.drag && place === "home") {
    orbit.toYaw = THREE.MathUtils.clamp(d.yaw - (e.clientX - d.x) * 0.004, -1.0, 0.65);
    orbit.toPitch = THREE.MathUtils.clamp(d.pitch - (e.clientY - d.y) * 0.003, -0.4, 0.4);
  }
});
ui.canvas.addEventListener("pointerdown", (e) => {
  ui.hint.hidden = true;
  pointer.down = { x: e.clientX, y: e.clientY, yaw: orbit.toYaw, pitch: orbit.toPitch, drag: false };
  ui.canvas.setPointerCapture(e.pointerId);
});
ui.canvas.addEventListener("pointerup", (e) => {
  const d = pointer.down;
  pointer.down = null;
  if (!d || d.drag || !parts) return;
  const thing = pick(e.clientX, e.clientY);
  if (thing) thing.click();
  else goHome();
});
ui.canvas.addEventListener("pointercancel", () => { pointer.down = null; });
ui.canvas.addEventListener("pointerleave", () => { pointer.inside = false; hideLabel(); });
ui.back.addEventListener("click", goHome);
ui.takeOff.addEventListener("click", toggleHeadphones);
addEventListener("keydown", (e) => e.key === "Escape" && goHome());

// ---------- Load and run ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  const half = Math.tan(THREE.MathUtils.degToRad(LENS / 2));
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(camera.aspect < ASPECT ? (half * ASPECT) / camera.aspect : half));
  camera.updateProjectionMatrix();
  if (parts && place === "Monitor" && !running.has("camera")) {
    const v = monitorView();
    view.pos.copy(v.pos);
    view.target.copy(v.target);
    placeMonitor();
  }
}
addEventListener("resize", resize);
resize();

const draco = new THREE.DRACOLoader().setDecoderPath("vendor/draco/");
new THREE.GLTFLoader().setDRACOLoader(draco).load("assets/models/desk.glb", (gltf) => {
  parts = { root: gltf.scene };
  gltf.scene.traverse((n) => {
    parts[n.name] = n;
    if (n.isMesh) n.castShadow = n.receiveShadow = true;
  });
  parts.Screen.castShadow = false;
  parts.Headphones.traverse((n) => { n.frustumCulled = false; });
  phonesRest.pos.copy(parts.Headphones.position);
  phonesRest.quat.copy(parts.Headphones.quaternion);
  scene.add(gltf.scene);
  scene.updateMatrixWorld(true);

  // Opening view comes from Cam_Start in Blender; orbit around the middle of the desk.
  home.pos.copy(parts.Cam_Start.position);
  const dir = V(0, 0, -1).applyQuaternion(parts.Cam_Start.quaternion);
  home.target.copy(home.pos).addScaledVector(dir, home.pos.length() * 0.95);
  Object.assign(view, { pos: home.pos.clone(), target: home.target.clone() });

  for (const thing of Object.values(THINGS)) {
    if (thing.hidden) continue;
    const b = document.createElement("button");
    b.type = "button";
    const text = () => (typeof thing.label === "function" ? thing.label() : thing.label);
    b.textContent = text();
    b.addEventListener("click", () => { thing.click(); b.textContent = text(); });
    ui.buttons.append(b);
  }
  ui.loading.remove();
  ui.hint.hidden = false;
  renderer.setAnimationLoop(frame);
}, undefined, (e) => {
  console.error(e);
  ui.loading.innerHTML = 'The desk didn\'t load. <a href="home.html">Go to the site</a>';
});

let last = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  for (const [id, a] of [...running]) {
    a.time += dt;
    const t = Math.min(a.time / a.length, 1);
    a.step(t);
    if (t === 1 && running.get(id) === a) { running.delete(id); a.done(true); }
  }
  if (place === "home" && !running.has("camera")) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 8);
    orbit.yaw += (orbit.toYaw - orbit.yaw) * k;
    orbit.pitch += (orbit.toPitch - orbit.pitch) * k;
    const v = homeView();
    view.pos.copy(v.pos);
    view.target.copy(v.target);
  }
  camera.position.copy(view.pos);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  placeHeadphones();
  if (pointer.moved) { pointer.moved = false; hover(); }
  renderer.render(scene, camera);
}

// Handy in the browser console: desk.click("Binder")
window.desk = { camera, click: (name) => THINGS[name].click(), home: goHome, parts: () => parts, state: () => ({ place, busy: running.size, found: found.size, phones: phones.worn }) };
