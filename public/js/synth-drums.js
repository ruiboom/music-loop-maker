// Synthesized drum sound generators
// Drum functions: (audioContext, destination, time, velocity, note, { tune, decayMod }) => void
// Bass functions: (audioContext, destination, time, velocity, note) => void
// velocity: 0=soft, 1=medium, 2=hard

import { registerOpenHiHat, chokeOpenHiHat } from './hihat-choke.js';
import { VELOCITY_GAIN, getNoiseBuffer, scheduleDisconnect } from './audio-utils.js';
import { NOTE_NAMES, noteToFreq } from './music-utils.js';

// Re-export for backward compatibility
export { VELOCITY_GAIN, noteToFreq, NOTE_NAMES };

// All notes in the bass range C2-B3
export const BASS_NOTES = [];
for (let oct = 2; oct <= 3; oct++) {
  for (const n of NOTE_NAMES) {
    BASS_NOTES.push(`${n}${oct}`);
  }
}

// All notes in the pad range C3-B5
export const PAD_NOTES = [];
for (let oct = 3; oct <= 5; oct++) {
  for (const n of NOTE_NAMES) {
    PAD_NOTES.push(`${n}${oct}`);
  }
}

// Chord interval definitions (semitones from root)
export const CHORD_INTERVALS = {
  none: [0],
  maj:  [0, 4, 7],
  min:  [0, 3, 7],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  dom7: [0, 4, 7, 10],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  dim:  [0, 3, 6],
  aug:  [0, 4, 8],
};

// ── Kick ──────────────────────────────────────────────

export function synthKick(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  const vel = VELOCITY_GAIN[velocity];
  const tr = Math.pow(2, tune / 12);
  const dm = decayMod;

  // Body oscillator — sine, frequency sweep 150→40Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150 * tr, time);
  osc.frequency.exponentialRampToValueAtTime(40 * tr, time + 0.3 * dm);
  oscGain.gain.setValueAtTime(vel, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.4 * dm);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.45 * dm);
  scheduleDisconnect(osc, oscGain);

  // Click/attack — sine at 300Hz, very short
  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = 'sine';
  click.frequency.setValueAtTime(300 * tr, time);
  clickGain.gain.setValueAtTime(vel * 0.6, time);
  clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.03 * dm);
  click.connect(clickGain);
  clickGain.connect(dest);
  click.start(time);
  click.stop(time + 0.05 * dm);
  scheduleDisconnect(click, clickGain);
}

// ── Snare ─────────────────────────────────────────────

export function synthSnare(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  const vel = VELOCITY_GAIN[velocity];
  const tr = Math.pow(2, tune / 12);
  const dm = decayMod;

  // Tonal body — triangle at 185Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(185 * tr, time);
  oscGain.gain.setValueAtTime(vel * 0.7, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1 * dm);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.12 * dm);
  scheduleDisconnect(osc, oscGain);

  // Noise — white noise through bandpass
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const noiseGain = ctx.createGain();
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(3000 * tr, time);
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(5000 * tr, time);
  bandpass.Q.setValueAtTime(0.8, time);

  noiseGain.gain.setValueAtTime(vel * 0.8, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.2 * dm);

  noise.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.22 * dm);
  scheduleDisconnect(noise, highpass, bandpass, noiseGain);
}

// ── Hi-Hat (shared metallic oscillator bank) ──────────

const HH_RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];
const HH_FUNDAMENTAL = 40;

function createHiHatOscillators(ctx, dest, time, velocity, decayTime, highpassFreq, tuneRatio) {
  const vel = VELOCITY_GAIN[velocity];
  const masterGain = ctx.createGain();
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(10000 * tuneRatio, time);
  bandpass.Q.setValueAtTime(1, time);
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(highpassFreq * tuneRatio, time);

  masterGain.gain.setValueAtTime(vel * 0.5, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + decayTime);

  let lastOsc = null;
  for (const ratio of HH_RATIOS) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(HH_FUNDAMENTAL * ratio * tuneRatio, time);
    osc.connect(bandpass);
    osc.start(time);
    osc.stop(time + decayTime + 0.02);
    lastOsc = osc;
  }

  bandpass.connect(highpass);
  highpass.connect(masterGain);
  masterGain.connect(dest);

  // Disconnect entire subgraph when last oscillator ends
  if (lastOsc) scheduleDisconnect(lastOsc, bandpass, highpass, masterGain);

  return masterGain;
}

