// FM / Electronic Sound Set — metallic, bell-like, modern electronic
// All sounds use frequency modulation: modulator → GainNode → carrier.frequency
// All functions follow signature: (ctx, dest, time, velocity) => void

import { registerSoundSet, registerOpenHiHat, chokeOpenHiHat } from '../sound-sets.js';
import { scheduleDisconnect } from '../audio-utils.js';

const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// ── FM helper ────────────────────────────────────────
// Creates a 2-op FM pair: modulator → modGain → carrier.frequency

function createFMPair(ctx, time, carrierFreq, carrierType, modFreq, modType, modDepth) {
  const carrier = ctx.createOscillator();
  carrier.type = carrierType;
  carrier.frequency.setValueAtTime(carrierFreq, time);

  const modulator = ctx.createOscillator();
  modulator.type = modType;
  modulator.frequency.setValueAtTime(modFreq, time);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(modDepth, time);

  modulator.connect(modGain);
  modGain.connect(carrier.frequency);

  return { carrier, modulator, modGain };
}

// ── Kick ─────────────────────────────────────────────
// FM sine: mod index sweeps from high to 0

function synthFMKick(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const { carrier, modulator, modGain } = createFMPair(
    ctx, time, 50, 'sine', 100, 'sine', 400
  );

  // Sweep mod index down
  modGain.gain.exponentialRampToValueAtTime(1, time + 0.15);

  // Carrier pitch sweep
  carrier.frequency.exponentialRampToValueAtTime(30, time + 0.3);
  modulator.frequency.exponentialRampToValueAtTime(60, time + 0.3);

  const ampGain = ctx.createGain();
  ampGain.gain.setValueAtTime(vel * 1.0, time);
  ampGain.gain.exponentialRampToValueAtTime(0.001, time + 0.5);

  carrier.connect(ampGain);
  ampGain.connect(dest);
  carrier.start(time);
  modulator.start(time);
  carrier.stop(time + 0.55);
  modulator.stop(time + 0.55);
  scheduleDisconnect(carrier, ampGain, modGain);
}

// ── Snare ────────────────────────────────────────────
// FM noise-like texture from high ratio + tonal body

function synthFMSnare(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // FM tonal body — low carrier, high mod ratio for inharmonic clang
  const { carrier: c1, modulator: m1, modGain: mg1 } = createFMPair(
    ctx, time, 185, 'sine', 587, 'sine', 300
  );
  mg1.gain.exponentialRampToValueAtTime(10, time + 0.12);
  const g1 = ctx.createGain();
  g1.gain.setValueAtTime(vel * 0.5, time);
  g1.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  c1.connect(g1);
  g1.connect(dest);
  c1.start(time);
  m1.start(time);
  c1.stop(time + 0.14);
  m1.stop(time + 0.14);
  scheduleDisconnect(c1, g1, mg1);

  // FM noise layer — very high mod ratio for noise-like tones
  const { carrier: c2, modulator: m2, modGain: mg2 } = createFMPair(
    ctx, time, 800, 'square', 3137, 'square', 800
  );
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(3000, time);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(vel * 0.4, time);
  g2.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  c2.connect(hp);
  hp.connect(g2);
  g2.connect(dest);
  c2.start(time);
  m2.start(time);
  c2.stop(time + 0.2);
  m2.stop(time + 0.2);
  scheduleDisconnect(c2, hp, g2, mg2);
}

// ── Hi-Hats ─────────────────────────────────────────
// Multiple FM pairs at inharmonic ratios for metallic bell character

function createFMHiHat(ctx, dest, time, velocity, decayTime) {
  const vel = VELOCITY_GAIN[velocity];
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(vel * 0.4, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + decayTime);

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(7000, time);
  hp.connect(masterGain);
  masterGain.connect(dest);

  // 3 FM pairs at inharmonic ratios
  const pairs = [
    { cFreq: 340, mFreq: 889, depth: 200 },
    { cFreq: 520, mFreq: 1361, depth: 250 },
    { cFreq: 680, mFreq: 1781, depth: 180 },
  ];

  let lastCarrier = null;
  for (const p of pairs) {
    const { carrier, modulator, modGain } = createFMPair(
      ctx, time, p.cFreq, 'square', p.mFreq, 'square', p.depth
    );
    carrier.connect(hp);
    carrier.start(time);
    modulator.start(time);
    carrier.stop(time + decayTime + 0.02);
    modulator.stop(time + decayTime + 0.02);
    scheduleDisconnect(carrier, modGain);
    lastCarrier = carrier;
  }
  // Disconnect shared nodes after the last carrier ends
  scheduleDisconnect(lastCarrier, hp, masterGain);

  return masterGain;
}

function synthFMHiHatClosed(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  createFMHiHat(ctx, dest, time, velocity, 0.04);
}

function synthFMHiHatOpen(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const g = createFMHiHat(ctx, dest, time, velocity, 0.3);
  registerOpenHiHat(g);
}

// ── Clap ─────────────────────────────────────────────
// FM noise texture, sharp transient

