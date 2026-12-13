'use strict';
/* =====================================================================
   ECHO GARDEN – THE WORLD OF LOST SOUNDS        CREATED BY FIRNAS
   Sections: helpers | worlds | save | audio | particles | platform |
   level | player | echo | camera | UI | game (update + drawing)
   ===================================================================== */
const W = 960, H = 540, GY = 430;            // screen size, ground height
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Seeded random generator: same seed = same level every time
function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = n => rng(Math.floor(n) * 7919 + 3)();
// Soft glowing circle (draw with 'lighter' blending)
function glow(c, x, y, r, col, a = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
}

/* ---------- The five worlds: colours, gravity, darkness, music scale ---------- */
const WORLDS = [
  { name: 'Whispering Forest', sky: ['#081028', '#17413f'], glow: '#7dffb0', gold: '#ffd27a', ground: '#16352c', grass: '#3fe08a', lay: ['#0d2230', '#0f3a3a', '#134a40'], g: 1, dark: false, base: 196, scale: [0, 3, 5, 7, 10] },
  { name: 'The Crystal Caves', sky: ['#0b0620', '#2a1458'], glow: '#c78bff', gold: '#ffe08a', ground: '#2a1a4a', grass: '#a56bff', lay: ['#150a33', '#221048', '#33196a'], g: 1, dark: true, base: 174, scale: [0, 2, 3, 7, 8] },
  { name: 'The Forgotten City', sky: ['#07142c', '#2b3550'], glow: '#ffcf6b', gold: '#ffe9a8', ground: '#2a3040', grass: '#ffb347', lay: ['#0c1a30', '#142540', '#1d3350'], g: 1, dark: false, base: 220, scale: [0, 2, 4, 7, 9] },
  { name: 'The Silent Ocean', sky: ['#021a3a', '#04506a'], glow: '#4df0ff', gold: '#bff6ff', ground: '#0d3b4f', grass: '#37d6c8', lay: ['#032a46', '#05405c', '#07566e'], g: 0.55, dark: true, base: 147, scale: [0, 2, 5, 7, 9] },
  { name: 'The Heart of Echo', sky: ['#120626', '#4a1a4f'], glow: '#ff7de0', gold: '#ffe9a8', ground: '#3a1a4a', grass: '#ff7de0', lay: ['#1d0a38', '#2e1050', '#44186a'], g: 0.8, dark: false, base: 165, scale: [0, 3, 7, 10, 12] }
];

/* ---------- Save game (localStorage) ---------- */
const Save = {
  d: { unlocked: 1, best: {}, mus: 0.5, sfx: 0.7 },
  load() { try { Object.assign(this.d, JSON.parse(localStorage.getItem('echoGardenSave') || '{}')); } catch (e) { } },
  store() { try { localStorage.setItem('echoGardenSave', JSON.stringify(this.d)); } catch (e) { } }
};
Save.load();

/* ---------- AudioManager: every sound is made with the Web Audio API ---------- */
class AudioManager {
  constructor() { this.ctx = null; this.iv = null; this.n = 0; }
  init() {
    if (!this.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx = new A(); }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  // One note: frequency, length, wave type, volume, pitch slide, delay, bus ('sfx' or 'mus')
  tone(f, d, type, v, slide = 0, delay = 0, bus = 'sfx') {
    if (!this.ctx) return;
    const vol = v * (bus === 'mus' ? Save.d.mus : Save.d.sfx); if (vol < 0.002) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + 0.05);
  }
  sfx(n) {
    const t = (f, d, ty, v, s, dl) => this.tone(f, d, ty, v, s, dl);
    switch (n) {
      case 'jump': t(320, .18, 'square', .07, 380); break;
      case 'land': t(110, .1, 'sine', .15, -50); break;
      case 'step': t(90 + Math.random() * 30, .06, 'triangle', .06, -30); break;
      case 'crystal': t(880, .12, 'sine', .15); t(1320, .18, 'sine', .12, 0, .07); break;
      case 'frag': [523, 659, 784, 1047].forEach((f, i) => t(f, .35, 'triangle', .18, 0, i * .09)); break;
      case 'echo': t(180, .9, 'sine', .3, 700); t(360, .7, 'triangle', .12, 500, .05); break;
      case 'reveal': t(660, .5, 'sine', .12, 300); break;
      case 'check': t(440, .2, 'triangle', .15); t(660, .3, 'triangle', .15, 0, .12); break;
      case 'door': t(130, .8, 'sawtooth', .1, 200); t(392, .6, 'triangle', .15, 0, .3); break;
      case 'die': t(380, .6, 'sawtooth', .14, -330); break;
      case 'warn': t(500, .15, 'square', .05); break;
      case 'blast': t(90, .35, 'sawtooth', .14, -50); break;
      case 'win': [392, 494, 587, 784, 988].forEach((f, i) => t(f, .6, 'triangle', .2, 0, i * .14)); break;
      case 'ui': t(600, .08, 'sine', .12); break;
    }
  }
  // Generative music: a slow drone + arpeggio in each world's own scale, plus environment chirps
  music(wi) {
    this.stop(); const T = WORLDS[wi]; this.n = 0;
    this.iv = setInterval(() => {
      if (!this.ctx) return;
      const n = this.n++, fr = T.base * Math.pow(2, T.scale[[0, 2, 1, 3, 4, 2, 3, 1][n % 8]] / 12);
      if (n % 16 === 0) this.tone(T.base / 2, 4.2, 'sine', .16, 0, 0, 'mus');
      if (n % 2 === 0) this.tone(fr * 2, .9, 'triangle', .09, 0, 0, 'mus');
      if (n % 8 === 5) this.tone(fr * 4, .5, 'sine', .04, 0, 0, 'mus');
      if (Math.random() < .18) this.tone(wi === 3 ? 900 + Math.random() * 600 : 2000 + Math.random() * 800, wi === 3 ? .12 : .05, 'sine', .03, wi === 3 ? -300 : 0, 0, 'mus');
    }, 300);
  }
  stop() { clearInterval(this.iv); this.iv = null; }
}

