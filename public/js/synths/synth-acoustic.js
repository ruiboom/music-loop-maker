// Acoustic Sound Set — noise-heavy, realistic layering, room-like
// All functions follow signature: (ctx, dest, time, velocity) => void

import { registerSoundSet, getSharedNoiseBuffer, registerOpenHiHat, chokeOpenHiHat } from '../sound-sets.js';
import { scheduleDisconnect } from '../audio-utils.js';

const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// ── Kick ─────────────────────────────────────────────
// Sine body + bandpass noise "beater" transient, body resonance

function synthAcousticKick(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Body — sine with resonance
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, time);
  osc.frequency.exponentialRampToValueAtTime(50, time + 0.2);
  oscGain.gain.setValueAtTime(vel * 0.9, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.37);
  scheduleDisconnect(osc, oscGain);

  // Beater transient — bandpass noise 100-400Hz
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(250, time);
  bp.Q.setValueAtTime(1.5, time);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(vel * 0.5, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.06);
  scheduleDisconnect(noise, bp, noiseGain);

  // Shell resonance — low sine
  const res = ctx.createOscillator();
  const resGain = ctx.createGain();
  res.type = 'sine';
  res.frequency.setValueAtTime(80, time);
  resGain.gain.setValueAtTime(vel * 0.3, time + 0.01);
  resGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  res.connect(resGain);
  resGain.connect(dest);
  res.start(time);
  res.stop(time + 0.27);
  scheduleDisconnect(res, resGain);
}

// ── Snare ────────────────────────────────────────────
// Multi-layer: wire buzz, shell resonance, air burst

function synthAcousticSnare(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getSharedNoiseBuffer(ctx);

  // Shell — triangle + sine at 200Hz
  const shell = ctx.createOscillator();
  const shellGain = ctx.createGain();
  shell.type = 'triangle';
  shell.frequency.setValueAtTime(200, time);
  shellGain.gain.setValueAtTime(vel * 0.5, time);
  shellGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  shell.connect(shellGain);
  shellGain.connect(dest);
  shell.start(time);
  shell.stop(time + 0.12);
  scheduleDisconnect(shell, shellGain);

  // Shell resonance — bandpass noise 200-400Hz
  const shellNoise = ctx.createBufferSource();
  shellNoise.buffer = buf;
  const shellBP = ctx.createBiquadFilter();
  shellBP.type = 'bandpass';
  shellBP.frequency.setValueAtTime(300, time);
  shellBP.Q.setValueAtTime(2, time);
  const shellNoiseGain = ctx.createGain();
  shellNoiseGain.gain.setValueAtTime(vel * 0.3, time);
  shellNoiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
  shellNoise.connect(shellBP);
  shellBP.connect(shellNoiseGain);
  shellNoiseGain.connect(dest);
  shellNoise.start(time);
  shellNoise.stop(time + 0.1);
  scheduleDisconnect(shellNoise, shellBP, shellNoiseGain);

  // Snare wire buzz — HP noise at 2kHz, longer tail
  const wire = ctx.createBufferSource();
  wire.buffer = buf;
  const wireHP = ctx.createBiquadFilter();
  wireHP.type = 'highpass';
  wireHP.frequency.setValueAtTime(2000, time);
  const wireLPWarmth = ctx.createBiquadFilter();
  wireLPWarmth.type = 'lowpass';
  wireLPWarmth.frequency.setValueAtTime(8000, time);
  const wireGain = ctx.createGain();
  wireGain.gain.setValueAtTime(vel * 0.6, time);
  wireGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  wire.connect(wireHP);
  wireHP.connect(wireLPWarmth);
  wireLPWarmth.connect(wireGain);
  wireGain.connect(dest);
  wire.start(time);
  wire.stop(time + 0.27);
  scheduleDisconnect(wire, wireHP, wireLPWarmth, wireGain);

  // Air burst — short wide noise
  const air = ctx.createBufferSource();
  air.buffer = buf;
  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(vel * 0.15, time);
  airGain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
  air.connect(airGain);
  airGain.connect(dest);
  air.start(time);
  air.stop(time + 0.05);
  scheduleDisconnect(air, airGain);
}

