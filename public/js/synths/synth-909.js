// TR-909 Sound Set — brighter, punchier, more attack
// All functions follow signature: (ctx, dest, time, velocity) => void

import { registerSoundSet, getSharedNoiseBuffer, registerOpenHiHat, chokeOpenHiHat } from '../sound-sets.js';
import { scheduleDisconnect } from '../audio-utils.js';

const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// ── Kick ─────────────────────────────────────────────
// Longer body, slight waveshaper distortion, stronger click

function synth909Kick(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Waveshaper for subtle distortion
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const x = (i / 128) - 1;
    curve[i] = (Math.PI + 3) * x / (Math.PI + 3 * Math.abs(x));
  }
  shaper.curve = curve;
  shaper.connect(dest);

  // Body — sine, frequency sweep 180→45Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, time);
  osc.frequency.exponentialRampToValueAtTime(45, time + 0.35);
  oscGain.gain.setValueAtTime(vel, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.5);
  osc.connect(oscGain);
  oscGain.connect(shaper);
  osc.start(time);
  osc.stop(time + 0.55);
  scheduleDisconnect(osc, oscGain, shaper);

  // Click — sine at 400Hz, punchy
  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = 'sine';
  click.frequency.setValueAtTime(400, time);
  clickGain.gain.setValueAtTime(vel * 0.8, time);
  clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
  click.connect(clickGain);
  clickGain.connect(shaper);
  click.start(time);
  click.stop(time + 0.04);
  scheduleDisconnect(click, clickGain);
}

// ── Snare ────────────────────────────────────────────
// Higher-pitched tonal, crisper noise, longer tail

function synth909Snare(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Tonal body — triangle at 220Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(220, time);
  oscGain.gain.setValueAtTime(vel * 0.6, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.14);
  scheduleDisconnect(osc, oscGain);

  // Second tonal — sine at 330Hz for overtone
  const osc2 = ctx.createOscillator();
  const osc2Gain = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(330, time);
  osc2Gain.gain.setValueAtTime(vel * 0.25, time);
  osc2Gain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
  osc2.connect(osc2Gain);
  osc2Gain.connect(dest);
  osc2.start(time);
  osc2.stop(time + 0.08);
  scheduleDisconnect(osc2, osc2Gain);

  // Noise — resonant bandpass at 6kHz
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(6000, time);
  bp.Q.setValueAtTime(1.2, time);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(vel * 0.9, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.27);
  scheduleDisconnect(noise, bp, noiseGain);
}

// ── Hi-Hat Shared ────────────────────────────────────

const HH_RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];
const HH_FUNDAMENTAL = 50;

function create909HiHat(ctx, dest, time, velocity, decayTime, hpFreq) {
  const vel = VELOCITY_GAIN[velocity];
  const masterGain = ctx.createGain();
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(12000, time);
  bp.Q.setValueAtTime(1.2, time);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(hpFreq, time);

  masterGain.gain.setValueAtTime(vel * 0.5, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + decayTime);

  let lastOsc = null;
  for (const ratio of HH_RATIOS) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(HH_FUNDAMENTAL * ratio, time);
    osc.connect(bp);
    osc.start(time);
    osc.stop(time + decayTime + 0.02);
    lastOsc = osc;
  }

  bp.connect(hp);
  hp.connect(masterGain);
  masterGain.connect(dest);

  scheduleDisconnect(lastOsc, bp, hp, masterGain);
  return masterGain;
}

function synth909HiHatClosed(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  create909HiHat(ctx, dest, time, velocity, 0.04, 8000);
}

function synth909HiHatOpen(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const g = create909HiHat(ctx, dest, time, velocity, 0.35, 7000);
  registerOpenHiHat(g);
}

// ── Clap ─────────────────────────────────────────────
// Tighter bursts, higher center freq, longer reverb tail

