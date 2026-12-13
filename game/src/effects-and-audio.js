// Glassharbor Tactics — juice and sound.
// Floating damage numbers, splash/spark/heal particles, projectile
// arcs, screen shake, and a tiny WebAudio synth (no audio assets).
// Effects consume the engine's event queue, so the simulation core
// never knows the presentation layer exists.

import { TILE } from './classes-and-enemies.js';

export const tileCenter = (x, y) => ({ px: x * TILE + TILE / 2, py: y * TILE + TILE / 2 });

export class Effects {
  constructor() {
    this.floaters = [];
    this.particles = [];
    this.projectiles = [];
    this.shake = 0;
    this.rings = [];
  }

  floater(x, y, text, color, big) {
    const { px, py } = tileCenter(x, y);
    this.floaters.push({ px: px + (Math.random() * 16 - 8), py: py - 26, text, color,
      life: 1.25, maxLife: 1.25, big: !!big });
  }

  burst(x, y, color, count, speed) {
    const { px, py } = tileCenter(x, y);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.3 + Math.random() * 0.7) * (speed || 90);
      this.particles.push({ px, py: py - 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
        life: 0.55 + Math.random() * 0.5, maxLife: 1, color, size: 2 + Math.random() * 3.5 });
    }
  }

  ring(x, y, color) {
    const { px, py } = tileCenter(x, y);
    this.rings.push({ px, py, r: 8, life: 0.5, color });
  }

  projectile(from, to, color, arc) {
    const a = tileCenter(from.x, from.y);
    const b = tileCenter(to.x, to.y);
    this.projectiles.push({ x0: a.px, y0: a.py - 18, x1: b.px, y1: b.py - 14,
      t: 0, dur: 0.32, color, arc: arc || 26 });
  }

  consume(events, audio) {
    for (const ev of events) {
      switch (ev.type) {
        case 'damage': {
          const big = ev.amount >= 11;
          this.floater(ev.unit.x, ev.unit.y, ev.label || String(ev.amount),
            ev.unit.side === 'crew' ? '#ff5252' : '#ffd54f', big);
          this.burst(ev.unit.x, ev.unit.y, ev.unit.side === 'crew' ? '#ff8a65' : '#b39ddb', big ? 16 : 9);
          ev.unit.flash = 1;
          if (big) this.shake = Math.max(this.shake, 5);
          audio.play('hit');
          break;
        }
        case 'miss':
          this.floater(ev.unit.x, ev.unit.y, 'MISS', '#eceff1', false);
          audio.play('miss');
          break;
        case 'heal':
          this.floater(ev.unit.x, ev.unit.y, '+' + ev.amount, '#69f0ae', true);
          this.burst(ev.unit.x, ev.unit.y, '#69f0ae', 14, 55);
          audio.play('heal');
          break;
        case 'shieldHit':
          this.ring(ev.unit.x, ev.unit.y, '#64b5f6');
          break;
        case 'death':
          this.burst(ev.unit.x, ev.unit.y, ev.unit.side === 'crew' ? '#ff6b4a' : '#9575cd', 30, 130);
          this.ring(ev.unit.x, ev.unit.y, '#ffffff');
          this.shake = Math.max(this.shake, 4);
          audio.play('death');
          break;
        case 'attackFx': {
          ev.attacker.lunge = 1;
          if (!ev.melee) {
            this.projectile(ev.attacker, ev.defender,
              ev.attacker.side === 'crew' ? '#ffe082' : '#ce93d8',
              ev.attacker.kind === 'sapper' ? 70 : 24);
            audio.play(ev.attacker.kind === 'sapper' ? 'lob' : 'bow');
          } else audio.play('swing');
          break;
        }
        case 'explosion':
          this.burst(ev.x, ev.y, '#ffb74d', 42, 180);
          this.burst(ev.x, ev.y, '#ff7043', 26, 120);
          this.ring(ev.x, ev.y, '#ffcc80');
          this.shake = Math.max(this.shake, 7);
          audio.play('boom');
          break;
        case 'crateHit':
          this.floater(ev.x, ev.y, String(ev.amount), '#ffe082', false);
          this.burst(ev.x, ev.y, '#b0bec5', 8, 80);
          break;
        case 'crateBreak':
          this.burst(ev.x, ev.y, '#cfd8dc', 24, 140);
          audio.play('shatter');
          break;
        case 'spawn':
          this.ring(ev.unit.x, ev.unit.y, '#b39ddb');
          this.burst(ev.unit.x, ev.unit.y, '#7c4dff', 16, 90);
          break;
        case 'push':
          this.burst(ev.unit.x, ev.unit.y, '#81d4fa', 12, 90);
          audio.play('splash');
          break;
        case 'victory': audio.play('victory'); break;
        case 'defeat': audio.play('defeat'); break;
        default: break;
      }
    }
  }

  update(dt) {
    for (const f of this.floaters) { f.life -= dt; f.py -= dt * 34; }
    this.floaters = this.floaters.filter(f => f.life > 0);
    for (const p of this.particles) {
      p.life -= dt; p.px += p.vx * dt; p.py += p.vy * dt; p.vy += 260 * dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const pr of this.projectiles) pr.t += dt / pr.dur;
    this.projectiles = this.projectiles.filter(p => p.t < 1);
    for (const r of this.rings) { r.life -= dt; r.r += dt * 130; }
    this.rings = this.rings.filter(r => r.life > 0);
    this.shake = Math.max(0, this.shake - dt * 26);
  }

  draw(ctx) {
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0, r.life * 1.6);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(r.px, r.py, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.px, p.py, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const pr of this.projectiles) {
      const t = pr.t;
      const x = pr.x0 + (pr.x1 - pr.x0) * t;
      const y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * pr.arc;
      ctx.strokeStyle = pr.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - (pr.x1 - pr.x0) * 0.06, y + Math.cos(t * Math.PI) * 4);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      const a = Math.min(1, f.life / (f.maxLife * 0.55));
      ctx.globalAlpha = a;
      ctx.font = '900 ' + (f.big ? 25 : 19) + 'px "Trebuchet MS", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8,30,40,0.85)';
      ctx.strokeText(f.text, f.px, f.py);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.px, f.py);
    }
    ctx.globalAlpha = 1;
  }
}