// ── Hi-Hats ─────────────────────────────────────────
// Pure noise through bandpass, no oscillator banks, more natural

function synthAcousticHiHatClosed(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const vel = VELOCITY_GAIN[velocity];

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(8000, time);
  bp.Q.setValueAtTime(0.8, time);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(6000, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.45, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
  noise.connect(bp);
  bp.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.06);
  scheduleDisconnect(noise, bp, hp, gain);
}

function synthAcousticHiHatOpen(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const vel = VELOCITY_GAIN[velocity];

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(7000, time);
  bp.Q.setValueAtTime(0.6, time);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(5000, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.4, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
  noise.connect(bp);
  bp.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.42);
  scheduleDisconnect(noise, bp, hp, gain);
  registerOpenHiHat(gain);
}

// ── Clap ─────────────────────────────────────────────
// 5 staggered noise bursts with random timing

function synthAcousticClap(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getSharedNoiseBuffer(ctx);

  const burstCount = 5;
  for (let i = 0; i < burstCount; i++) {
    const base = i * 0.012;
    const jitter = (Math.random() - 0.5) * 0.008;
    const offset = Math.max(0, base + jitter);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3000 + Math.random() * 1000, time + offset);
    bp.Q.setValueAtTime(1.5 + Math.random(), time + offset);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * (0.3 + Math.random() * 0.2), time + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.015);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(time + offset);
    noise.stop(time + offset + 0.025);
    scheduleDisconnect(noise, bp, gain);
  }

  // Tail
  const tail = ctx.createBufferSource();
  tail.buffer = buf;
  const tailBP = ctx.createBiquadFilter();
  tailBP.type = 'bandpass';
  tailBP.frequency.setValueAtTime(2500, time + 0.06);
  tailBP.Q.setValueAtTime(0.5, time + 0.06);
  const tailGain = ctx.createGain();
  tailGain.gain.setValueAtTime(vel * 0.2, time + 0.06);
  tailGain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  tail.connect(tailBP);
  tailBP.connect(tailGain);
  tailGain.connect(dest);
  tail.start(time + 0.06);
  tail.stop(time + 0.37);
  scheduleDisconnect(tail, tailBP, tailGain);
}

// ── Toms ─────────────────────────────────────────────
// 2-3 sine partials for body resonance

function synthAcousticTomLow(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Fundamental
  const osc1 = ctx.createOscillator();
  const g1 = ctx.createGain();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(180, time);
  osc1.frequency.exponentialRampToValueAtTime(75, time + 0.3);
  g1.gain.setValueAtTime(vel * 0.7, time);
  g1.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  osc1.connect(g1);
  g1.connect(dest);
  osc1.start(time);
  osc1.stop(time + 0.37);
  scheduleDisconnect(osc1, g1);

  // 2nd partial
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(360, time);
  osc2.frequency.exponentialRampToValueAtTime(150, time + 0.15);
  g2.gain.setValueAtTime(vel * 0.2, time);
  g2.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  osc2.connect(g2);
  g2.connect(dest);
  osc2.start(time);
  osc2.stop(time + 0.14);
  scheduleDisconnect(osc2, g2);

  // 3rd partial
  const osc3 = ctx.createOscillator();
  const g3 = ctx.createGain();
  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(540, time);
  osc3.frequency.exponentialRampToValueAtTime(225, time + 0.08);
  g3.gain.setValueAtTime(vel * 0.08, time);
  g3.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
  osc3.connect(g3);
  g3.connect(dest);
  osc3.start(time);
  osc3.stop(time + 0.08);
  scheduleDisconnect(osc3, g3);

  // Beater noise
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(400, time);
  bp.Q.setValueAtTime(2, time);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(vel * 0.2, time);
  ng.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
  noise.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  noise.start(time);
  noise.stop(time + 0.04);
  scheduleDisconnect(noise, bp, ng);
}