export function synthHiHatClosed(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  chokeOpenHiHat(time);
  const tr = Math.pow(2, tune / 12);
  createHiHatOscillators(ctx, dest, time, velocity, 0.05 * decayMod, 7000, tr);
}

export function synthHiHatOpen(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  chokeOpenHiHat(time);
  const tr = Math.pow(2, tune / 12);
  const gainNode = createHiHatOscillators(ctx, dest, time, velocity, 0.3 * decayMod, 6000, tr);
  registerOpenHiHat(gainNode);
}

// ── Clap ──────────────────────────────────────────────

export function synthClap(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getNoiseBuffer(ctx);
  const tr = Math.pow(2, tune / 12);
  const dm = decayMod;

  // Layer 1: Transient bursts — 3 staggered with timing jitter
  const baseOffsets = [0, 0.018 * dm, 0.036 * dm];
  for (const base of baseOffsets) {
    const jitter = (Math.random() - 0.5) * 0.006;
    const offset = Math.max(0, base + jitter);
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3500 * tr, time + offset);
    bp.Q.setValueAtTime(2.0, time + offset);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vel * 0.55, time + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.018 * dm);
    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(time + offset);
    noise.stop(time + offset + 0.025 * dm);
    scheduleDisconnect(noise, bp, gain);
  }

  // Layer 2: HF slap brightness (first burst)
  const slap = ctx.createBufferSource();
  slap.buffer = buf;
  const slapHP = ctx.createBiquadFilter();
  slapHP.type = 'highpass';
  slapHP.frequency.setValueAtTime(7000 * tr, time);
  const slapGain = ctx.createGain();
  slapGain.gain.setValueAtTime(vel * 0.25, time);
  slapGain.gain.exponentialRampToValueAtTime(0.001, time + 0.012 * dm);
  slap.connect(slapHP);
  slapHP.connect(slapGain);
  slapGain.connect(dest);
  slap.start(time);
  slap.stop(time + 0.02 * dm);
  scheduleDisconnect(slap, slapHP, slapGain);

  // Layer 3: Body resonance (~1kHz)
  const body = ctx.createBufferSource();
  body.buffer = buf;
  const bodyBP = ctx.createBiquadFilter();
  bodyBP.type = 'bandpass';
  bodyBP.frequency.setValueAtTime(1000 * tr, time);
  bodyBP.Q.setValueAtTime(3, time);
  const bodyGain = ctx.createGain();
  bodyGain.gain.setValueAtTime(vel * 0.18, time);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08 * dm);
  body.connect(bodyBP);
  bodyBP.connect(bodyGain);
  bodyGain.connect(dest);
  body.start(time);
  body.stop(time + 0.1 * dm);
  scheduleDisconnect(body, bodyBP, bodyGain);

  // Layer 4: Extended tail — dual bandpass
  const tailLow = ctx.createBufferSource();
  tailLow.buffer = buf;
  const tailLowBP = ctx.createBiquadFilter();
  tailLowBP.type = 'bandpass';
  tailLowBP.frequency.setValueAtTime(2000 * tr, time + 0.04 * dm);
  tailLowBP.Q.setValueAtTime(0.6, time + 0.04 * dm);
  const tailLowGain = ctx.createGain();
  tailLowGain.gain.setValueAtTime(vel * 0.2, time + 0.04 * dm);
  tailLowGain.gain.exponentialRampToValueAtTime(0.001, time + 0.28 * dm);
  tailLow.connect(tailLowBP);
  tailLowBP.connect(tailLowGain);
  tailLowGain.connect(dest);
  tailLow.start(time + 0.04 * dm);
  tailLow.stop(time + 0.3 * dm);
  scheduleDisconnect(tailLow, tailLowBP, tailLowGain);

  const tailHigh = ctx.createBufferSource();
  tailHigh.buffer = buf;
  const tailHighBP = ctx.createBiquadFilter();
  tailHighBP.type = 'bandpass';
  tailHighBP.frequency.setValueAtTime(5000 * tr, time + 0.04 * dm);
  tailHighBP.Q.setValueAtTime(0.8, time + 0.04 * dm);
  const tailHighGain = ctx.createGain();
  tailHighGain.gain.setValueAtTime(vel * 0.12, time + 0.04 * dm);
  tailHighGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25 * dm);
  tailHigh.connect(tailHighBP);
  tailHighBP.connect(tailHighGain);
  tailHighGain.connect(dest);
  tailHigh.start(time + 0.04 * dm);
  tailHigh.stop(time + 0.27 * dm);
  scheduleDisconnect(tailHigh, tailHighBP, tailHighGain);
}

