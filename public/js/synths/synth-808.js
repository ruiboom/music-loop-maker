// TR-808 / Minimal Sound Set — deep sub, tight, minimal
// All functions follow signature: (ctx, dest, time, velocity) => void

import { registerSoundSet, getSharedNoiseBuffer, registerOpenHiHat, chokeOpenHiHat } from '../sound-sets.js';
import { scheduleDisconnect } from '../audio-utils.js';

const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// ── Kick ─────────────────────────────────────────────
// Pure sine, very slow sweep, long decay, massive sub

function synth808Kick(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(55, time);
  osc.frequency.exponentialRampToValueAtTime(30, time + 0.5);
  gain.gain.setValueAtTime(vel * 1.1, time);
  gain.gain.setValueAtTime(vel * 1.0, time + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.7);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.75);
  scheduleDisconnect(osc, gain);

  // Subtle click
  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = 'sine';
  click.frequency.setValueAtTime(200, time);
  clickGain.gain.setValueAtTime(vel * 0.3, time);
  clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);
  click.connect(clickGain);
  clickGain.connect(dest);
  click.start(time);
  click.stop(time + 0.03);
  scheduleDisconnect(click, clickGain);
}

// ── Snare ────────────────────────────────────────────
// Short noise, lower body, tight and dry

function synth808Snare(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Tonal body — sine at 160Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(160, time);
  osc.frequency.exponentialRampToValueAtTime(120, time + 0.05);
  oscGain.gain.setValueAtTime(vel * 0.7, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.1);
  scheduleDisconnect(osc, oscGain);

  // Short tight noise
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(2500, time);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(vel * 0.7, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  noise.connect(hp);
  hp.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.12);
  scheduleDisconnect(noise, hp, noiseGain);
}

// ── Hi-Hats ─────────────────────────────────────────
// Pure noise through steep HPF

function synth808HiHatClosed(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const vel = VELOCITY_GAIN[velocity];

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(9000, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.4, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.02);
  noise.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.03);
  scheduleDisconnect(noise, hp, gain);
}

function synth808HiHatOpen(ctx, dest, time, velocity) {
  chokeOpenHiHat(time);
  const vel = VELOCITY_GAIN[velocity];

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(8000, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.4, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
  noise.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.17);
  scheduleDisconnect(noise, hp, gain);
  registerOpenHiHat(gain);
}

// ── Clap ─────────────────────────────────────────────
// Single noise burst, rimshot-like

function synth808Clap(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getSharedNoiseBuffer(ctx);

  // Single burst
  const noise = ctx.createBufferSource();
  noise.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(2500, time);
  bp.Q.setValueAtTime(3, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.7, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
  noise.connect(bp);
  bp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.1);
  scheduleDisconnect(noise, bp, gain);

  // Tonal ping for rimshot character
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(800, time);
  oscGain.gain.setValueAtTime(vel * 0.3, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.04);
  scheduleDisconnect(osc, oscGain);
}

// ── Toms ─────────────────────────────────────────────
// Pure sine, minimal overtones

function synth808TomLow(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, time);
  osc.frequency.exponentialRampToValueAtTime(60, time + 0.4);
  gain.gain.setValueAtTime(vel * 0.9, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.45);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.47);
  scheduleDisconnect(osc, gain);
}

function synth808TomHigh(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(250, time);
  osc.frequency.exponentialRampToValueAtTime(120, time + 0.3);
  gain.gain.setValueAtTime(vel * 0.85, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.35);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.37);
  scheduleDisconnect(osc, gain);
}

// ── Ride ─────────────────────────────────────────────
// Filtered noise only, gentle decay

function synth808Ride(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(7000, time);
  bp.Q.setValueAtTime(0.5, time);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(5000, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vel * 0.35, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.8);
  noise.connect(bp);
  bp.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.85);
  scheduleDisconnect(noise, bp, hp, gain);
}

// ── Register ─────────────────────────────────────────

registerSoundSet({
  id: '808',
  label: 'TR-808',
  instruments: {
    'kick': synth808Kick,
    'snare': synth808Snare,
    'hihat-c': synth808HiHatClosed,
    'hihat-o': synth808HiHatOpen,
    'clap': synth808Clap,
    'tom-low': synth808TomLow,
    'tom-high': synth808TomHigh,
    'ride': synth808Ride,
  },
});
