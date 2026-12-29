// The card binder: its cover and pages, and how they move when dragged.
// The cards themselves are listed in data/cards.js.
import * as THREE from "../vendor/three.min.js";
import { CARDS } from "../data/cards.js";

const PER_SIDE = 9;
const SHEETS = Math.ceil(CARDS.length / (PER_SIDE * 2));
const STEPS = 28; // how finely a page can bend
const GAP = 0.0004; // between stacked pages
const CARD = { w: 0.063, h: 0.088, stepX: 0.069, stepY: 0.0965, x: 0.127 }; // meters; x is the middle column, from the rings
const PAPER = "#3a3e46";
const RINGS = [-0.11, 0, 0.11];
const HOLE = 0.017; // from the hinge; same as the ring radius in blender/build_desk.py

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.min(Math.max(t, 0), 1);

// ---------- Drawing a side: nine pockets on one picture ----------
const PREVIEW = { file: "assets/card-previews.webp", cols: 15, w: 105, h: 147 }; // made by tools/card_previews.py
const PREVIEW_WIDTH = 480; // pixels across a page drawn from the previews

// Tries a few times before giving up, so one dropped connection doesn't lose a card.
async function download(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return await r.blob();
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((done) => setTimeout(done, 400 * 2 ** attempt));
    }
  }
}

// images are the sharp cards, previews the small ones all on one picture; either can be missing.
function drawSide(side, page, width, images, previews) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  const px = canvas.width / page.w; // pixels per meter
  canvas.height = Math.round(page.h * px);
  const g = canvas.getContext("2d");
  g.fillStyle = PAPER;
  g.fillRect(0, 0, canvas.width, canvas.height);

  const back = side % 2 === 1; // the rings are on the right on the back of a sheet
  const fromRings = (x) => (back ? page.w - x : x) * px;
  g.fillStyle = "#16181c";
  for (const y of RINGS) {
    g.beginPath();
    g.arc(fromRings(HOLE), (page.h / 2 + y) * px, 0.0046 * px, 0, 7);
    g.fill();
  }
  for (let i = 0; i < PER_SIDE; i++) {
    const w = CARD.w * px, h = CARD.h * px, edge = 0.0016 * px;
    const x = fromRings(CARD.x) + ((i % 3) - 1) * CARD.stepX * px - w / 2;
    const y = (page.h / 2 + (Math.floor(i / 3) - 1) * CARD.stepY) * px - h / 2;
    g.fillStyle = "#24272d"; // the pocket
    g.beginPath();
    g.roundRect(x - edge, y - edge, w + edge * 2, h + edge * 2, w * 0.07);
    g.fill();
    const card = CARDS[side * PER_SIDE + i], sharp = images?.[i];
    if (!card || !(sharp || previews)) continue;
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, w * 0.052);
    g.clip();
    if (sharp) g.drawImage(sharp, x, y, w, h);
    else {
      const n = parseInt(card.file, 10) - 1, { cols, w: pw, h: ph } = PREVIEW;
      g.drawImage(previews, (n % cols) * pw, Math.floor(n / cols) * ph, pw, ph, x, y, w, h);
    }
    g.restore();
  }
  return canvas;
}

