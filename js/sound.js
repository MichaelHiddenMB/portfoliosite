// Everything except the keyboard is made in the browser.
// To use your own song instead, put it in assets/audio/ and set its path here:
const SONG = ""; // e.g. "assets/audio/song.mp3"

let ctx, master, music, timer, audio;

function start() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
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

let noiseBuffer;
function hiss(at, length, gain, freq, out = master) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noiseBuffer;
  f.type = "bandpass";
  f.frequency.value = freq;
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  s.connect(f).connect(g).connect(out);
  s.start(at, Math.random() * 0.5, length + 0.05);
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

// ---------- Headphone music: a mellow loop, 76 bpm ----------
const BEAT = 60 / 76;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const CHORDS = [ // bass note, then the chord
  [41, 57, 60, 64, 67], // Fmaj9
  [40, 55, 59, 62, 67], // Em7
  [38, 57, 60, 64, 65], // Dm9
  [43, 57, 59, 62, 65], // G13
];
const SCALE = [72, 74, 76, 79, 81, 84];

function playBar(bar, t) {
  const [bass, ...chord] = CHORDS[bar % 4];
  const swing = BEAT * 0.08;
  for (const [beat, vol] of [[0, 1], [2.5, 0.6]]) {
    chord.forEach((n, i) => {
      const at = t + beat * BEAT + i * 0.012;
      note(hz(n), at, BEAT * 2.4, { type: "triangle", gain: 0.05 * vol, out: music });
      note(hz(n) * 2.003, at, BEAT * 1.2, { gain: 0.014 * vol, out: music });
    });
  }
  for (const beat of [0, 1.5, 2.5]) note(hz(bass), t + beat * BEAT, BEAT * 0.9, { gain: 0.2, out: music });
  for (const beat of [0, 2.5]) note(120, t + beat * BEAT, 0.22, { gain: 0.38, attack: 0.003, bend: 0.35, out: music });
  for (const beat of [1, 3]) hiss(t + beat * BEAT + 0.012, 0.16, 0.3, 1500, music);
  for (let i = 0; i < 8; i++) hiss(t + (i / 2) * BEAT + (i % 2 ? swing : 0), 0.04, i % 2 ? 0.07 : 0.12, 5200, music);
  let step = Math.floor(Math.random() * SCALE.length);
  for (let i = 0; i < 8; i++) {
    if (Math.random() > (bar % 4 === 3 ? 0.55 : 0.34)) continue;
    step = Math.max(0, Math.min(SCALE.length - 1, step + Math.floor(Math.random() * 3) - 1));
    note(hz(SCALE[step]), t + (i / 2) * BEAT + (i % 2 ? swing : 0), BEAT * 1.1, { gain: 0.055, out: music });
  }
}

export function playMusic() {
  start();
  stopMusic();
  if (SONG) {
    audio = new Audio(SONG);
    audio.loop = true;
    audio.play().catch((e) => console.warn("Could not play", SONG, e));
    return;
  }
  music = ctx.createGain();
  music.gain.setValueAtTime(0.0001, ctx.currentTime);
  music.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2);
  const warm = ctx.createBiquadFilter();
  warm.type = "lowpass";
  warm.frequency.value = 3200;
  music.connect(warm).connect(master);

  let bar = 0;
  let next = ctx.currentTime + 0.15;
  const schedule = () => {
    // Background tabs slow timers down, so stay a few seconds ahead.
    if (next < ctx.currentTime) next = ctx.currentTime + 0.1;
    while (next < ctx.currentTime + 4) {
      playBar(bar++, next);
      next += BEAT * 4;
    }
  };
  schedule();
  timer = setInterval(schedule, 500);
}

export function stopMusic() {
  clearInterval(timer);
  if (audio) { audio.pause(); audio = null; }
  if (music) {
    const old = music;
    old.gain.cancelScheduledValues(ctx.currentTime);
    old.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
    setTimeout(() => old.disconnect(), 900);
    music = null;
  }
}