// --- WebAudio synth: every sound is a few oscillators, no assets. ---
export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq, dur, type, gain, slideTo, delay) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain, filterFreq, delay) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = filterFreq || 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t0);
  }

  play(name) {
    if (this.muted) return;
    switch (name) {
      case 'select': this.tone(660, 0.07, 'triangle', 0.07); break;
      case 'move': this.noise(0.08, 0.05, 700); break;
      case 'bow': this.tone(900, 0.14, 'sawtooth', 0.05, 300); break;
      case 'lob': this.tone(300, 0.3, 'sine', 0.09, 700); break;
      case 'swing': this.noise(0.12, 0.09, 2400); break;
      case 'hit': this.noise(0.1, 0.16, 900); this.tone(150, 0.12, 'square', 0.08, 70); break;
      case 'miss': this.noise(0.16, 0.07, 3200); break;
      case 'heal': this.tone(523, 0.18, 'sine', 0.09); this.tone(784, 0.24, 'sine', 0.09, null, 0.1); break;
      case 'boom': this.noise(0.45, 0.3, 500); this.tone(90, 0.4, 'sine', 0.22, 40); break;
      case 'shatter': this.noise(0.2, 0.14, 5200); break;
      case 'splash': this.noise(0.25, 0.12, 1000); break;
      case 'death': this.tone(320, 0.35, 'triangle', 0.12, 60); break;
      case 'victory':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.32, 'triangle', 0.12, null, i * 0.13));
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.36, 'triangle', 0.11, null, i * 0.16));
        break;
      default: break;
    }
  }
}