/* ---------- ParticleSystem: sparkles, dust, bursts ---------- */
class ParticleSystem {
  constructor() { this.a = []; }
  emit(x, y, n, col, sp = 100, life = .6, grav = 200, size = 3) {
    for (let i = 0; i < n; i++) {
      const an = Math.random() * 6.283, s = Math.random() * sp;
      this.a.push({ x, y, vx: Math.cos(an) * s, vy: Math.sin(an) * s - sp * .3, l: life * (.5 + Math.random() * .5), m: life, col, g: grav, s: size });
    }
    if (this.a.length > 600) this.a.splice(0, this.a.length - 600);
  }
  update(dt) { for (const p of this.a) { p.l -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; } this.a = this.a.filter(p => p.l > 0); }
  draw(c) {
    c.globalCompositeOperation = 'lighter';
    for (const p of this.a) { c.globalAlpha = Math.max(0, p.l / p.m); c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.s * (p.l / p.m) + .5, 0, 7); c.fill(); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}

/* ---------- Platform: solid ground, hidden (echo), moving, temporary ---------- */
class Platform {
  constructor(x, y, w, h, k, o = {}) { Object.assign(this, { x, y, w, h, k, ox: x, range: 0, spd: 1, vis: 0, t: 0, gone: 0, stood: false, dx: 0, wait: 0 }, o); }
  get solid() { return this.k === 'solid' || this.k === 'move' || (this.k === 'hidden' && this.vis > 0) || (this.k === 'temp' && !this.gone); }
  update(dt) {
    this.t += dt; this.dx = 0;
    if (this.k === 'move') { const nx = this.ox + Math.sin(this.t * this.spd) * this.range; this.dx = nx - this.x; this.x = nx; }
    if (this.k === 'hidden' && this.vis > 0) this.vis -= dt;
    if (this.k === 'temp') {                       // crumbles 0.8s after you stand on it, returns after 2.5s
      if (this.gone > 0) { this.gone -= dt; this.wait = 0; }
      else if (this.stood) { this.wait += dt; if (this.wait > .8) { this.gone = 2.5; this.wait = 0; } }
      else this.wait = 0;
    }
    this.stood = false;
  }
}

/* ---------- Level: builds a whole world from a seed (always playable) ---------- */
class Level {
  constructor(wi) {
    const T = this.t = WORLDS[wi], R = rng(wi * 1013 + 77), P = this.plat = [];
    this.wi = wi; this.g = T.g; this.items = []; this.foes = []; this.spikes = []; this.nCr = 0;
    this.chk = [{ x: 70, y: GY, on: true }];
    const n = 7 + wi;                                           // number of segments
    const kinds = [['jump', 'hidden'], ['jump', 'hidden'], ['jump', 'hidden', 'move'], ['jump', 'hidden', 'temp', 'move'], ['jump', 'hidden', 'temp', 'move']][wi];
    const spec = { 1: 'frag', 2: 'mem', 3: 'frag', 5: 'frag' }; spec[n - 1] = 'key';   // special items on hidden ledges
    P.push(new Platform(-300, GY, 520, 300, 'solid'));
    let x = 220;
    for (let i = 0; i < n; i++) {
      const k = i === 0 ? 'jump' : kinds[Math.floor(R() * kinds.length)];
      let gap = 100 + R() * (25 + wi * 4);                      // plain jump gap (always < max jump distance)
      if (k === 'hidden' || k === 'temp') {                     // 3 stepping platforms across a wide gap
        gap = 350;
        for (let j = 0; j < 3; j++) P.push(new Platform(x + 20 + j * 115, GY - (j === 1 ? (k === 'hidden' ? 35 : 25) : 0), k === 'hidden' ? 90 : 80, 16, k));
      }
      if (k === 'move') { gap = 380; P.push(new Platform(x + 140, GY, 100, 16, 'move', { ox: x + 140, range: 130, spd: 1.3 })); }
      if (k !== 'jump') this.crystal(x + gap / 2, GY - 95);
      const L = 230 + R() * 150, cx = x + gap;
      P.push(new Platform(cx, GY, L, 300, 'solid'));
      for (let j = 0; j < 3; j++) this.crystal(cx + 40 + j * 40, GY - 40 - (j === 1 ? 22 : 0));
      if (spec[i]) {                                            // secret ledge only visible after Echo Pulse
        P.push(new Platform(cx + L / 2 - 45, GY - 80, 90, 14, 'hidden'));
        this.items.push({ x: cx + L / 2, y: GY - 106, type: spec[i], got: false, vis: 0 });
      }
      if (i > 0 && L > 260 && R() < .6) {                       // creatures
        const t = (wi > 0 && R() < .45) ? 1 : 0;
        this.foes.push(t ? { type: 1, x: cx + L * .78, y: GY - 44, w: 26, h: 44, t: R() * 3, stun: 0, warn: 0, blast: 0, br: 0 }
          : { type: 0, x: cx + 40, y: GY - 28, w: 30, h: 28, x0: cx + 30, x1: cx + L - 60, dir: 1, t: 0, stun: 0 });
      }
      if (wi > 0 && !spec[i] && R() < .35) this.spikes.push({ x: cx + L * .3, y: GY - 18, w: 44, h: 18 });
      if (i % 3 === 2) this.chk.push({ x: cx + 30, y: GY, on: false });
      x = cx + L;
    }
    P.push(new Platform(x, GY, 500, 300, 'solid'));
    this.door = { x: x + 280, y: GY - 90, w: 56, h: 90, s: 0 };  // s: 0 locked, 1 ready (needs echo), 2 open
    this.chk.push({ x: x + 20, y: GY, on: false });
    this.width = x + 500;
  }
  crystal(x, y) { this.items.push({ x, y, type: 'crystal', got: false, vis: 0 }); this.nCr++; }
  update(dt) { this.plat.forEach(p => p.update(dt)); }
}

/* ---------- Player ---------- */
class Player {
  constructor() { this.w = 24; this.h = 34; this.reset(0, 0); }
  reset(x, y) { Object.assign(this, { x, y, vx: 0, vy: 0, ground: false, face: 1, dead: 0, coy: 0, buf: 0, squash: 0, pulse: 0, collect: 0, t: 0, stepT: 0, riding: null }); }
  hit(p) { return this.x < p.x + p.w && this.x + this.w > p.x && this.y < p.y + p.h && this.y + this.h > p.y; }
  update(dt, G) {
    this.t += dt; if (this.dead > 0) return;
    const k = G.keys, L = G.level;
    this.pulse = Math.max(0, this.pulse - dt); this.collect = Math.max(0, this.collect - dt);
    this.squash = Math.max(0, this.squash - dt); this.buf = Math.max(0, this.buf - dt);
    const dir = (k.right ? 1 : 0) - (k.left ? 1 : 0); if (dir) this.face = dir;
    const acc = (this.ground ? 2200 : 1300) * dt;
    this.vx += clamp(dir * 230 - this.vx, -acc, acc);           // smooth acceleration
    const gs = L.g, grav = 1500 * gs;
    this.coy = this.ground ? .1 : this.coy - dt;                // coyote time: jump just after leaving an edge
    if (this.buf > 0 && this.coy > 0) {                          // jump (same height in every world)
      this.vy = -560 * Math.sqrt(gs); this.buf = 0; this.coy = 0; this.ground = false;
      G.audio.sfx('jump'); G.parts.emit(this.x + 12, this.y + 34, 6, '#9ff', 60, .3, 100, 2);
    }
    this.vy += grav * (this.vy < 0 && !k.jump ? 2.6 : 1) * dt;  // release jump = shorter hop
    this.vy = Math.min(this.vy, 700 * Math.sqrt(gs) + 200);
    // Horizontal move (+ ride moving platforms), then collide with solid ground only
    const mx = this.vx * dt + (this.riding ? this.riding.dx : 0); this.x += mx;
    for (const p of L.plat) if (p.k === 'solid' && this.hit(p)) { this.x = mx > 0 ? p.x - this.w : p.x + p.w; this.vx = 0; }
    // Vertical move. Hidden/moving/temp platforms are one-way: land from above only.
    const wasGround = this.ground, pb = this.y + this.h, vyBefore = this.vy;
    this.y += this.vy * dt; this.ground = false; this.riding = null;
    for (const p of L.plat) {
      if (!p.solid || !this.hit(p)) continue;
      const fromAbove = this.vy >= 0 && pb <= p.y + 8;
      if (fromAbove) { this.y = p.y - this.h; this.vy = 0; this.ground = true; this.riding = p; p.stood = true; }
      else if (p.k === 'solid' && this.vy < 0) { this.y = p.y + p.h; this.vy = 0; }
    }
    if (!wasGround && this.ground && vyBefore > 250) { this.squash = .2; G.audio.sfx('land'); G.parts.emit(this.x + 12, this.y + 34, 8, '#9ff', 70, .35, 120, 2); }
    if (this.ground && Math.abs(this.vx) > 40) { this.stepT -= dt; if (this.stepT < 0) { this.stepT = .28; G.audio.sfx('step'); } }
    if (this.y > H + 200) G.die();
  }
  draw(c) {
    const cx = this.x + this.w / 2, by = this.y + this.h, mv = this.ground && Math.abs(this.vx) > 25, air = !this.ground;
    const br = Math.sin(this.t * 2.4) * (mv ? 0 : 1.2);                      // idle breathing
    const sy = 1 + (air ? (this.vy < 0 ? .1 : .04) : 0) - this.squash * 1.5, sx = 1 + (1 - sy) * .6;
    const lx = 11, ly = this.pulse > 0 ? -40 : -17 + Math.sin(this.t * 9) * (mv ? 2 : 0);
    c.save(); c.translate(cx, by);
    if (this.dead > 0) { const k = Math.min(1, this.dead / .8); c.globalAlpha = 1 - k; c.scale(1 + k * .4, 1 - k * .8); }  // death animation
    c.scale(this.face * sx, sy);
    c.lineCap = 'round';
    c.strokeStyle = '#ffd27a'; c.lineWidth = 4; c.beginPath(); c.moveTo(-3, -26);               // scarf
    const w1 = Math.sin(this.t * 9) * 3;
    c.quadraticCurveTo(-14, -24 + w1 - this.vy * .01, -22 - Math.abs(this.vx) * .05, -20 + w1 * 1.5); c.stroke();
    const sw = mv ? Math.sin(this.t * 16) * 6 : 0;                                             // legs
    c.strokeStyle = '#121a3a'; c.lineWidth = 5; c.beginPath();
    if (air) { c.moveTo(-4, -9); c.lineTo(-7, -3); c.moveTo(4, -9); c.lineTo(8, -5); }
    else { c.moveTo(-4, -9); c.lineTo(-4 + sw, 0); c.moveTo(4, -9); c.lineTo(4 - sw, 0); }
    c.stroke();
    c.fillStyle = '#26407a'; c.beginPath(); c.moveTo(-10, -8); c.quadraticCurveTo(-13, -24, -6, -30 + br); c.lineTo(6, -30 + br); c.quadraticCurveTo(13, -24, 10, -8); c.closePath(); c.fill();
    c.fillStyle = '#3ee6ff'; c.fillRect(-10, -10, 20, 2);                                      // cloak + trim
    c.fillStyle = '#1a2a5a'; c.beginPath(); c.arc(0, -31 + br, 9, 0, 7); c.fill();             // hood
    c.beginPath(); c.moveTo(-6, -37 + br); c.lineTo(-13, -34 + br); c.lineTo(-4, -29 + br); c.fill();
    c.fillStyle = '#0a0f26'; c.beginPath(); c.arc(2, -31 + br, 6, 0, 7); c.fill();
    c.fillStyle = '#8ff7ff'; c.fillRect(2, -33 + br, 2.5, 3); c.fillRect(6, -33 + br, 2.5, 3); // glowing eyes
    c.strokeStyle = '#26407a'; c.lineWidth = 3; c.beginPath(); c.moveTo(7, -22); c.lineTo(lx, ly); c.stroke();  // arm
    c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';                                         // lantern glow
    const gx = cx + this.face * lx, gy = by + ly;
    glow(c, gx, gy, this.pulse > 0 ? 55 : 24, '#ffd27a', .9);
    if (this.collect > 0) { c.strokeStyle = '#ffe9a8'; c.globalAlpha = this.collect * 2; c.lineWidth = 3; c.beginPath(); c.arc(cx, by - 18, 40 - this.collect * 60, 0, 7); c.stroke(); }
    c.restore();
  }
}

/* ---------- EchoSystem: the expanding sound wave ---------- */
class EchoSystem {
  constructor() { this.r = 0; this.on = false; this.x = 0; this.y = 0; this.energy = 100; this.max = 360; this.rev = false; }
  fire(x, y) { if (this.on || this.energy < 35) return false; this.on = true; this.r = 0; this.x = x; this.y = y; this.energy -= 35; this.rev = false; return true; }
  near(o, r) { const dx = Math.max(o.x - this.x, 0, this.x - (o.x + o.w)), dy = Math.max(o.y - this.y, 0, this.y - (o.y + o.h)); return dx * dx + dy * dy < r * r; }
  update(dt, G) {
    if (!this.on) { this.energy = Math.min(100, this.energy + 10 * dt); return; }
    this.r += 420 * dt; const r = this.r, L = G.level;
    for (const p of L.plat) if (p.k === 'hidden' && this.near(p, r)) {
      if (p.vis <= 0 && !this.rev) { this.rev = true; G.audio.sfx('reveal'); }
      if (p.vis < 6.5) G.parts.emit(p.x + p.w / 2, p.y, 4, '#9ff', 40, .6, -20, 2);
      p.vis = 7;                                                  // platform becomes solid for 7 seconds
    }
    for (const it of L.items) if (!it.got && Math.hypot(it.x - this.x, it.y - this.y) < r) it.vis = 4;   // secrets glow
    for (const f of L.foes) if (f.stun <= 0 && this.near(f, r)) { f.stun = 3; G.parts.emit(f.x + f.w / 2, f.y + f.h / 2, 12, '#9ff', 80, .6); }
    const d = L.door;
    if (this.near(d, r)) {
      if (d.s === 1) { d.s = 2; G.audio.sfx('door'); G.toast('The door awakens!', 1.8); G.parts.emit(d.x + 28, d.y + 45, 30, '#ffe9a8', 160, 1); }
      else if (d.s === 0 && !d.told) { d.told = true; G.toast('The door needs the Key and 3 ♪ fragments', 2.5); }
    }
    if (r > this.max) this.on = false;
  }
  draw(c, T) {
    if (!this.on) return;
    const a = Math.max(0, 1 - this.r / this.max);
    c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = T.glow;
    for (let i = 0; i < 3; i++) { const r = this.r - i * 22; if (r <= 0) continue; c.globalAlpha = a * (1 - i * .3); c.lineWidth = 6 - i * 2; c.beginPath(); c.arc(this.x, this.y, r, 0, 7); c.stroke(); }
    glow(c, this.x, this.y, this.r, T.glow, .12 * a); c.restore();
  }
}

/* ---------- Camera: smooth follow + screen shake ---------- */
class Camera {
  constructor() { this.x = 0; this.shake = 0; }
  lim(L) { return L.width - W + 100; }
  snap(p, L) { this.x = clamp(p.x - W / 2, -100, this.lim(L)); }
  update(dt, p, L) { const tx = clamp(p.x + 12 + p.face * 70 - W / 2, -100, this.lim(L)); this.x += (tx - this.x) * Math.min(1, dt * 5); this.shake = Math.max(0, this.shake - dt * 30); }
}

/* ---------- UIManager: menus, buttons, sliders, messages ---------- */
class UIManager {
  constructor(g) {
    this.g = g; this.cur = 'menu'; this.prev = 'menu'; this.tt = 0;
    document.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => {
      g.audio.init(); g.audio.sfx('ui'); if (g.state === 'menu' && !g.audio.iv) g.audio.music(0);
      b.blur(); this.act(b.dataset.a);
    }));
    $('mus').value = Save.d.mus; $('sfx').value = Save.d.sfx;
    $('mus').oninput = e => { Save.d.mus = +e.target.value; Save.store(); };
    $('sfx').oninput = e => { Save.d.sfx = +e.target.value; Save.store(); };
  }
  show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id)); this.prev = this.cur; this.cur = id; }
  act(a) {
    const g = this.g;
    switch (a) {
      case 'play': g.start(0); break;
      case 'cont': g.start(Save.d.unlocked - 1); break;
      case 'set': case 'setp': this.show('set'); break;
      case 'how': this.show('how'); break;
      case 'cred': this.show('cred'); break;
      case 'back': this.show(this.prev); break;
      case 'resume': g.pause(false); break;
      case 'restart': g.player.reset(g.spawn.x, g.spawn.y - 34); g.echo.on = false; g.pause(false); break;
      case 'menu': g.toMenu(); break;
      case 'next': if (g.wi >= 4) g.toMenu(); else g.start(g.wi + 1); break;
    }
  }
}