function synth909Clap(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getSharedNoiseBuffer(ctx);

  // 3 staggered bursts
  const offsets = [0, 0.015, 0.030];
  for (const base of offsets) {
    const jitter = (Math.random() - 0.5) * 0.004;
    const offset = Math.max(0, base + jitter);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4000, time + offset);
    bp.Q.setValueAtTime(2.5, time + offset);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.6, time + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.015);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(time + offset);
    noise.stop(time + offset + 0.025);
    scheduleDisconnect(noise, bp, gain);
  }

  // Reverb-like tail
  const tail = ctx.createBufferSource();
  tail.buffer = buf;
  const tailBP = ctx.createBiquadFilter();
  tailBP.type = 'bandpass';
  tailBP.frequency.setValueAtTime(3000, time + 0.04);
  tailBP.Q.setValueAtTime(0.5, time + 0.04);
  const tailGain = ctx.createGain();
  tailGain.gain.setValueAtTime(vel * 0.3, time + 0.04);
  tailGain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
  tail.connect(tailBP);
  tailBP.connect(tailGain);
  tailGain.connect(dest);
  tail.start(time + 0.04);
  tail.stop(time + 0.42);
  scheduleDisconnect(tail, tailBP, tailGain);
}

// ── Tom Low ──────────────────────────────────────────
// Sine + triangle overtone, wider pitch sweep

function synth909TomLow(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, time);
  osc.frequency.exponentialRampToValueAtTime(70, time + 0.3);
  gain.gain.setValueAtTime(vel * 0.85, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.37);
  scheduleDisconnect(osc, gain);

  // Triangle overtone
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(440, time);
  osc2.frequency.exponentialRampToValueAtTime(140, time + 0.15);
  gain2.gain.setValueAtTime(vel * 0.2, time);
  gain2.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  osc2.connect(gain2);
  gain2.connect(dest);
  osc2.start(time);
  osc2.stop(time + 0.12);
  scheduleDisconnect(osc2, gain2);
}

// ── Tom High ─────────────────────────────────────────

function synth909TomHigh(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(380, time);
  osc.frequency.exponentialRampToValueAtTime(140, time + 0.25);
  gain.gain.setValueAtTime(vel * 0.8, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.3);
  scheduleDisconnect(osc, gain);

  // Triangle overtone
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(760, time);
  osc2.frequency.exponentialRampToValueAtTime(280, time + 0.12);
  gain2.gain.setValueAtTime(vel * 0.18, time);
  gain2.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
  osc2.connect(gain2);
  gain2.connect(dest);
  osc2.start(time);
  osc2.stop(time + 0.1);
  scheduleDisconnect(osc2, gain2);
}

// ── Ride ─────────────────────────────────────────────
// Wider bandpass, longer decay, extra brightness

function synth909Ride(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const FUNDAMENTAL = 60;

  const masterGain = ctx.createGain();
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(10000, time);
  bp.Q.setValueAtTime(0.6, time);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(4500, time);

  masterGain.gain.setValueAtTime(vel * 0.4, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + 1.5);

  let lastOsc = null;
  for (const ratio of RATIOS) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(FUNDAMENTAL * ratio, time);
    osc.connect(bp);
    osc.start(time);
    osc.stop(time + 1.55);
    lastOsc = osc;
  }

  // Extra brightness layer — triangle wave
  const bright = ctx.createOscillator();
  bright.type = 'triangle';
  bright.frequency.setValueAtTime(FUNDAMENTAL * 10, time);
  const brightGain = ctx.createGain();
  brightGain.gain.setValueAtTime(vel * 0.08, time);
  brightGain.gain.exponentialRampToValueAtTime(0.001, time + 0.8);
  bright.connect(brightGain);
  brightGain.connect(dest);
  bright.start(time);
  bright.stop(time + 0.85);
  scheduleDisconnect(bright, brightGain);

  bp.connect(hp);
  hp.connect(masterGain);
  masterGain.connect(dest);

  scheduleDisconnect(lastOsc, bp, hp, masterGain);
}

// ── Register ─────────────────────────────────────────

registerSoundSet({
  id: '909',
  label: 'TR-909',
  instruments: {
    'kick': synth909Kick,
    'snare': synth909Snare,
    'hihat-c': synth909HiHatClosed,
    'hihat-o': synth909HiHatOpen,
    'clap': synth909Clap,
    'tom-low': synth909TomLow,
    'tom-high': synth909TomHigh,
    'ride': synth909Ride,
  },
});