// ---------- Cover and sheets ----------
// Each is a "leaf": t is 0 lying on the right, 1 turned over to the left.
// hinge and page are in the Binder node's own space. on = { page, land, redraw }: page and land are for sounds,
// redraw is for when a picture changes.
export function makeBinder({ parts, hinge, page, renderer, camera, calm, on }) {
  const parent = parts.Binder;
  const index = [], backIndex = [];
  for (let i = 0; i < STEPS; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3; // a, c far edge; b, d near edge
    index.push(a, b, c, c, b, d);
    backIndex.push(a, c, b, c, d, b);
  }

  function texture(canvas) {
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return map;
  }
  const empty = [texture(drawSide(0, page, PREVIEW_WIDTH)), texture(drawSide(1, page, PREVIEW_WIDTH))]; // shown until the previews arrive

  // One face of a sheet. Both faces share the same points.
  function face(sheet, position, isBack) {
    const count = (STEPS + 1) * 2;
    const geo = new THREE.BufferGeometry();
    const uv = new Float32Array(count * 2);
    for (let i = 0; i <= STEPS; i++) {
      const u = isBack ? 1 - i / STEPS : i / STEPS;
      uv.set([u, 1, u, 0], i * 4);
    }
    geo.setAttribute("position", position);
    geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(isBack ? backIndex : index);
    // Big enough for any pose, so clicks and culling keep working while it turns.
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), page.w + page.h);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: empty[+isBack], roughness: 0.6 }));
    mesh.castShadow = !isBack;
    mesh.receiveShadow = true;
    mesh.userData.leaf = sheet;
    return mesh;
  }

  const leaf = (extra) => ({ t: 0, to: 0, speed: 0, bend: 0, held: null, ...extra });
  const sheets = Array.from({ length: SHEETS }, (_, i) => {
    const position = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3);
    const sheet = leaf({ i, width: page.w, hingeX: hinge.x, stiffness: 10, position, node: new THREE.Group() });
    sheet.faces = [face(sheet, position, false), face(sheet, position, true)];
    sheet.node.add(...sheet.faces);
    sheet.node.position.copy(hinge);
    sheet.node.visible = false;
    parent.add(sheet.node);
    sheet.pose = () => poseSheet(sheet);
    sheet.trace = (t, visit) => traceSheet(sheet, t, visit);
    sheet.pose();
    return sheet;
  });

  // Walks along a sheet from the hinge out, giving each point and the angle there.
  // It bows behind its own motion and droops a little under its own weight.
  function traceSheet(sheet, t, visit) {
    const lift = Math.sin(Math.PI * t), droop = 0.3 * Math.cos(Math.PI * t), over = smooth(t);
    const y0 = (1 - over) * (SHEETS - sheet.i) * GAP + over * (sheet.i + 1) * GAP;
    let x = 0, y = 0;
    for (let k = 0; k <= STEPS; k++) {
      const s = k / STEPS;
      const angle = Math.PI * t - lift * (sheet.bend * (s - 0.4) + droop * s);
      if (k > 0) {
        x += (Math.cos(angle) * page.w) / STEPS;
        y += (Math.sin(angle) * page.w) / STEPS;
      }
      // Turned pages sag onto the open cover, which lies lower than the paper stack.
      const tuck = k ? 0 : -0.002; // reaches just past the fold, so no gap shows between two pages
      visit(k, x + Math.cos(angle) * tuck, y0 + y + Math.sin(angle) * tuck - over * 0.013 * smooth(s), angle);
    }
  }

  function poseSheet(sheet) {
    const { position } = sheet;
    const [front, back] = sheet.faces.map((f) => f.geometry.attributes.normal);
    traceSheet(sheet, sheet.t, (k, x, y, angle) => {
      const nx = -Math.sin(angle), ny = Math.cos(angle);
      position.setXYZ(k * 2, x, y, -page.h / 2);
      position.setXYZ(k * 2 + 1, x, y, page.h / 2);
      for (const v of [k * 2, k * 2 + 1]) {
        front.setXYZ(v, nx, ny, 0);
        back.setXYZ(v, -nx, -ny, 0);
      }
    });
    position.needsUpdate = front.needsUpdate = back.needsUpdate = true;
  }

  const coverNode = parts.Binder_Cover, coverY = coverNode.position.y;
  const cover = leaf({ width: 0.27, hingeX: coverNode.position.x, stiffness: 8 });
  cover.pose = () => {
    coverNode.rotation.z = Math.PI * 0.985 * cover.t;
    // The spine is as thick as the binder, so the cover drops to the desk as it turns.
    coverNode.position.y = coverY - 0.036 * cover.t;
    parts.Binder_Spine_Hinge.scale.y = 1 - 0.45 * cover.t; // out of the way of the turned pages
  };
  const leaves = [cover, ...sheets]; // in order: each one must stay ahead of the next

  // Where a point on a leaf (s: 0 hinge, 1 outer edge) shows on screen, left to right, at a given t.
  const spot = new THREE.Vector3();
  function screenX(l, t, s, z) {
    if (l === cover) {
      const a = Math.PI * 0.985 * t;
      spot.set(l.hingeX + Math.cos(a) * s * l.width, coverY - 0.036 * t + Math.sin(a) * s * l.width, z);
    } else {
      const at = Math.round(s * STEPS);
      l.trace(t, (k, x, y) => { if (k === at) spot.set(hinge.x + x, hinge.y + y, z); });
    }
    return parent.localToWorld(spot).project(camera).x;
  }

  // ---------- Pictures ----------
  // Every side gets a small preview that stays. Only the sides near the open one also get a sharp picture.
  let current = 0; // sheets turned to the left
  const sharpWidth = devicePixelRatio > 1 || innerWidth > 1500 ? 1440 : 1200;
  const loaded = new Map(); // side number -> sharp texture, or null while loading
  const small = new Map(); // side number -> preview texture
  const ready = []; // sides whose cards are here, waiting for a calm frame to be drawn
  let previews = null; // the picture with every small card
  let tidy = false; // the binder is closing: go back to the first pages once it's shut

  const materialOf = (side) => sheets[side >> 1].faces[side % 2].material;
  const facing = (side) => side === current * 2 - 1 || side === current * 2;
  const away = (side) => Math.abs(side - (current * 2 - 0.5));

  // Card files, each downloaded once and kept. The ones nearest the open page go first.
  const files = new Map(); // card -> promise of its file
  const waiting = [];
  let busy = 0;
  function fetchCard(card, side) {
    if (!files.has(card)) {
      files.set(card, new Promise((done, fail) => waiting.push({ card, side, done, fail })));
      nextDownload();
    }
    return files.get(card);
  }
  function nextDownload() {
    while (busy < 6 && waiting.length) {
      let best = 0;
      waiting.forEach((w, i) => { if (away(w.side) < away(waiting[best].side)) best = i; });
      const [{ card, done, fail }] = waiting.splice(best, 1);
      busy++;
      download(`assets/cards/${card.file}`)
        .then(done, (e) => { files.delete(card); fail(e); }) // forgotten, so it's tried again next time
        .finally(() => { busy--; nextDownload(); });
    }
  }

  const cardsOn = (side) => CARDS.slice(side * PER_SIDE, (side + 1) * PER_SIDE);

  function loadSide(side) {
    if (side < 0 || side >= SHEETS * 2 || loaded.has(side)) return;
    loaded.set(side, null);
    // Decoded in the background, so drawing it later doesn't hold up the animation.
    const images = cardsOn(side).map((card) => fetchCard(card, side).then((file) => createImageBitmap(file)).catch(() => null));
    Promise.all(images).then((images) => ready.push({ side, images }));
  }

  function loadNear() {
    const left = current * 2 - 1; // the two sides facing you are left and left + 1
    for (const side of [...loaded.keys()]) {
      if (side >= left - 4 && side <= left + 5) continue;
      materialOf(side).map = small.get(side) ?? empty[side % 2];
      loaded.get(side)?.dispose();
      loaded.delete(side);
    }
    for (const side of [left + 1, left, left + 2, left + 3, left - 1, left - 2, left + 4, left - 3]) loadSide(side);
  }

  // Once the binder is in use, fetch the rest of the cards too, so later pages are ready.
  function loadAll() {
    for (let side = 0; side < SHEETS * 2; side++) for (const card of cardsOn(side)) fetchCard(card, side).catch(() => {});
  }

  // Drawing a sharp side takes a few milliseconds, so it waits until nothing is moving, unless you're looking at it.
  function drawReady(moving) {
    const i = ready.findIndex(({ side }) => !moving || facing(side));
    if (i < 0) return;
    const [{ side, images }] = ready.splice(i, 1);
    if (loaded.get(side) === null) { // otherwise no longer needed, or already drawn
      const map = texture(drawSide(side, page, sharpWidth, images, previews));
      renderer.initTexture(map);
      loaded.set(side, map);
      materialOf(side).map = map;
      on.redraw();
    }
    for (const image of images) image?.close();
  }

  // Previews are quick to draw: one per frame, nearest first.
  function drawPreview() {
    if (!previews || small.size === SHEETS * 2) return;
    let side = -1;
    for (let s = 0; s < SHEETS * 2; s++) if (!small.has(s) && (side < 0 || away(s) < away(side))) side = s;
    const map = texture(drawSide(side, page, PREVIEW_WIDTH, null, previews));
    renderer.initTexture(map);
    small.set(side, map);
    if (!loaded.get(side)) materialOf(side).map = map;
    on.redraw();
  }

  // Get the previews before anyone opens the binder. The sharp first pages wait until someone heads for it.
  const previewsHere = download(PREVIEW.file).then((file) => createImageBitmap(file)).then((image) => { previews = image; }, console.warn);

  // ---------- Motion ----------
  const isMoving = (l) => l.held || l.t !== l.to || l.speed !== 0;

  function step(l, dt) {
    const before = l.t;
    if (l.held) {
      l.t += (l.held.want - l.t) * (calm ? 1 : 1 - Math.exp(-dt * 20));
      l.speed += ((l.t - before) / dt - l.speed) * (1 - Math.exp(-dt * 25));
    } else if (calm) {
      l.t = l.to;
      l.speed = 0;
    } else {
      // A spring that eases to rest without bouncing, starting from whatever speed the hand left it with.
      const w = l.stiffness, gap = l.t - l.to, c = l.speed + w * gap, e = Math.exp(-w * dt);
      l.t = l.to + (gap + c * dt) * e;
      l.speed = (l.speed - w * c * dt) * e;
      if (Math.abs(l.t - l.to) < 0.0006 && Math.abs(l.speed) < 0.02) { l.t = l.to; l.speed = 0; }
    }
    if (l.t < 0 || l.t > 1) { l.t = clamp(l.t); l.speed = 0; }
    const bend = Math.min(Math.max(l.speed * 0.28, -0.8), 0.8);
    l.bend += (bend - l.bend) * (1 - Math.exp(-dt * 12));
    if ((before < 0.5) !== (l.t < 0.5) && l !== cover) on.page();
    if (l === cover && before !== l.t && (l.t < 0.02 ? before >= 0.02 : l.t > 0.98 && before <= 0.98)) on.land();
  }

  // Says whether anything moved.
  function tick(dt) {
    if (dt <= 0) return false;
    const moving = leaves.filter(isMoving);
    for (const l of moving) step(l, dt);
    // Pages can't pass through each other: the one behind gives way.
    for (let i = 0; i < leaves.length - 1; i++) {
      const a = leaves[i], b = leaves[i + 1];
      if (a.t >= b.t) continue;
      if (b.held || a.to === 0) a.t = b.t;
      else b.t = a.t;
    }
    for (const l of moving) l.pose();
    drawPreview();
    drawReady(moving.length > 0);
    if (tidy && cover.t === 0) { tidy = false; loadNear(); }

    // Hide sheets buried under others.
    let low = current, high = current - 1;
    for (const s of sheets) {
      if (!isMoving(s)) continue;
      low = Math.min(low, s.i);
      high = Math.max(high, s.i);
    }
    for (const s of sheets) s.node.visible = cover.t > 0 && s.i >= low - 1 && s.i <= high + 1;
    return moving.length > 0;
  }

  // Finish a turn (to: 0 right, 1 left) and count it.
  function settle(l, to) {
    l.held = null;
    l.to = to;
    if (l !== cover) current = to ? l.i + 1 : l.i;
    else if (!to) return close();
    else { tidy = false; loadAll(); }
    loadNear();
  }

  function close() {
    current = 0;
    tidy = true;
    for (const l of leaves) { l.held = null; l.to = 0; }
  }

  return {
    tick,
    close,
    prepare() { previewsHere.then(loadNear); },
    open() { settle(cover, 1); },
    isOpen: () => cover.to === 1,
    turned: () => current,
    loaded: () => [...loaded].filter(([, map]) => map).map(([side]) => side),
    previews: () => [...small.keys()],
    leaves,
    // way: 1 forward, -1 back. False when there is no page to turn.
    turn(way) {
      const sheet = sheets[way > 0 ? current : current - 1];
      if (!sheet) return false;
      settle(sheet, way > 0 ? 1 : 0);
      return true;
    },
    // The leaf under a hit: the page itself if it is mid-turn, otherwise the top one on that side.
    leafAt(hit) {
      const l = hit.object.userData.leaf;
      if (l && isMoving(l)) return l;
      if (cover.to === 0) return cover;
      const right = parent.worldToLocal(spot.copy(hit.point)).x > hinge.x;
      return right ? sheets[current] ?? null : sheets[current - 1] ?? cover;
    },
    // A tap lifts the page a little and lets it fall, to show it can be picked up.
    nudge(l) {
      if (!l.held) l.speed = l.to ? -1.6 : 1.6;
    },
    // Hold a leaf at the point that was hit; x is the pointer, -1 to 1 across the screen.
    grab(l, hit, x) {
      const at = parent.worldToLocal(spot.copy(hit.point));
      const s = Math.min(Math.max(Math.hypot(at.x - l.hingeX, l.t > 0.02 && l.t < 0.98 ? at.y - hinge.y : 0) / l.width, 0.4), 1);
      l.held = { s, z: at.z, x, from: l.t, start: l.to, want: l.t };
    },
    // Find the turn that puts the held point under the pointer.
    drag(l, x) {
      const { held } = l;
      const N = 48, right = screenX(l, 0, held.s, held.z), left = screenX(l, 1, held.s, held.z);
      let want = x >= right ? 0 : x <= left ? 1 : null;
      if (want === null) {
        let best = Infinity, before = right;
        for (let i = 1; i <= N; i++) {
          const now = screenX(l, i / N, held.s, held.z);
          if ((before - x) * (now - x) <= 0 && before !== now) {
            const t = (i - 1 + (before - x) / (before - now)) / N;
            if (Math.abs(t - l.t) < best) { best = Math.abs(t - l.t); want = t; }
          }
          before = now;
        }
      }
      // Ease in over the first bit of the drag, so the page peels up instead of jumping.
      const grip = clamp(Math.abs(x - held.x) / (0.16 * (right - left)));
      held.want = held.from + ((want ?? l.t) - held.from) * grip;
    },
    // Let go: it falls to whichever side it was heading for. Returns 1 or 0, the side it lands on.
    release(l) {
      const heading = l.t + l.speed * 0.16;
      const to = l.held.start ? (heading < 0.65 ? 0 : 1) : (heading > 0.35 ? 1 : 0);
      settle(l, to);
      return to;
    },
  };
}
