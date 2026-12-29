// The 3D desk. What each object does is listed under "Things you can click".
import * as THREE from "../vendor/three.min.js";
import * as sound from "./sound.js?v=2";
import { makeBinder } from "./binder.js?v=2";

const $ = (id) => document.getElementById(id);
const ui = { canvas: $("scene"), monitor: $("monitor"), loading: $("loading"), buttons: $("desk-buttons") };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Smiskis ----------
// Where the camera sits when you click one (right, up, front), in the figure's own direction.
const SMISKIS = {
  Smiski_Bulb: V(0.1, 0.8, 1), // on the monitor
  Smiski_Hugging: V(0, 0.25, 1), // under the desk
  Smiski_Sweater: V(0.1, 1.35, 1), // in the bottom drawer
  Smiski_Pen: V(-0.1, 0.75, 1), // by the pencil cup
  Smiski_Sleepy: V(-0.25, 0.3, 1), // on the wall
  Smiski_Upside_Down: V(0.1, 0.45, 1), // behind the tissues
  Smiski_Shy: V(0.1, 1.15, 1), // on the chair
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
renderer.shadowMap.autoUpdate = false; // frame() asks for new shadows only when something moved

// The picture is only redrawn when it would look different. The camera and animations are noticed by themselves;
// anything else that changes the scene calls redraw().
let stale = true;
const redraw = () => { stale = true; };
ui.canvas.addEventListener("webglcontextrestored", () => { renderer.shadowMap.needsUpdate = true; redraw(); });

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
    running.set(id, { time: 0, length: calm ? 0.001 : Math.max(length, 0.001), step: (t) => step(curve(t), t), done });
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
const view = { pos: V(0, 2, 4), target: V(0, 0.6, 0), zoom: 1 };
const home = { pos: V(0, 2, 4), target: V(0, 0.6, 0) };
let place = "home"; // what the camera is looking at
let orbit = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };

function fovFor(zoom) {
  const half = Math.tan(THREE.MathUtils.degToRad(LENS / 2)) / zoom;
  return THREE.MathUtils.radToDeg(2 * Math.atan(camera.aspect < ASPECT ? (half * ASPECT) / camera.aspect : half));
}
function setLens() {
  camera.fov = fovFor(view.zoom);
  camera.updateProjectionMatrix();
}

function homeView() {
  const s = new THREE.Spherical().setFromVector3(home.pos.clone().sub(home.target));
  s.theta += orbit.yaw;
  s.phi = THREE.MathUtils.clamp(s.phi + orbit.pitch, 0.6, 1.5);
  return { pos: V(0, 0, 0).setFromSpherical(s).add(home.target), target: home.target };
}

function flyTo(name, getView, length = 1.3) {
  place = name;
  hideBubble();
  const p0 = view.pos.clone(), t0 = view.target.clone(), z0 = view.zoom;
  return animate("camera", length, (t) => {
    camera.fov = fovFor(1); // other views measure with the normal lens
    const to = getView();
    view.zoom = z0 + ((to.zoom ?? 1) - z0) * t;
    setLens();
    view.pos.lerpVectors(p0, to.pos, t);
    view.target.lerpVectors(t0, to.target, t);
  });
}

function goHome() {
  if (place === "home") return;
  closeMonitor();
  if (binder.isOpen()) closeBinder();
  orbit.toYaw = orbit.toPitch = 0;
  orbit.yaw = orbit.pitch = 0;
  flyTo("home", homeView);
}