/* ---------- Game: loop, input, rules and all drawing ---------- */
class Game {
  constructor() {
    this.cv = $('c'); this.ctx = this.cv.getContext('2d'); this.state = 'menu'; this.keys = {};
    this.audio = new AudioManager(); this.parts = new ParticleSystem(); this.echo = new EchoSystem();
    this.player = new Player(); this.cam = new Camera(); this.ui = new UIManager(this);
    this.wi = 0; this.level = new Level(0); this.st = { cr: 0, fr: 0, me: 0, key: false, deaths: 0 };
    this.spawn = this.level.chk[0]; this.clock = 0; this.time = 0; this.tt = 0;
    this.dk = document.createElement('canvas'); this.dk.width = W; this.dk.height = H;        // darkness mask
    this.fx = Array.from({ length: 45 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 2 + 1, p: i }));
    this.vig = this.ctx.createRadialGradient(W / 2, H / 2, H * .4, W / 2, H / 2, H * .95);
    this.vig.addColorStop(0, 'rgba(0,0,10,0)'); this.vig.addColorStop(1, 'rgba(0,0,10,.55)');
    this.bind(); this.last = performance.now(); requestAnimationFrame(t => this.loop(t));
  }
  setState(s) { this.state = s; document.body.classList.toggle('playing', s === 'play' || s === 'pause'); }
  bind() {
    const map = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump' };
    addEventListener('keydown', e => {
      if (map[e.code] || e.code === 'Escape' || e.code === 'KeyE') e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape') { if (this.state === 'play') this.pause(true); else if (this.state === 'pause' && this.ui.cur === 'pause') this.pause(false); return; }
      if (e.code === 'KeyE') { this.echoBtn(); return; }
      if (map[e.code]) this.press(map[e.code], true);
    });
    addEventListener('keyup', e => { if (map[e.code]) this.press(map[e.code], false); });
    addEventListener('blur', () => { this.keys = {}; });
    [['tL', 'left'], ['tR', 'right'], ['tJ', 'jump']].forEach(([id, k]) => {
      const b = $(id);
      b.addEventListener('pointerdown', e => { e.preventDefault(); this.audio.init(); this.press(k, true); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => this.press(k, false)));
    });
    $('tE').addEventListener('pointerdown', e => { e.preventDefault(); this.audio.init(); this.echoBtn(); });
    $('bPause').onclick = () => this.pause(true);
  }
  press(k, v) { this.keys[k] = v; if (k === 'jump' && v && this.state === 'play') this.player.buf = .12; }
  echoBtn() {
    if (this.state !== 'play' || this.player.dead > 0) return;
    const p = this.player;
    if (this.echo.fire(p.x + 12, p.y + 14)) { p.pulse = .5; this.audio.sfx('echo'); } else this.toast('Echo energy recharging…', .8);
  }
  pause(on) {
    if (on && this.state === 'play') { this.setState('pause'); this.ui.show('pause'); this.keys = {}; }
    else if (!on && this.state === 'pause') { this.setState('play'); this.ui.show(''); }
  }
  toMenu() { this.setState('menu'); this.level = new Level(0); this.ui.show('menu'); this.audio.music(0); }
  start(wi) {
    wi = clamp(wi | 0, 0, 4); this.audio.init(); this.wi = wi; this.level = new Level(wi); const L = this.level;
    this.st = { cr: 0, fr: 0, me: 0, key: false, deaths: 0 }; this.time = 0; this.spawn = L.chk[0]; this.echo = new EchoSystem();
    this.player.reset(this.spawn.x, this.spawn.y - 34); this.cam.snap(this.player, L); this.parts.a = []; this.keys = {};
    this.setState('play'); this.ui.show(''); this.audio.music(wi); this.toast(`World ${wi + 1} – ${L.t.name}`, 2.5);
  }
  toast(m, s = 2) { const e = $('toast'); e.textContent = m; e.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => e.classList.remove('on'), s * 1000); }
  die() {
    const p = this.player; if (p.dead > 0 || this.state !== 'play') return;
    p.dead = .001; this.st.deaths++; this.audio.sfx('die'); this.cam.shake = 14;
    this.parts.emit(p.x + 12, p.y + 17, 30, '#8ff7ff', 220, .9, 300);
  }
  pick(it) {
    const s = this.st, p = this.player; p.collect = .5;
    this.parts.emit(it.x, it.y, 14, it.type === 'crystal' ? '#6ff3ff' : '#ffe9a8', 150, .7);
    if (it.type === 'crystal') { s.cr++; this.echo.energy = Math.min(100, this.echo.energy + 15); this.audio.sfx('crystal'); }
    else if (it.type === 'frag') { s.fr++; this.audio.sfx('frag'); this.toast(`Sound fragment ${s.fr}/3 restored`, 1.8); }
    else if (it.type === 'mem') { s.me++; this.audio.sfx('frag'); this.toast('A hidden memory whispers: "We were the forest\'s song."', 3); }
    else { s.key = true; this.audio.sfx('frag'); this.toast('You found the Echo Key!', 2); }
  }
  updFoe(f, dt) {
    f.t += dt;
    if (f.stun > 0) { f.stun -= dt; f.warn = 0; f.blast = 0; return; }
    if (f.type === 0) {                                              // Shadow Wanderer: patrols
      f.x += f.dir * 55 * dt;
      if (f.x < f.x0) { f.x = f.x0; f.dir = 1; } if (f.x > f.x1) { f.x = f.x1; f.dir = -1; }
    } else {                                                         // Silent Watcher: warn 0.8s, then shock ring
      const c = f.t % 3.4, w = c > 2.3 && c < 3.1, near = Math.abs(f.x - this.player.x) < 500;
      f.warn = w ? (c - 2.3) / .8 : 0;
      if (w && !f.wp) { f.wp = true; if (near) this.audio.sfx('warn'); } if (!w) f.wp = false;
      if (c >= 3.1) { if (!f.blast && near) this.audio.sfx('blast'); f.blast = 1; f.br = (c - 3.1) / .3 * 130; } else { f.blast = 0; f.br = 0; }
    }
  }
  update(dt) {
    this.clock += dt; this.parts.update(dt);
    if (this.state !== 'play') { if (this.state === 'menu') this.cam.x = (this.clock * 45) % Math.max(1, this.level.width - W); return; }
    const p = this.player, L = this.level, s = this.st; this.time += dt;
    p.update(dt, this); L.update(dt); this.echo.update(dt, this);
    L.foes.forEach(f => this.updFoe(f, dt));
    if (p.dead > 0) { p.dead += dt; if (p.dead > 1) p.reset(this.spawn.x, this.spawn.y - 34); }
    else {
      const cx = p.x + 12, cy = p.y + 17;
      for (const it of L.items) {
        if (it.got) continue; it.vis = Math.max(0, it.vis - dt);
        if (Math.abs(it.x - cx) < 24 && Math.abs(it.y - cy) < 30) { it.got = true; this.pick(it); }
      }
      for (const f of L.foes) {
        if (f.stun > 0) continue;
        if (f.type === 0 ? (p.x + 3 < f.x + f.w && p.x + p.w - 3 > f.x && p.y + 3 < f.y + f.h && p.y + p.h > f.y + 4)
          : (f.blast && Math.hypot(cx - (f.x + 13), cy - (f.y + 22)) < f.br + 8)) this.die();
      }
      for (const sp of L.spikes) if (p.x + 4 < sp.x + sp.w && p.x + p.w - 4 > sp.x && p.y + p.h > sp.y + 4) this.die();
      for (const c of L.chk) if (!c.on && p.x > c.x) {
        c.on = true; this.spawn = c; this.audio.sfx('check'); this.toast('Checkpoint reached', 1.2); this.parts.emit(c.x, c.y - 30, 16, '#ffd27a', 120, .8);
      }
      const d = L.door;
      if (d.s < 2) d.s = (s.fr >= 3 && s.key) ? 1 : 0;
      if (d.s === 2 && p.x + p.w > d.x + 8 && p.x < d.x + d.w - 8 && p.y + p.h >= d.y) this.win();
    }
    this.cam.update(dt, p, L); this.hud();
  }
  hud() {
    const s = this.st;
    $('hW').textContent = `World ${this.wi + 1}: ${this.level.t.name}`; $('hC').textContent = s.cr; $('hF').textContent = s.fr + '/3';
    $('hK').textContent = s.key ? 'Key ✔' : 'Key –'; $('eFill').style.width = this.echo.energy + '%';
  }
  win() {
    if (this.state !== 'play') return;
    const s = this.st, L = this.level; this.setState('done'); this.audio.sfx('win');
    const got = s.cr + s.fr + s.me + (s.key ? 1 : 0), tot = L.nCr + 5, pct = Math.round(got / tot * 100);
    Save.d.best[this.wi] = Math.max(Save.d.best[this.wi] || 0, pct); Save.d.unlocked = Math.max(Save.d.unlocked, Math.min(5, this.wi + 2)); Save.store();
    const last = this.wi === 4, m = Math.floor(this.time / 60), sec = Math.floor(this.time % 60);
    $('dTitle').textContent = last ? 'The Heart of Echo Awakens' : `${L.t.name} Restored!`;
    $('dStats').innerHTML = `◆ Crystals: <b>${s.cr}/${L.nCr}</b> &nbsp; ♪ Fragments: <b>${s.fr}/3</b> &nbsp; Memory: <b>${s.me}/1</b> &nbsp; Key: <b>${s.key ? 1 : 0}/1</b><br>Completion: <b>${pct}%</b> &nbsp; Time: <b>${m}:${String(sec).padStart(2, '0')}</b> &nbsp; Falls: <b>${s.deaths}</b>`;
    $('dMsg').textContent = last ? 'The forest breathes again. Every lost sound has found its way home – and you were the echo that carried them.' : 'Sound returns to the land… but another world waits in silence.';
    document.querySelector('[data-a=next]').textContent = last ? 'Finish' : 'Next World →';
    this.ui.show('done');
  }
  loop(t) {
    const dt = Math.min(.05, (t - this.last) / 1000); this.last = t;   // delta time (capped for tab switches)
    this.update(dt); this.render(); requestAnimationFrame(t2 => this.loop(t2));
  }

  /* ---------------- DRAWING ---------------- */
  render() {
    const c = this.ctx, L = this.level, T = L.t, cam = this.cam, t = this.clock;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, T.sky[0]); g.addColorStop(1, T.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff';
    for (let i = 0; i < 50; i++) { c.globalAlpha = .25 + .35 * Math.sin(t * 1.5 + i); c.fillRect((((i * 197.3 - cam.x * .05) % W) + W) % W, (i * 83.7) % 250, 2, 2); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'lighter'; glow(c, W * .75, 110, 170, T.glow, .3); c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 3; i++) this.layer(c, i);
    this.drawFx(c);
    c.save(); c.translate(-cam.x + (Math.random() - .5) * cam.shake, (Math.random() - .5) * cam.shake);
    const x0 = cam.x - 80, x1 = cam.x + W + 80;
    for (const p of L.plat) { if (p.x + p.w < x0 || p.x > x1) continue; this.drawPlat(c, p, T); }
    for (const sp of L.spikes) { c.fillStyle = '#b8c4ff'; for (let x = sp.x; x < sp.x + sp.w; x += 11) { c.beginPath(); c.moveTo(x, sp.y + sp.h); c.lineTo(x + 5.5, sp.y); c.lineTo(x + 11, sp.y + sp.h); c.fill(); } }
    for (const k of L.chk) this.drawChk(c, k, T);
    this.drawDoor(c);
    for (const it of L.items) if (it.x > x0 && it.x < x1) this.drawItem(c, it, T);
    for (const f of L.foes) if (f.x > x0 - 150 && f.x < x1 + 150) this.drawFoe(c, f);
    if (this.state !== 'menu') this.player.draw(c);
    this.echo.draw(c, T); this.parts.draw(c);
    c.restore();
    if (T.dark && this.state !== 'menu') this.drawDark(c);
    c.fillStyle = this.vig; c.fillRect(0, 0, W, H);
  }
  // Parallax background layer i (far to near); shapes depend on the world
  layer(c, i) {
    const T = this.level.t, f = [.15, .3, .5][i], sp = [170, 120, 95][i], by = [330, 375, 415][i], cx = this.cam.x * f, k0 = Math.floor(cx / sp) - 1;
    c.fillStyle = T.lay[i];
    for (let k = k0; k < k0 + W / sp + 3; k++) {
      const x = k * sp - cx, h = hash(k * 3 + i + this.wi * 50), hh = 60 + h * 110 * (1 + i * .2);
      c.fillRect(x - sp / 2, by, sp, 200);
      switch (this.wi) {
        case 0: c.fillRect(x - 6, by - hh, 12, hh); c.beginPath(); c.arc(x, by - hh, 30 + h * 30 + i * 8, 0, 7); c.fill(); break;
        case 1: c.beginPath(); c.moveTo(x - 25, by); c.lineTo(x - 4, by - hh * 1.3); c.lineTo(x + 10, by - hh * .7); c.lineTo(x + 30, by); c.fill(); break;
        case 2: c.fillRect(x - 30, by - hh * 1.2, 60, hh * 1.2); c.fillStyle = T.gold; c.globalAlpha = .3; c.fillRect(x - 14, by - hh * 1.2 + 14, 6, 8); c.fillRect(x + 6, by - hh * 1.2 + 14, 6, 8); c.globalAlpha = 1; c.fillStyle = T.lay[i]; break;
        case 3: c.strokeStyle = T.lay[i]; c.lineWidth = 10; c.beginPath(); c.moveTo(x, by); c.quadraticCurveTo(x + Math.sin(this.clock * .8 + k) * 30, by - hh * .5, x + Math.sin(this.clock * .8 + k + 1) * 20, by - hh * 1.2); c.stroke(); break;
        default: c.beginPath(); c.arc(x, by - hh - Math.sin(this.clock + k) * 14, 18 + h * 26, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - 20, by); c.lineTo(x, by - hh * .6); c.lineTo(x + 20, by); c.fill();
      }
    }
  }
  drawFx(c) {   // floating fireflies / bubbles
    const T = this.level.t, w3 = this.wi === 3; c.globalCompositeOperation = 'lighter';
    for (const f of this.fx) {
      const x = (((f.x + Math.sin(this.clock * .7 + f.p) * 25 - this.cam.x * (.2 + f.s * .1)) % W) + W) % W;
      const y = w3 ? H - ((f.y + this.clock * 18 * f.s) % H) : f.y + Math.sin(this.clock * .9 + f.p) * 18;
      c.globalAlpha = .35 + .35 * Math.sin(this.clock * 2 + f.p); c.fillStyle = w3 ? '#bff' : T.glow;
      c.beginPath(); c.arc(x, y, f.s * (w3 ? 2 : 1.3), 0, 7); c.fill();
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  drawPlat(c, p, T) {
    const t = this.clock;
    if (p.k === 'solid') {
      const g = c.createLinearGradient(0, p.y, 0, p.y + 120); g.addColorStop(0, T.ground); g.addColorStop(1, '#050814');
      c.fillStyle = g; c.fillRect(p.x, p.y, p.w, p.h); c.fillStyle = T.grass; c.fillRect(p.x, p.y, p.w, 4);
      const a = Math.max(p.x, this.cam.x - 20), b = Math.min(p.x + p.w, this.cam.x + W + 20);
      c.strokeStyle = T.grass; c.lineWidth = 2; c.beginPath();                          // swaying grass
      for (let x = Math.ceil(a / 10) * 10; x < b; x += 10) { const h = 6 + hash(x / 10) * 9, s = Math.sin(t * 2 + x * .05) * 4; c.moveTo(x, p.y); c.quadraticCurveTo(x + s / 2, p.y - h * .6, x + s, p.y - h); }
      c.stroke();
      for (let k = Math.ceil(a / 90); k * 90 < b; k++) if (hash(k + 99) < .55) {         // glowing mushrooms
        const mx = k * 90 + hash(k) * 30, r = 5 + hash(k + 5) * 5;
        c.fillStyle = '#d8e8ff'; c.fillRect(mx - 1.5, p.y - r, 3, r);
        c.fillStyle = T.glow; c.beginPath(); c.arc(mx, p.y - r, r, Math.PI, 0); c.fill();
        c.globalCompositeOperation = 'lighter'; glow(c, mx, p.y - r, 28, T.glow, .35 + .15 * Math.sin(t * 2 + k)); c.globalCompositeOperation = 'source-over';
      }
    } else if (p.k === 'hidden') {
      if (p.vis <= 0) return;
      const fl = p.vis < 1.5 ? .5 + .5 * Math.sin(t * 30) : 1;                          // flickers before vanishing
      c.save(); c.globalAlpha = Math.min(1, p.vis) * fl; c.fillStyle = T.glow; c.globalAlpha *= .6; c.fillRect(p.x, p.y, p.w, p.h);
      c.globalAlpha = Math.min(1, p.vis) * fl; c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(p.x, p.y, p.w, p.h);
      c.globalCompositeOperation = 'lighter'; glow(c, p.x + p.w / 2, p.y + 6, p.w, T.glow, .5); c.restore();
    } else if (p.k === 'temp') {
      if (p.gone > 0) return;
      const sh = p.wait > 0 ? (Math.random() - .5) * 3 : 0;
      c.fillStyle = '#c9822f'; c.globalAlpha = 1 - p.wait * .6; c.fillRect(p.x + sh, p.y, p.w, p.h);
      c.fillStyle = '#ffd27a'; c.fillRect(p.x + sh, p.y, p.w, 3); c.globalAlpha = 1;
    } else {
      c.fillStyle = '#2a2f5a'; c.fillRect(p.x, p.y, p.w, p.h); c.fillStyle = T.glow; c.fillRect(p.x, p.y, p.w, 3);
      c.fillStyle = T.gold; for (let x = p.x + 10; x < p.x + p.w - 6; x += 18) c.fillRect(x, p.y + 7, 8, 3);
    }
  }
  drawChk(c, k, T) {
    c.strokeStyle = '#556'; c.lineWidth = 3; c.beginPath(); c.moveTo(k.x, k.y); c.lineTo(k.x, k.y - 40); c.stroke();
    c.fillStyle = k.on ? T.gold : '#4a5a7a'; c.beginPath(); c.arc(k.x, k.y - 44, 6 + (k.on ? Math.sin(this.clock * 6) : 0), 0, 7); c.fill();
    if (k.on) { c.globalCompositeOperation = 'lighter'; glow(c, k.x, k.y - 44, 50, T.gold, .7); c.globalCompositeOperation = 'source-over'; }
  }
  drawDoor(c) {
    const d = this.level.door, T = this.level.t, t = this.clock;
    c.fillStyle = '#0a0f22'; c.fillRect(d.x - 6, d.y - 6, d.w + 12, d.h + 6);
    c.fillStyle = d.s === 2 ? T.gold : d.s === 1 ? T.glow : '#2a3050'; c.globalAlpha = d.s === 2 ? .9 : .6;
    c.beginPath(); c.moveTo(d.x, d.y + d.h); c.lineTo(d.x, d.y + 18); c.arc(d.x + d.w / 2, d.y + 18, d.w / 2, Math.PI, 0); c.lineTo(d.x + d.w, d.y + d.h); c.fill(); c.globalAlpha = 1;
    if (d.s > 0) { c.globalCompositeOperation = 'lighter'; glow(c, d.x + 28, d.y + 45, 70 + Math.sin(t * 3) * 8, d.s === 2 ? T.gold : T.glow, .8); c.globalCompositeOperation = 'source-over'; }
    c.fillStyle = '#fffc'; c.font = '14px sans-serif'; c.textAlign = 'center';
    c.fillText(d.s === 2 ? 'OPEN' : d.s === 1 ? 'Echo Pulse to open' : 'Needs Key + 3 ♪', d.x + 28, d.y - 14);
  }
  drawItem(c, it, T) {
    if (it.got) return; const t = this.clock, cr = it.type === 'crystal';
    c.save(); c.translate(it.x, it.y + Math.sin(t * 2 + it.x) * 4); c.globalAlpha = cr ? 1 : .35 + Math.min(.65, it.vis);
    if (cr) { const w = Math.cos(t * 2 + it.x * .1) * 7; c.fillStyle = '#6ff3ff'; c.beginPath(); c.moveTo(0, -11); c.lineTo(w, 0); c.lineTo(0, 11); c.lineTo(-w, 0); c.fill(); }
    else {
      c.fillStyle = it.type === 'frag' ? T.gold : it.type === 'mem' ? '#ff9bf0' : '#fff'; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill();
      c.fillStyle = '#102'; c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(it.type === 'frag' ? '♪' : it.type === 'mem' ? '✦' : 'K', 0, 1);
    }
    c.globalCompositeOperation = 'lighter'; glow(c, 0, 0, cr ? 26 : 46, cr ? '#2cc' : T.gold, .6); c.restore();
  }
  drawFoe(c, f) {
    const t = this.clock, st = f.stun > 0; c.save();
    if (f.type === 0) {                                      // Shadow Wanderer
      c.translate(f.x + 15, f.y + 28); const sq = 1 + Math.sin(t * 6 + f.x) * .08; c.scale(f.dir * sq, 1 / sq);
      c.fillStyle = st ? '#2a5a7a' : '#0b0618'; c.beginPath(); c.ellipse(0, -14, 16, 14, 0, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-14, -4); c.lineTo(-18, 0); c.lineTo(-8, -2); c.lineTo(-2, 2); c.lineTo(8, -2); c.lineTo(18, 0); c.lineTo(14, -4); c.fill();
      c.fillStyle = st ? '#9ff' : '#ff4f6a'; c.fillRect(2, -20, 4, 5); c.fillRect(9, -20, 4, 5);
    } else {                                                 // Silent Watcher
      c.translate(f.x + 13, f.y + 44); c.fillStyle = st ? '#35607a' : '#3a2a6a';
      c.beginPath(); c.moveTo(-13, 0); c.lineTo(-8, -34); c.lineTo(0, -44); c.lineTo(8, -34); c.lineTo(13, 0); c.fill();
      c.fillStyle = f.warn > 0 ? '#ff3050' : '#9ff'; c.beginPath(); c.ellipse(0, -24, 6, st ? 1.5 : 8, 0, 0, 7); c.fill();
      if (f.warn > 0) {                                      // readable warning: growing ring + full danger radius
        c.strokeStyle = `rgba(255,60,90,${.4 + .4 * Math.sin(t * 30)})`; c.lineWidth = 2; c.beginPath(); c.arc(0, -22, 130 * f.warn, 0, 7); c.stroke();
        c.setLineDash([6, 6]); c.beginPath(); c.arc(0, -22, 130, 0, 7); c.stroke(); c.setLineDash([]);
      }
      if (f.blast) { c.strokeStyle = '#ff5a78'; c.lineWidth = 6; c.beginPath(); c.arc(0, -22, f.br, 0, 7); c.stroke(); }
    }
    c.restore();
  }
  drawDark(c) {   // darkness mask with light holes around player, echo, checkpoints, crystals
    const d = this.dk.getContext('2d'), p = this.player, cam = this.cam, e = this.echo, L = this.level;
    d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W, H); d.fillStyle = 'rgba(2,3,14,.88)'; d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => { if (x < -r || x > W + r) return; const g = d.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = g; d.fillRect(x - r, y - r, r * 2, r * 2); };
    hole(p.x + 12 - cam.x, p.y + 14, p.pulse > 0 ? 260 : 170, 1);
    if (e.on) hole(e.x - cam.x, e.y, e.r + 80, .75);
    for (const k of L.chk) if (k.on) hole(k.x - cam.x, k.y - 30, 120, .9);
    for (const it of L.items) if (!it.got && (it.type === 'crystal' || it.vis > 0)) hole(it.x - cam.x, it.y, 55, .8);
    for (const pl of L.plat) if (pl.k === 'hidden' && pl.vis > 0) hole(pl.x + pl.w / 2 - cam.x, pl.y, 90, .8);
    hole(L.door.x + 28 - cam.x, L.door.y + 45, 100, .8);
    c.drawImage(this.dk, 0, 0);
  }
}

window.addEventListener('load', () => { window.game = new Game(); });