function synthFMClap(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Multiple staggered FM bursts
  const offsets = [0, 0.014, 0.028];
  for (const base of offsets) {
    const offset = Math.max(0, base + (Math.random() - 0.5) * 0.005);
    const { carrier, modulator, modGain } = createFMPair(
      ctx, time + offset, 600, 'square', 2350, 'sine', 500
    );
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4000, time + offset);
    bp.Q.setValueAtTime(1.5, time + offset);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.4, time + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.02);
    carrier.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    carrier.start(time + offset);
    modulator.start(time + offset);
    carrier.stop(time + offset + 0.03);
    modulator.stop(time + offset + 0.03);
    scheduleDisconnect(carrier, bp, gain, modGain);
  }

  // FM tail
  const { carrier: tc, modulator: tm, modGain: tmg } = createFMPair(
    ctx, time + 0.04, 500, 'sine', 1970, 'sine', 300
  );
  tmg.gain.exponentialRampToValueAtTime(10, time + 0.25);
  const tGain = ctx.createGain();
  tGain.gain.setValueAtTime(vel * 0.2, time + 0.04);
  tGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  tc.connect(tGain);
  tGain.connect(dest);
  tc.start(time + 0.04);
  tm.start(time + 0.04);
  tc.stop(time + 0.27);
  tm.stop(time + 0.27);
  scheduleDisconnect(tc, tGain, tmg);
}

// ── Toms ─────────────────────────────────────────────
// FM sine with moderate mod index for overtone richness

function synthFMTomLow(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const { carrier, modulator, modGain } = createFMPair(
    ctx, time, 200, 'sine', 280, 'sine', 200
  );

  carrier.frequency.exponentialRampToValueAtTime(80, time + 0.25);
  modulator.frequency.exponentialRampToValueAtTime(112, time + 0.25);
  modGain.gain.exponentialRampToValueAtTime(20, time + 0.2);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.8, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  carrier.connect(gain);
  gain.connect(dest);
  carrier.start(time);
  modulator.start(time);
  carrier.stop(time + 0.37);
  modulator.stop(time + 0.37);
  scheduleDisconnect(carrier, gain, modGain);
}

function synthFMTomHigh(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const { carrier, modulator, modGain } = createFMPair(
    ctx, time, 350, 'sine', 490, 'sine', 250
  );

  carrier.frequency.exponentialRampToValueAtTime(150, time + 0.2);
  modulator.frequency.exponentialRampToValueAtTime(210, time + 0.2);
  modGain.gain.exponentialRampToValueAtTime(15, time + 0.18);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.75, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
  carrier.connect(gain);
  gain.connect(dest);
  carrier.start(time);
  modulator.start(time);
  carrier.stop(time + 0.3);
  modulator.stop(time + 0.3);
  scheduleDisconnect(carrier, gain, modGain);
}

// ── Ride ─────────────────────────────────────────────
// 3 FM pairs, long decay, bell-like quality

function synthFMRide(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(vel * 0.35, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + 1.2);
  masterGain.connect(dest);

  const pairs = [
    { cFreq: 440, mFreq: 1153, depth: 150, type: 'sine' },
    { cFreq: 587, mFreq: 1537, depth: 120, type: 'triangle' },
    { cFreq: 740, mFreq: 1939, depth: 100, type: 'sine' },
  ];

  let lastCarrier = null;
  for (const p of pairs) {
    const { carrier, modulator, modGain } = createFMPair(
      ctx, time, p.cFreq, p.type, p.mFreq, 'sine', p.depth
    );
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(6000, time);
    bp.Q.setValueAtTime(0.5, time);
    carrier.connect(bp);
    bp.connect(masterGain);
    carrier.start(time);
    modulator.start(time);
    carrier.stop(time + 1.25);
    modulator.stop(time + 1.25);
    scheduleDisconnect(carrier, bp, modGain);
    lastCarrier = carrier;
  }
  // Disconnect shared masterGain after the last carrier ends
  scheduleDisconnect(lastCarrier, masterGain);

  // Bell ping attack
  const { carrier: bell, modulator: bellMod, modGain: bellMg } = createFMPair(
    ctx, time, 2000, 'sine', 5240, 'sine', 500
  );
  bellMg.gain.exponentialRampToValueAtTime(10, time + 0.05);
  const bellGain = ctx.createGain();
  bellGain.gain.setValueAtTime(vel * 0.15, time);
  bellGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
  bell.connect(bellGain);
  bellGain.connect(dest);
  bell.start(time);
  bellMod.start(time);
  bell.stop(time + 0.17);
  bellMod.stop(time + 0.17);
  scheduleDisconnect(bell, bellGain, bellMg);
}

// ── Register ─────────────────────────────────────────

registerSoundSet({
  id: 'fm',
  label: 'FM Synth',
  instruments: {
    'kick': synthFMKick,
    'snare': synthFMSnare,
    'hihat-c': synthFMHiHatClosed,
    'hihat-o': synthFMHiHatOpen,
    'clap': synthFMClap,
    'tom-low': synthFMTomLow,
    'tom-high': synthFMTomHigh,
    'ride': synthFMRide,
  },
});
