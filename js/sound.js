// Sounds for the desk. The song that plays in the headphones:
const SONG = "assets/audio/headphonesmusic.mp3";
const SONG_VOLUME = 0.8; // 0 to 1

let ctx, master, song, songGain;

// Starting the browser's audio can freeze the page for over 100 ms, so js/desk.js does it while the desk loads.
// It stays silent until the first click.
export function prepare() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
}

function start() {
  prepare();
  if (ctx.state === "suspended") ctx.resume();
}

function note(freq, at, length, { type = "sine", gain = 0.1, attack = 0.01, out = master, bend = 1 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (bend !== 1) o.frequency.exponentialRampToValueAtTime(freq * bend, at + length);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + length + 0.05);
}

// ---------- Little clicks and pops ----------
export function pop(pitch = 1) {
  start();
  note(300 * pitch, ctx.currentTime, 0.12, { gain: 0.14, attack: 0.004, bend: 1.7 });
}

export function thud() {
  start();
  note(150, ctx.currentTime, 0.16, { gain: 0.2, attack: 0.004, bend: 0.5 });
}

// A binder page turning: a short breath of filtered noise.
export function page() {
  start();
  const length = 0.4, at = ctx.currentTime;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI) ** 2;
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(1400, at);
  filter.frequency.exponentialRampToValueAtTime(3800, at + length);
  g.gain.value = 0.16;
  source.connect(filter).connect(g).connect(master);
  source.start(at);
}

// ---------- Keyboard: real switches ----------
// "Wallhack K-001" by enxircy, recorded by Euphrao's stuff, CC BY 4.0
// https://mechvibes.com/sound-packs/wallhack-k-001
// One file, one key every 0.2 seconds: ten letters, then space, then enter.
const KEY_LENGTH = 0.2;
const LETTERS = 10, SPACE = 10, ENTER = 11;
const keyFile = fetch("assets/audio/keyboard.wav").then((r) => r.arrayBuffer()).catch(() => null);
let keySounds;

export async function typing() {
  start();
  keySounds ??= keyFile.then((data) => data && ctx.decodeAudioData(data));
  const buffer = await keySounds;
  if (!buffer) return;

  // A short burst: random letters, a space partway through, and enter to finish.
  const count = 7 + Math.floor(Math.random() * 4);
  const space = 3 + Math.floor(Math.random() * 3);
  let at = ctx.currentTime + 0.01, last = -1;
  for (let i = 0; i <= count; i++) {
    let k = Math.floor(Math.random() * LETTERS);
    if (k === last) k = (k + 1) % LETTERS;
    if (i === space) k = SPACE;
    if (i === count) k = ENTER;
    last = k;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = buffer;
    g.gain.value = 0.5 + Math.random() * 0.2;
    s.connect(g).connect(master);
    s.start(at, k * KEY_LENGTH, KEY_LENGTH);
    at += i === count - 1 ? 0.2 : 0.075 + Math.random() * 0.075;
  }
}

// ---------- Headphone music ----------
// Call this right in the click: browsers only allow music that a click has started,
// and the headphones take a moment to go on.
export function readyMusic() {
  start();
  if (!song) {
    song = new Audio(SONG);
    song.loop = true;
    songGain = ctx.createGain();
    ctx.createMediaElementSource(song).connect(songGain).connect(master);
  }
  songGain.gain.cancelScheduledValues(ctx.currentTime);
  songGain.gain.value = 0;
  song.play().catch(() => {}); // paused again straight away, so this always "fails"
  song.pause();
}

export function playMusic() {
  song.currentTime = 0;
  songGain.gain.setTargetAtTime(SONG_VOLUME, ctx.currentTime, 0.25);
  song.play().catch((e) => console.warn("Could not play", SONG, e));
}

export function stopMusic() {
  if (!song) return;
  songGain.gain.cancelScheduledValues(ctx.currentTime);
  songGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
  setTimeout(() => { if (songGain.gain.value < 0.02) song.pause(); }, 700);
}
