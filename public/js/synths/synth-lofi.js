// Lo-Fi Sound Set — warm, crushed, vintage, reduced bandwidth
// All functions follow signature: (ctx, dest, time, velocity) => void
// Each instrument routes through a soft-clipping waveshaper + lowpass

import { registerSoundSet, getSharedNoiseBuffer, registerOpenHiHat, chokeOpenHiHat } from '../sound-sets.js';
import { scheduleDisconnect } from '../audio-utils.js';

const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// ── Lo-Fi processing chain ──────────────────────────

function createLofiChain(ctx, dest, time) {
  // Soft-clipping waveshaper
  const shaper = ctx.createWaveShaper();
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 2.5);
  }
  shaper.curve = curve;
  shaper.oversample = '2x';

  // Roll off highs
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(6000, time);
  lp.Q.setValueAtTime(0.5, time);

  shaper.connect(lp);
  lp.connect(dest);

  return { input: shaper, shaper, lp };
}

// ── Kick ─────────────────────────────────────────────
// Saturated sine, warmer resonance

function synthLofiKick(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, time);
  osc.frequency.exponentialRampToValueAtTime(38, time + 0.35);
  gain.gain.setValueAtTime(vel * 1.2, time); // drive into waveshaper
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
  osc.connect(gain);
  gain.connect(lofi);
  osc.start(time);
  osc.stop(time + 0.45);
  scheduleDisconnect(osc, gain, lofiShaper, lofiLP);
}

// ── Snare ────────────────────────────────────────────
// Lower-fidelity noise, reduced bandwidth

function synthLofiSnare(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  // Tonal body
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(170, time);
  oscGain.gain.setValueAtTime(vel * 0.8, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  osc.connect(oscGain);
  oscGain.connect(lofi);
  osc.start(time);
  osc.stop(time + 0.14);
  scheduleDisconnect(osc, oscGain);

  // Noise — lower bandpass (stops later at 0.2, owns lofi chain cleanup)
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(3000, time);
  bp.Q.setValueAtTime(1.0, time);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(vel * 0.9, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(lofi);
  noise.start(time);
  noise.stop(time + 0.2);
  scheduleDisconnect(noise, bp, noiseGain, lofiShaper, lofiLP);
}

// ── Hi-Hats ─────────────────────────────────────────
// Heavily filtered, murky texture

function synthLofiHiHatClosed(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(5000, time);
  bp.Q.setValueAtTime(2, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.5, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(lofi);
  noise.start(time);
  noise.stop(time + 0.06);
  scheduleDisconnect(noise, bp, gain, lofiShaper, lofiLP);
}

function synthLofiHiHatOpen(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(4500, time);
  bp.Q.setValueAtTime(1.5, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.45, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(lofi);
  noise.start(time);
  noise.stop(time + 0.27);
  registerOpenHiHat(gain);
  scheduleDisconnect(noise, bp, gain, lofiShaper, lofiLP);
}

// ── Clap ─────────────────────────────────────────────
// Warm crushed clap

function synthLofiClap(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getSharedNoiseBuffer(ctx);
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const offsets = [0, 0.02, 0.04];
  for (const base of offsets) {
    const jitter = (Math.random() - 0.5) * 0.008;
    const offset = Math.max(0, base + jitter);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2500, time + offset);
    bp.Q.setValueAtTime(2, time + offset);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.6, time + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.025);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(lofi);
    noise.start(time + offset);
    noise.stop(time + offset + 0.035);
    scheduleDisconnect(noise, bp, gain);
  }

  // Tail (stops latest at 0.32, owns lofi chain cleanup)
  const tail = ctx.createBufferSource();
  tail.buffer = buf;
  const tailBP = ctx.createBiquadFilter();
  tailBP.type = 'bandpass';
  tailBP.frequency.setValueAtTime(2000, time + 0.05);
  tailBP.Q.setValueAtTime(0.8, time + 0.05);
  const tailGain = ctx.createGain();
  tailGain.gain.setValueAtTime(vel * 0.25, time + 0.05);
  tailGain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
  tail.connect(tailBP);
  tailBP.connect(tailGain);
  tailGain.connect(lofi);
  tail.start(time + 0.05);
  tail.stop(time + 0.32);
  scheduleDisconnect(tail, tailBP, tailGain, lofiShaper, lofiLP);
}

// ── Toms ─────────────────────────────────────────────
// Saturated sine toms

function synthLofiTomLow(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, time);
  osc.frequency.exponentialRampToValueAtTime(70, time + 0.3);
  gain.gain.setValueAtTime(vel * 1.1, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  osc.connect(gain);
  gain.connect(lofi);
  osc.start(time);
  osc.stop(time + 0.37);
  scheduleDisconnect(osc, gain, lofiShaper, lofiLP);
}

function synthLofiTomHigh(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, time);
  osc.frequency.exponentialRampToValueAtTime(130, time + 0.22);
  gain.gain.setValueAtTime(vel * 1.0, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
  osc.connect(gain);
  gain.connect(lofi);
  osc.start(time);
  osc.stop(time + 0.3);
  scheduleDisconnect(osc, gain, lofiShaper, lofiLP);
}

// ── Ride ─────────────────────────────────────────────
// Murky, filtered, warm

function synthLofiRide(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const { input: lofi, shaper: lofiShaper, lp: lofiLP } = createLofiChain(ctx, dest, time);

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(4000, time);
  bp.Q.setValueAtTime(0.8, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.35, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.7);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(lofi);
  noise.start(time);
  noise.stop(time + 0.75);
  scheduleDisconnect(noise, bp, gain, lofiShaper, lofiLP);
}

// ── Register ─────────────────────────────────────────

registerSoundSet({
  id: 'lofi',
  label: 'Lo-Fi',
  instruments: {
    'kick': synthLofiKick,
    'snare': synthLofiSnare,
    'hihat-c': synthLofiHiHatClosed,
    'hihat-o': synthLofiHiHatOpen,
    'clap': synthLofiClap,
    'tom-low': synthLofiTomLow,
    'tom-high': synthLofiTomHigh,
    'ride': synthLofiRide,
  },
});