function synthAcousticTomHigh(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Fundamental
  const osc1 = ctx.createOscillator();
  const g1 = ctx.createGain();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(320, time);
  osc1.frequency.exponentialRampToValueAtTime(140, time + 0.22);
  g1.gain.setValueAtTime(vel * 0.65, time);
  g1.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
  osc1.connect(g1);
  g1.connect(dest);
  osc1.start(time);
  osc1.stop(time + 0.3);
  scheduleDisconnect(osc1, g1);

  // 2nd partial
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(640, time);
  osc2.frequency.exponentialRampToValueAtTime(280, time + 0.1);
  g2.gain.setValueAtTime(vel * 0.18, time);
  g2.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
  osc2.connect(g2);
  g2.connect(dest);
  osc2.start(time);
  osc2.stop(time + 0.1);
  scheduleDisconnect(osc2, g2);

  // Beater noise
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(600, time);
  bp.Q.setValueAtTime(2, time);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(vel * 0.18, time);
  ng.gain.exponentialRampToValueAtTime(0.001, time + 0.02);
  noise.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  noise.start(time);
  noise.stop(time + 0.03);
  scheduleDisconnect(noise, bp, ng);
}

// ── Ride ─────────────────────────────────────────────
// Noise through multiple bandpass stages for wash character

function synthAcousticRide(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Bell attack
  const noise1 = ctx.createBufferSource();
  noise1.buffer = getSharedNoiseBuffer(ctx);
  const bp1 = ctx.createBiquadFilter();
  bp1.type = 'bandpass';
  bp1.frequency.setValueAtTime(5000, time);
  bp1.Q.setValueAtTime(3, time);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(vel * 0.3, time);
  g1.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
  noise1.connect(bp1);
  bp1.connect(g1);
  g1.connect(dest);
  noise1.start(time);
  noise1.stop(time + 0.17);
  scheduleDisconnect(noise1, bp1, g1);

  // Shimmer body
  const noise2 = ctx.createBufferSource();
  noise2.buffer = getSharedNoiseBuffer(ctx);
  const bp2 = ctx.createBiquadFilter();
  bp2.type = 'bandpass';
  bp2.frequency.setValueAtTime(8000, time);
  bp2.Q.setValueAtTime(0.6, time);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(4000, time);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(vel * 0.25, time);
  g2.gain.exponentialRampToValueAtTime(0.001, time + 1.0);
  noise2.connect(bp2);
  bp2.connect(hp);
  hp.connect(g2);
  g2.connect(dest);
  noise2.start(time);
  noise2.stop(time + 1.05);
  scheduleDisconnect(noise2, bp2, hp, g2);

  // Low wash
  const noise3 = ctx.createBufferSource();
  noise3.buffer = getSharedNoiseBuffer(ctx);
  const bp3 = ctx.createBiquadFilter();
  bp3.type = 'bandpass';
  bp3.frequency.setValueAtTime(3000, time);
  bp3.Q.setValueAtTime(1, time);
  const g3 = ctx.createGain();
  g3.gain.setValueAtTime(vel * 0.1, time);
  g3.gain.exponentialRampToValueAtTime(0.001, time + 0.6);
  noise3.connect(bp3);
  bp3.connect(g3);
  g3.connect(dest);
  noise3.start(time);
  noise3.stop(time + 0.65);
  scheduleDisconnect(noise3, bp3, g3);
}

// ── Register ─────────────────────────────────────────

registerSoundSet({
  id: 'acoustic',
  label: 'Acoustic',
  instruments: {
    'kick': synthAcousticKick,
    'snare': synthAcousticSnare,
    'hihat-c': synthAcousticHiHatClosed,
    'hihat-o': synthAcousticHiHatOpen,
    'clap': synthAcousticClap,
    'tom-low': synthAcousticTomLow,
    'tom-high': synthAcousticTomHigh,
    'ride': synthAcousticRide,
  },
});