// Leave whatever is open before looking at something else.
function lookAt(name, getView) {
  closeMonitor();
  if (name !== "Binder" && binder.isOpen()) closeBinder();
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

function placeMonitor(from = view) {
  const s = ui.monitor.style;
  if (innerWidth < 700) { // phones: the site takes the whole window
    Object.assign(s, { left: 0, top: 0, width: "100%", height: "100%", borderRadius: 0 });
    return;
  }
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const px = innerHeight / (2 * half * from.pos.distanceTo(from.target));
  const w = SCREEN.w * px, h = SCREEN.h * px;
  Object.assign(s, {
    left: `${(innerWidth - w) / 2}px`, top: `${(innerHeight - h) / 2}px`,
    width: `${w}px`, height: `${h}px`, borderRadius: `${0.034 * px}px`,
  });
}

async function openMonitor() {
  if (place === "Monitor") return goHome(); // clicked the frame around the screen
  if (running.has("phones") && !phones.on) return; // already taking them off
  sound.pop(0.8);
  if (phones.on) { // headphones go back on the stand first
    const from = place;
    const off = await toggleHeadphones();
    if (!off || place !== from) return; // clicked something else meanwhile
  }
  const arrived = await lookAt("Monitor", monitorView);
  if (!arrived || place !== "Monitor") return;
  placeMonitor();
  ui.monitor.style.visibility = "visible";
  ui.monitor.classList.add("on");
}

// Hidden from here, not the stylesheet: if it ever stayed on top, it would swallow every click on the desk.
function closeMonitor() {
  ui.monitor.style.visibility = "hidden";
  ui.monitor.classList.remove("on");
}
ui.monitor.addEventListener("load", () => {
  ui.monitor.contentWindow.addEventListener("keydown", (e) => e.key === "Escape" && goHome());
  const page = ui.monitor.contentDocument; // gets old-school pointers while it's on the monitor
  const pointers = page.createElement("link");
  pointers.rel = "stylesheet";
  pointers.href = new URL("css/monitor.css?v=3", location.href).href;
  page.head.append(pointers);
  page.documentElement.classList.add("on-desk");
});

// ---------- Binder ----------
// First click goes to the cover, the next one opens it. Then pages (and the cover) are dragged over.
// How they move is in js/binder.js; this part is the camera and the hand.
let binder; // made once the model loads
const HINGE = V(-0.113, 0.044, 0); // where the pages meet, inside the Binder node
const PAGE = { w: 0.2365, h: 0.315 };
const COVER = { w: 0.29, h: 0.345 };
const onePage = () => camera.aspect < 1; // phones see one page at a time

// The camera glides with these: open is 0 on the cover and 1 on the pages, half is -1 left page, 1 right page.
const gaze = { open: 0, openTo: 0, openSpeed: 0, half: 1, halfTo: 1, halfSpeed: 0 };
const SETTLED = 1e-5; // close enough to stop, so the desk can rest
function glide(key, dt) {
  const w = 6.5, to = gaze[key + "To"], gap = gaze[key] - to, c = gaze[key + "Speed"] + w * gap, e = Math.exp(-w * dt);
  gaze[key] = calm ? to : to + (gap + c * dt) * e;
  gaze[key + "Speed"] = calm ? 0 : (gaze[key + "Speed"] - w * c * dt) * e;
  if (Math.abs(gaze[key] - to) < SETTLED && Math.abs(gaze[key + "Speed"]) < SETTLED) { gaze[key] = to; gaze[key + "Speed"] = 0; }
}

function binderView() {
  const zoom = onePage() ? 2.2 : 1;
  const half = Math.tan(THREE.MathUtils.degToRad(fovFor(zoom) / 2));
  const reach = (w, h) => Math.max(h / (2 * half), w / (2 * half * camera.aspect));
  const closed = reach(COVER.w * 1.15, COVER.h * 1.3);
  const opened = reach(onePage() ? PAGE.w * 1.05 : PAGE.w * 2.1, PAGE.h * 1.12);
  const pages = HINGE.clone();
  if (onePage()) pages.x += (gaze.half * PAGE.w) / 2;
  const target = parts.Binder.localToWorld(V(0, 0.07, 0).lerp(pages, gaze.open)); // from the middle of the cover
  const dist = closed + (opened - closed) * gaze.open;
  return { target, zoom, pos: target.clone().add(V(0, Math.cos(0.14), Math.sin(0.14)).multiplyScalar(dist)) };
}

// Says whether any page moved.
function moveBinder(dt) {
  const moved = binder.tick(dt);
  if (dt <= 0) return moved;
  glide("open", dt);
  glide("half", dt);
  if (place !== "Binder" || running.has("camera")) return moved;
  const v = binderView();
  Object.assign(view, { pos: v.pos, target: v.target, zoom: v.zoom });
  setLens();
  return moved;
}

function openBinder() {
  binder.open();
  gaze.openTo = gaze.halfTo = 1;
}
function closeBinder() {
  binder.close();
  gaze.openTo = 0;
  gaze.halfTo = 1;
}

function clickBinder(hit) {
  if (place !== "Binder") {
    sound.pop();
    binder.prepare();
    lookAt("Binder", binderView);
  } else if (!binder.isOpen()) openBinder();
  else if (!hit) turnPage(1); // from the keyboard button
  else {
    const leaf = binder.leafAt(hit);
    if (leaf) binder.nudge(leaf);
  }
}

// Arrow keys, and swipes on phones that only move between the two halves.
function turnPage(way) {
  if (place !== "Binder" || holding) return;
  if (!binder.isOpen()) {
    if (way > 0) openBinder();
  } else if (onePage() && gaze.halfTo === -way && (way > 0 || binder.turned() > 0)) {
    gaze.halfTo = way; // the other half of this spread
  } else if (binder.turn(way)) {
    gaze.halfTo = -way;
  } else if (way < 0) closeBinder(); // back past the first page
}

let holding = null; // the page or cover in your hand
const acrossScreen = (x) => (x / innerWidth) * 2 - 1;

// Called when a drag starts moving sideways.
function pickUp(d, dx) {
  if (!d.hit) return;
  if (onePage() && binder.isOpen() && (dx > 0) !== (gaze.halfTo < 0)) return; // toward the other half: a swipe
  const leaf = binder.leafAt(d.hit);
  if (!leaf) return;
  holding = leaf;
  binder.grab(leaf, d.hit, acrossScreen(d.x));
}

function letGo() {
  const leaf = holding;
  holding = null;
  if (!leaf?.held) return; // the binder closed meanwhile
  const isCover = leaf === binder.leaves[0];
  const from = leaf.held.start, to = binder.release(leaf);
  if (isCover) (to ? openBinder : closeBinder)();
  else if (to !== from) gaze.halfTo = to ? -1 : 1;
}

// ---------- Headphones ----------
const phones = { on: false, worn: 0 };
const phonesRest = { pos: V(0, 0, 0), quat: new THREE.Quaternion() };
function toggleHeadphones() {
  phones.on = !phones.on;
  const from = phones.worn;
  if (phones.on) { sound.pop(1.2); sound.readyMusic(); }
  else sound.stopMusic();
  return animate("phones", phones.on ? 1.6 : 1.1, (t) => { phones.worn = from + ((phones.on ? 1 : 0) - from) * t; }, linear)
    .then((finished) => {
      if (finished && phones.on) { sound.thud(); sound.playMusic(); }
      return finished;
    });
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
  const moved = animate(name, 0.7, (t) => { node.position.z = from + (to - from) * t; });

  // Zoomed in on the drawer smiski: its thought goes away when a drawer hides it, and returns with it.
  const inView = () => place === "Smiski_Sweater" && drawers.Drawer_Bottom && !drawers.Drawer_Top;
  if (place !== "Smiski_Sweater") return;
  if (!inView()) popBubble();
  else moved.then((finished) => { if (finished && inView()) showBubble("Smiski_Sweater"); });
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
// Each has a clay thought bubble in the model (Bubble_Bulb and so on). The words are in blender/build_desk.py.
const bubbleOf = (id) => parts[id.replace("Smiski", "Bubble")];
let bubble = null; // the one showing
let thinker = null; // the smiski it belongs to
const bubbleOffset = V(0, 0, 0); // from the smiski to its bubble
const BUBBLE_SCALE = 1 / 3; // modeled 3x size
const CLOSER = 0.72; // floats toward the camera so nothing on the desk covers it

function hideBubble() {
  if (bubble) { bubble.visible = false; redraw(); }
  bubble = thinker = null;
}

// Shrinks away, still following the smiski, instead of vanishing.
async function popBubble() {
  const b = bubble;
  if (!b) return;
  const full = BUBBLE_SCALE * CLOSER;
  const finished = await animate("bubble", 0.25, (t) => b.scale.setScalar(Math.max(full * (1 - t), 0.0001)));
  if (finished && bubble === b) hideBubble();
}

// Runs every frame, so the bubble stays over the head when the chair spins or the drawer slides.
const headAt = V(0, 0, 0);
function followHead() {
  if (!bubble) return;
  thinker.getWorldPosition(headAt).add(bubbleOffset);
  bubble.position.lerpVectors(camera.position, headAt, CLOSER);
}

// Frames the figure with room for its bubble above, and works out where the bubble goes.
const box = new THREE.Box3(), basis = new THREE.Matrix4();
function smiskiView(id) {
  const { target: mid, pos } = facing(parts[id], SMISKIS[id], 1);
  const dir = pos.clone().sub(mid);
  basis.lookAt(pos, mid, V(0, 1, 0));
  const up = V(0, 0, 0).setFromMatrixColumn(basis, 1);
  let low = Infinity, high = -Infinity;
  parts[id].traverse((n) => {
    if (!n.isMesh) return;
    box.copy(n.geometry.boundingBox);
    for (let i = 0; i < 8; i++) {
      const c = V(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      const y = n.localToWorld(c).sub(mid).dot(up);
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  });
  const { min, max } = bubbleOf(id).userData;
  const at = high + 0.004 - min.y * BUBBLE_SCALE; // bubble origin, so its last dot sits just above the head
  const top = at + max.y * BUBBLE_SCALE;
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(((top - low) * 1.22) / (2 * half), ((max.x - min.x) * BUBBLE_SCALE * 1.3) / (2 * half * camera.aspect), 0.36);
  const target = mid.clone().addScaledVector(up, (top + low) / 2);
  return { target, pos: target.clone().addScaledVector(dir, dist), bubbleAt: mid.clone().addScaledVector(up, at) };
}

function showBubble(id) {
  hideBubble();
  bubble = bubbleOf(id);
  thinker = parts[id];
  bubbleOffset.copy(smiskiView(id).bubbleAt).sub(thinker.getWorldPosition(V(0, 0, 0)));
  animate("bubble", 0, () => {}); // cancels a bubble that was still shrinking
  bubble.quaternion.copy(camera.quaternion);
  bubble.scale.setScalar(BUBBLE_SCALE * CLOSER);
  bubble.visible = true;
  const name = bubble.name;
  // Little dot, bigger dot, then the cloud, each with a springy pop.
  [[`${name}_Dot_2`, 0], [`${name}_Dot_1`, 0.14], [`${name}_Cloud`, 0.3], [`${name}_Text`, 0.3]].forEach(([part, wait]) => {
    const node = parts[part];
    animate(part, 0.45 + wait, (_, t) => {
      const u = Math.max((t * (0.45 + wait) - wait) / 0.45, 0);
      node.scale.setScalar(Math.max(1 - Math.cos(u * Math.PI * 1.5) * (1 - u) ** 2, 0.001));
    }, linear);
  });
}

const found = new Set(); // each new find pops a little higher
// Can't be clicked once you're zoomed in on it, or while it's being carried off
// by the bottom drawer closing or the chair spinning.
function outOfReach(id) {
  if (place === id) return true;
  for (let n = parts[id]; n; n = n.parent) {
    if (n === parts.Drawer_Bottom && !drawers.Drawer_Bottom && running.has("Drawer_Bottom")) return true;
    if (n === parts.Chair && running.has("chair")) return true;
  }
  return false;
}

async function clickSmiski(id) {
  if (outOfReach(id)) return;
  found.add(id);
  sound.pop(1 + found.size * 0.12);
  hop(parts[id], 0.03);
  squish(parts[id], 0.2);
  if (id === "Smiski_Sweater") {
    toggleDrawer("Drawer_Top", false); // it would block the view
    toggleDrawer("Drawer_Bottom", true);
  }
  const arrived = await lookAt(id, () => smiskiView(id));
  if (arrived && place === id) showBubble(id);
}

// The drawers and chair wait until the camera has finished zooming in.
const zoomingIn = () => place !== "home" && running.has("camera");

// ---------- Things you can click ----------
// Node name in the model -> what it does. Labels are for the keyboard buttons only.
const THINGS = {
  Monitor: { label: "Open my site", click: openMonitor },
  Binder: { label: () => (binder.isOpen() ? "Next page of cards" : place === "Binder" ? "Open the binder" : "Card binder"), click: clickBinder },
  Headphones: { label: () => (phones.on ? "Take off headphones" : "Put on headphones"), click: toggleHeadphones },
  Headphone_Stand: { click: toggleHeadphones },
  Drawer_Top: { label: () => (drawers.Drawer_Top ? "Close drawer" : "Top drawer"), blocked: zoomingIn, click: () => zoomingIn() || toggleDrawer("Drawer_Top") },
  Drawer_Bottom: { label: () => (drawers.Drawer_Bottom ? "Close drawer" : "Bottom drawer"), blocked: zoomingIn, click: () => zoomingIn() || toggleDrawer("Drawer_Bottom") },
  Keyboard: { label: "Keyboard", click: () => { sound.typing(); squish(parts.Keyboard_Keys, 0.5); squish(parts.Keyboard_Keys_Accent, 0.5); } },
  Chair: { label: "Spin the chair", blocked: zoomingIn, click: () => zoomingIn() || spinChair() },
  Chair_Stand: { blocked: zoomingIn, click: () => THINGS.Chair.click() }, // its neck and wheels, which stay still
  Tissue: { label: "Take a tissue", click: pullTissue },
  Tissue_Box: { click: () => { pullTissue(); squish(parts.Tissue_Box); } },
  Note: {
    label: "Note",
    click: () => {
      sound.pop();
      lookAt("Note", () => { const target = center(parts.Note); return { target, pos: target.clone().add(V(0.05, 0.02, 0.75)) }; });
    },
  },
  Note_Pin: { click: () => THINGS.Note.click() },
  Note_Text: { click: () => THINGS.Note.click() },
};
for (const id of Object.keys(SMISKIS)) THINGS[id] = { smiski: true, blocked: () => outOfReach(id), click: () => clickSmiski(id) };
// Anything not listed (desk, walls, tape, pencils, carpet) does nothing when clicked.
function thingAt(object) {
  for (let n = object; n; n = n.parent) {
    if (THINGS[n.name]) return THINGS[n.name];
  }
  return null;
}

// ---------- Pointer and keyboard ----------
const ray = new THREE.Raycaster();
const pointer = { x: 0, y: 0, moved: false, down: null, inside: false };

// The nearest thing under the ray. Checking every triangle on the desk is slow, so meshes are tried
// in the order the ray reaches their boxes, stopping once the rest are all farther than the hit.
let meshes = []; // filled when the model loads
const toLocal = new THREE.Matrix4(), localRay = new THREE.Ray(), entry = V(0, 0, 0);
function nearestHit() {
  const reached = [];
  for (const mesh of meshes) {
    const { boundingBox } = mesh.geometry;
    let from = 0; // binder pages bend, so they have no fixed box and are always tried
    if (boundingBox) {
      localRay.copy(ray.ray).applyMatrix4(toLocal.copy(mesh.matrixWorld).invert());
      if (boundingBox.containsPoint(localRay.origin)) from = 0;
      else if (localRay.intersectBox(boundingBox, entry)) from = entry.applyMatrix4(mesh.matrixWorld).distanceTo(ray.ray.origin);
      else continue;
    }
    reached.push({ mesh, from });
  }
  reached.sort((a, b) => a.from - b.from);
  let best = null;
  for (const { mesh, from } of reached) {
    if (best && from > best.distance) break;
    const hit = ray.intersectObject(mesh, false)[0];
    if (hit && (!best || hit.distance < best.distance)) best = hit;
  }
  return best;
}

let lastHit = null; // where the last pick landed
function pick(x, y) {
  ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  const hit = nearestHit();
  if (hit) lastHit = { point: hit.point, object: hit.object };
  return hit ? thingAt(hit.object) : null;
}
// Smiskis are tiny from the opening view, so a near miss still counts.
function pickNearSmiski(x, y, reach) {
  const exact = pick(x, y);
  if (place !== "home" || exact?.smiski) return exact;
  for (const d of [reach / 2, reach]) {
    for (let a = 0; a < 8; a++) {
      const near = pick(x + d * Math.cos((a * Math.PI) / 4), y + d * Math.sin((a * Math.PI) / 4));
      if (near?.smiski && !near.blocked()) return near;
    }
  }
  return exact;
}
function hover() {
  const under = pointer.inside && !pointer.down?.drag ? pick(pointer.x, pointer.y) : null;
  const thing = under?.blocked?.() ? null : under;
  const page = place === "Binder" && binder.isOpen() && thing === THINGS.Binder;
  ui.canvas.style.cursor = holding ? "grabbing" : page ? "grab" : thing ? "pointer" : place === "home" ? "grab" : "";
}

ui.canvas.addEventListener("pointermove", (e) => {
  Object.assign(pointer, { x: e.clientX, y: e.clientY, moved: true, inside: e.pointerType === "mouse" });
  const d = pointer.down;
  if (!d) return;
  if (!d.drag && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
    d.drag = true;
    if (place === "Binder") pickUp(d, e.clientX - d.x);
  }
  if (holding?.held) binder.drag(holding, acrossScreen(e.clientX));
  if (d.drag && place === "home") {
    orbit.toYaw = THREE.MathUtils.clamp(d.yaw - (e.clientX - d.x) * 0.004, -1.0, 0.65);
    orbit.toPitch = THREE.MathUtils.clamp(d.pitch - (e.clientY - d.y) * 0.003, -0.4, 0.4);
  }
});
ui.canvas.addEventListener("pointerdown", (e) => {
  pointer.down = { x: e.clientX, y: e.clientY, yaw: orbit.toYaw, pitch: orbit.toPitch, drag: false };
  // Remember what was under the finger, before it moves.
  if (place === "Binder") pointer.down.hit = pick(e.clientX, e.clientY) === THINGS.Binder ? lastHit : null;
  ui.canvas.setPointerCapture(e.pointerId);
});
ui.canvas.addEventListener("pointerup", (e) => {
  const d = pointer.down;
  pointer.down = null;
  if (!d || !parts) return;
  if (holding) return letGo();
  if (d.drag) { // phones: swipe to the other half of the spread
    const dx = e.clientX - d.x;
    if (place === "Binder" && onePage() && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - d.y)) turnPage(dx < 0 ? 1 : -1);
    return;
  }
  const thing = pickNearSmiski(e.clientX, e.clientY, e.pointerType === "touch" ? 16 : 10);
  if (thing) thing.click(lastHit);
  else goHome();
});
ui.canvas.addEventListener("pointercancel", () => { pointer.down = null; letGo(); });
ui.canvas.addEventListener("pointerleave", () => { pointer.inside = false; });
addEventListener("keydown", (e) => {
  if (e.key === "Escape") goHome();
  if (e.key === "ArrowRight") turnPage(1);
  if (e.key === "ArrowLeft") turnPage(-1);
});

// ---------- Load and run ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  setLens();
  redraw(); // resizing clears the canvas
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
  binder = makeBinder({
    parts, hinge: HINGE, page: PAGE, renderer, camera, calm,
    on: { page: sound.page, land: sound.thud, redraw },
  });
  for (const id of Object.keys(SMISKIS)) {
    const b = bubbleOf(id);
    b.quaternion.identity();
    b.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(b).translate(b.position.clone().negate());
    Object.assign(b.userData, { min: size.min, max: size.max });
    b.visible = false;
    b.traverse((n) => { n.castShadow = n.receiveShadow = false; n.raycast = () => {}; n.renderOrder = 2; });
    // Draw the bubble last, over everything, so nothing can poke in front of the words.
    const first = parts[`${b.name}_Dot_2`];
    first.renderOrder = 1;
    first.onBeforeRender = (r) => r.clearDepth();
  }
  parts.Headphones.traverse((n) => { n.frustumCulled = false; });
  phonesRest.pos.copy(parts.Headphones.position);
  phonesRest.quat.copy(parts.Headphones.quaternion);
  scene.add(gltf.scene);
  scene.updateMatrixWorld(true);
  gltf.scene.traverse((n) => { if (n.isMesh) meshes.push(n); });
  renderer.shadowMap.needsUpdate = true;

  // Opening view comes from Cam_Start in Blender; orbit around the middle of the desk.
  home.pos.copy(parts.Cam_Start.position);
  const dir = V(0, 0, -1).applyQuaternion(parts.Cam_Start.quaternion);
  home.target.copy(home.pos).addScaledVector(dir, home.pos.length() * 0.95);
  Object.assign(view, { pos: home.pos.clone(), target: home.target.clone() });

  for (const thing of Object.values(THINGS)) {
    if (!thing.label) continue;
    const b = document.createElement("button");
    b.type = "button";
    const text = () => (typeof thing.label === "function" ? thing.label() : thing.label);
    b.textContent = text();
    b.addEventListener("click", () => { thing.click(); b.textContent = text(); });
    ui.buttons.append(b);
  }
  try { sound.prepare(); } catch (e) { console.warn(e); } // the desk works without sound
  ui.loading.remove();
  renderer.setAnimationLoop(frame);
  // Load the site now, at its final size but invisible, so opening the monitor only has to fade it in.
  closeMonitor();
  ui.monitor.hidden = false; // older saved copies of index.html have it hidden
  placeMonitor(monitorView());
  ui.monitor.src = "home.html?v=10";
}, undefined, (e) => {
  console.error(e);
  ui.loading.innerHTML = 'The desk didn\'t load. <a href="home.html">Go to the site</a>';
});

let last = 0;
const drawnFrom = new THREE.Matrix4(), drawnLens = new THREE.Matrix4(); // the camera in the last picture
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  // Checked before stepping, so an animation's last step is drawn too.
  let moved = false;
  for (const id of running.keys()) if (id !== "camera") moved = true;
  for (const [id, a] of [...running]) {
    a.time += dt;
    const t = Math.min(a.time / a.length, 1);
    a.step(t);
    if (t === 1 && running.get(id) === a) {
      running.delete(id);
      a.done(true);
      pointer.moved = true; // what's under a resting mouse may be clickable now
    }
  }
  if (moveBinder(dt)) moved = true;
  if (place === "home" && !running.has("camera")) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 8);
    orbit.yaw += (orbit.toYaw - orbit.yaw) * k;
    orbit.pitch += (orbit.toPitch - orbit.pitch) * k;
    if (Math.abs(orbit.toYaw - orbit.yaw) < SETTLED) orbit.yaw = orbit.toYaw;
    if (Math.abs(orbit.toPitch - orbit.pitch) < SETTLED) orbit.pitch = orbit.toPitch;
    const v = homeView();
    view.pos.copy(v.pos);
    view.target.copy(v.target);
  }
  camera.position.copy(view.pos);
  camera.lookAt(view.target);
  camera.updateMatrixWorld();
  placeHeadphones();
  followHead();
  if (pointer.moved) { pointer.moved = false; hover(); }

  const panned = !drawnFrom.equals(camera.matrixWorld) || !drawnLens.equals(camera.projectionMatrix);
  if (!moved && !panned && !stale) return;
  if (moved || (panned && phones.worn > 0)) renderer.shadowMap.needsUpdate = true; // worn headphones follow the camera
  stale = false;
  drawnFrom.copy(camera.matrixWorld);
  drawnLens.copy(camera.projectionMatrix);
  renderer.render(scene, camera);
}

// Handy in the browser console: desk.click("Binder")
window.desk = { camera, redraw, click: (name) => THINGS[name].click(), home: goHome, parts: () => parts, state: () => ({ bubble: bubble?.name ?? null, place, page: binder?.turned(), open: binder?.isOpen(), cards: binder?.loaded(), previews: binder?.previews(), busy: running.size, found: found.size, phones: phones.worn }) };