// ── Tom Low ───────────────────────────────────────────

export function synthTomLow(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  const vel = VELOCITY_GAIN[velocity];
  const tr = Math.pow(2, tune / 12);
  const dm = decayMod;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(200 * tr, time);
  osc.frequency.exponentialRampToValueAtTime(80 * tr, time + 0.25 * dm);
  gain.gain.setValueAtTime(vel * 0.9, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3 * dm);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.32 * dm);
  scheduleDisconnect(osc, gain);
}

// ── Tom High ──────────────────────────────────────────

export function synthTomHigh(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  const vel = VELOCITY_GAIN[velocity];
  const tr = Math.pow(2, tune / 12);
  const dm = decayMod;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(350 * tr, time);
  osc.frequency.exponentialRampToValueAtTime(150 * tr, time + 0.2 * dm);
  gain.gain.setValueAtTime(vel * 0.85, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25 * dm);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.27 * dm);
  scheduleDisconnect(osc, gain);
}

// ── Ride ──────────────────────────────────────────────

export function synthRide(ctx, dest, time, velocity, _note, { tune = 0, decayMod = 1.0 } = {}) {
  const vel = VELOCITY_GAIN[velocity];
  const tr = Math.pow(2, tune / 12);
  const dm = decayMod;
  const RIDE_RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const RIDE_FUNDAMENTAL = 55;

  const masterGain = ctx.createGain();
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(8000 * tr, time);
  bandpass.Q.setValueAtTime(0.8, time);
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(5000 * tr, time);

  masterGain.gain.setValueAtTime(vel * 0.4, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + 1.0 * dm);

  let lastOsc = null;
  for (const ratio of RIDE_RATIOS) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(RIDE_FUNDAMENTAL * ratio * tr, time);
    osc.connect(bandpass);
    osc.start(time);
    osc.stop(time + 1.05 * dm);
    lastOsc = osc;
  }

  bandpass.connect(highpass);
  highpass.connect(masterGain);
  masterGain.connect(dest);

  if (lastOsc) scheduleDisconnect(lastOsc, bandpass, highpass, masterGain);
}

// ── Bass Synth (Sawtooth) ─────────────────────────────

export function synthBassSaw(ctx, dest, time, velocity, note) {
  const vel = VELOCITY_GAIN[velocity];
  const freq = noteToFreq(note);

  // Sawtooth oscillator
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);

  // Low-pass filter with cutoff envelope (punchy attack)
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(8, time);
  filter.frequency.setValueAtTime(freq * 12, time);
  filter.frequency.exponentialRampToValueAtTime(freq * 2, time + 0.15);

  // Amplitude envelope
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.7, time);
  gain.gain.setValueAtTime(vel * 0.7, time + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.4);
  scheduleDisconnect(osc, filter, gain);
}

// ── Bass Synth (Sine Sub) ─────────────────────────────

export function synthBassSine(ctx, dest, time, velocity, note) {
  const vel = VELOCITY_GAIN[velocity];
  const freq = noteToFreq(note);

  // Pure sine — clean sub bass
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);

  // Amplitude envelope — longer decay for sub
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.9, time);
  gain.gain.setValueAtTime(vel * 0.9, time + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.6);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.65);
  scheduleDisconnect(osc, gain);
}
