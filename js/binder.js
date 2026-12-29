// The pages inside the card binder. The cards themselves are listed in data/cards.js.
import * as THREE from "../vendor/three.min.js";
import { CARDS } from "../data/cards.js";

const PER_SIDE = 9;
const SHEETS = Math.ceil(CARDS.length / (PER_SIDE * 2));
const STEPS = 28; // how finely a page can bend
const GAP = 0.0004; // between stacked pages
const CARD = { w: 0.063, h: 0.088, stepX: 0.069, stepY: 0.0965, x: 0.127 }; // meters; x is the middle column, from the rings
const PAPER = "#3a3e46";
const RINGS = [-0.11, 0, 0.11];

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (t) => Math.min(Math.max(t, 0), 1);

// ---------- Drawing a side: nine pockets on one picture ----------
function loadImage(card) {
  const img = new Image();
  img.src = `assets/cards/${card.file}`;
  return img.decode().then(() => img, () => null);
}

function drawSide(side, page, images) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(1440, devicePixelRatio > 1 || innerWidth > 1500 ? 1440 : 1200);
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
    g.arc(fromRings(0.017), (page.h / 2 + y) * px, 0.0042 * px, 0, 7);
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
    if (!images?.[i]) continue;
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, w * 0.052);
    g.clip();
    g.drawImage(images[i], x, y, w, h);
    g.restore();
  }
  return canvas;
}

// ---------- The sheets ----------
export function makePages(parent, hinge, page, renderer) {
  const index = [], backIndex = [];
  for (let i = 0; i < STEPS; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3; // a, c far edge; b, d near edge
    index.push(a, b, c, c, b, d);
    backIndex.push(a, c, b, c, d, b);
  }

  // One face of a sheet. Both faces share the same points.
  function face(position, isBack) {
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
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: PAPER, roughness: 0.6 }));
    mesh.castShadow = !isBack;
    mesh.receiveShadow = true;
    return mesh;
  }

  const sheets = Array.from({ length: SHEETS }, (_, i) => {
    const position = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3);
    const sheet = { i, t: 0, to: 0, position, node: new THREE.Group(), faces: [face(position, false), face(position, true)] };
    sheet.node.add(...sheet.faces);
    sheet.node.position.copy(hinge);
    sheet.node.visible = false;
    parent.add(sheet.node);
    pose(sheet, 0);
    return sheet;
  });

  // t: 0 flat on the right, 1 flat on the left. The outer edge trails behind, so the page curls.
  function pose(sheet, t) {
    sheet.t = t;
    const { position, i } = sheet;
    const [front, back] = sheet.faces.map((f) => f.geometry.attributes.normal);
    const curl = Math.sin(Math.PI * t) * 0.9, over = smooth(t);
    const y0 = (1 - over) * (SHEETS - i) * GAP + over * (i + 1) * GAP;
    let x = 0, y = 0;
    for (let k = 0; k <= STEPS; k++) {
      const s = k / STEPS;
      const angle = Math.PI * t - curl * (s - 0.4);
      if (k > 0) {
        x += (Math.cos(angle) * page.w) / STEPS;
        y += (Math.sin(angle) * page.w) / STEPS;
      }
      // Turned pages sag onto the open cover, which lies lower than the paper stack.
      const sag = over * 0.013 * smooth(s);
      position.setXYZ(k * 2, x, y0 + y - sag, -page.h / 2);
      position.setXYZ(k * 2 + 1, x, y0 + y - sag, page.h / 2);
      const nx = -Math.sin(angle), ny = Math.cos(angle);
      for (const v of [k * 2, k * 2 + 1]) {
        front.setXYZ(v, nx, ny, 0);
        back.setXYZ(v, -nx, -ny, 0);
      }
    }
    position.needsUpdate = front.needsUpdate = back.needsUpdate = true;
  }

  // ---------- Pictures: only the pages near the open one are kept ----------
  let current = 0; // sheets turned to the left
  let shown = false;
  const loaded = new Map(); // side number -> texture, or null while loading

  function paint(side, canvas) {
    const mat = sheets[side >> 1].faces[side % 2].material;
    const map = canvas && new THREE.CanvasTexture(canvas);
    if (map) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    mat.map?.dispose();
    mat.map = map;
    mat.color.set(map ? "#ffffff" : PAPER);
    mat.needsUpdate = true;
    return map;
  }

  function loadNear() {
    const left = current * 2 - 1; // the two sides facing you are left and left + 1
    for (const side of [...loaded.keys()]) {
      if (side >= left - 4 && side <= left + 5) continue;
      if (loaded.get(side)) paint(side, null);
      loaded.delete(side);
    }
    for (const side of [left + 1, left, left + 2, left + 3, left - 1, left - 2]) {
      if (side < 0 || side >= SHEETS * 2 || loaded.has(side)) continue;
      loaded.set(side, null);
      paint(side, drawSide(side, page)); // empty pockets until the cards arrive
      Promise.all(CARDS.slice(side * PER_SIDE, (side + 1) * PER_SIDE).map(loadImage)).then((images) => {
        if (loaded.get(side) === null) loaded.set(side, paint(side, drawSide(side, page, images)));
      });
    }
  }

  // Hide sheets buried under others.
  function sort() {
    let low = current, high = current - 1;
    for (const s of sheets) {
      if (s.t === s.to) continue;
      low = Math.min(low, s.i);
      high = Math.max(high, s.i);
    }
    for (const s of sheets) s.node.visible = shown && s.i >= low - 1 && s.i <= high + 1;
  }

  function move(sheet, to, animate, length) {
    const from = sheet.t;
    sheet.to = to;
    animate(`sheet${sheet.i}`, length, (t) => {
      pose(sheet, t === 1 ? to : from + (to - from) * t);
      sort();
    }, (t) => clamp(smooth(t)));
    sort();
  }

  return {
    turned: () => current,
    loaded: () => [...loaded].filter(([, map]) => map).map(([side]) => side),
    show() { shown = true; loadNear(); sort(); },
    hide() { shown = false; sort(); },
    // way: 1 forward, -1 back. False when there is no page to turn.
    turn(way, animate) {
      const sheet = sheets[way > 0 ? current : current - 1];
      if (!sheet) return false;
      current += way;
      loadNear();
      move(sheet, way > 0 ? 1 : 0, animate, 0.85);
      return true;
    },
    close(animate) {
      current = 0;
      for (const s of sheets) if (s.t > 0) move(s, 0, animate, 0.6);
    },
  };
}
