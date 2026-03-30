// Synthesized drum sound generators
// Drum functions: (audioContext, destination, time, velocity) => void
// Bass functions: (audioContext, destination, time, velocity, note) => void
// velocity: 0=soft, 1=medium, 2=hard

export const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// ── Note-to-frequency conversion ─────────────────────

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_ALIASES = { 'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#' };

export function noteToFreq(noteName) {
  if (!noteName) return 65.41; // default C2
  let name = noteName.replace(/\d+$/, '');
  const octave = parseInt(noteName.match(/\d+$/)?.[0] ?? '2');
  if (NOTE_ALIASES[name]) name = NOTE_ALIASES[name];
  const semitone = NOTE_NAMES.indexOf(name);
  if (semitone === -1) return 65.41;
  // MIDI note: C2 = 36
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// All notes in the bass range C2-B3
export const BASS_NOTES = [];
for (let oct = 2; oct <= 3; oct++) {
  for (const n of NOTE_NAMES) {
    BASS_NOTES.push(`${n}${oct}`);
  }
}

// Shared white noise buffer (created lazily)
let noiseBuffer = null;

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = ctx.sampleRate * 2;
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

// ── Kick ──────────────────────────────────────────────

export function synthKick(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Body oscillator — sine, frequency sweep 150→40Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, time);
  osc.frequency.exponentialRampToValueAtTime(40, time + 0.3);
  oscGain.gain.setValueAtTime(vel, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.45);

  // Click/attack — sine at 300Hz, very short
  const click = ctx.createOscillator();
  const clickGain = ctx.createGain();
  click.type = 'sine';
  click.frequency.setValueAtTime(300, time);
  clickGain.gain.setValueAtTime(vel * 0.6, time);
  clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
  click.connect(clickGain);
  clickGain.connect(dest);
  click.start(time);
  click.stop(time + 0.05);
}

// ── Snare ─────────────────────────────────────────────

export function synthSnare(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];

  // Tonal body — triangle at 185Hz
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(185, time);
  oscGain.gain.setValueAtTime(vel * 0.7, time);
  oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  osc.connect(oscGain);
  oscGain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.12);

  // Noise — white noise through bandpass
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);
  const noiseGain = ctx.createGain();
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(3000, time);
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(5000, time);
  bandpass.Q.setValueAtTime(0.8, time);

  noiseGain.gain.setValueAtTime(vel * 0.8, time);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

  noise.connect(highpass);
  highpass.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.22);
}

// ── Hi-Hat (shared metallic oscillator bank) ──────────

const HH_RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];
const HH_FUNDAMENTAL = 40;

function createHiHatOscillators(ctx, dest, time, velocity, decayTime, highpassFreq) {
  const vel = VELOCITY_GAIN[velocity];
  const masterGain = ctx.createGain();
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(10000, time);
  bandpass.Q.setValueAtTime(1, time);
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(highpassFreq, time);

  masterGain.gain.setValueAtTime(vel * 0.5, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + decayTime);

  for (const ratio of HH_RATIOS) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(HH_FUNDAMENTAL * ratio, time);
    osc.connect(bandpass);
    osc.start(time);
    osc.stop(time + decayTime + 0.02);
  }

  bandpass.connect(highpass);
  highpass.connect(masterGain);
  masterGain.connect(dest);

  return masterGain;
}

// Track current open hi-hat for choking
let openHiHatGain = null;

export function synthHiHatClosed(ctx, dest, time, velocity) {
  // Choke any open hi-hat
  if (openHiHatGain) {
    try {
      openHiHatGain.gain.cancelScheduledValues(time);
      openHiHatGain.gain.setValueAtTime(openHiHatGain.gain.value, time);
      openHiHatGain.gain.exponentialRampToValueAtTime(0.001, time + 0.01);
    } catch (e) { /* already stopped */ }
    openHiHatGain = null;
  }
  createHiHatOscillators(ctx, dest, time, velocity, 0.05, 7000);
}

export function synthHiHatOpen(ctx, dest, time, velocity) {
  // Choke previous open hi-hat
  if (openHiHatGain) {
    try {
      openHiHatGain.gain.cancelScheduledValues(time);
      openHiHatGain.gain.setValueAtTime(openHiHatGain.gain.value, time);
      openHiHatGain.gain.exponentialRampToValueAtTime(0.001, time + 0.01);
    } catch (e) { /* already stopped */ }
  }
  openHiHatGain = createHiHatOscillators(ctx, dest, time, velocity, 0.3, 6000);
}

// ── Clap ──────────────────────────────────────────────

export function synthClap(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const buf = getNoiseBuffer(ctx);

  // 3 staggered short bursts
  const offsets = [0, 0.02, 0.04];
  for (const offset of offsets) {
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2500, time + offset);
    filter.Q.setValueAtTime(1.5, time + offset);

    gain.gain.setValueAtTime(vel * 0.6, time + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, time + offset + 0.02);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(time + offset);
    noise.stop(time + offset + 0.03);
  }

  // Reverb tail
  const tailNoise = ctx.createBufferSource();
  tailNoise.buffer = buf;
  const tailGain = ctx.createGain();
  const tailFilter = ctx.createBiquadFilter();
  tailFilter.type = 'bandpass';
  tailFilter.frequency.setValueAtTime(2500, time + 0.04);
  tailFilter.Q.setValueAtTime(0.5, time + 0.04);

  tailGain.gain.setValueAtTime(vel * 0.3, time + 0.04);
  tailGain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

  tailNoise.connect(tailFilter);
  tailFilter.connect(tailGain);
  tailGain.connect(dest);
  tailNoise.start(time + 0.04);
  tailNoise.stop(time + 0.22);
}

// ── Tom Low ───────────────────────────────────────────

export function synthTomLow(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(200, time);
  osc.frequency.exponentialRampToValueAtTime(80, time + 0.25);
  gain.gain.setValueAtTime(vel * 0.9, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.32);
}

// ── Tom High ──────────────────────────────────────────

export function synthTomHigh(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(350, time);
  osc.frequency.exponentialRampToValueAtTime(150, time + 0.2);
  gain.gain.setValueAtTime(vel * 0.85, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.27);
}

// ── Ride ──────────────────────────────────────────────

export function synthRide(ctx, dest, time, velocity) {
  const vel = VELOCITY_GAIN[velocity];
  const RIDE_RATIOS = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const RIDE_FUNDAMENTAL = 55;

  const masterGain = ctx.createGain();
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(8000, time);
  bandpass.Q.setValueAtTime(0.8, time);
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.setValueAtTime(5000, time);

  masterGain.gain.setValueAtTime(vel * 0.4, time);
  masterGain.gain.exponentialRampToValueAtTime(0.001, time + 1.0);

  for (const ratio of RIDE_RATIOS) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(RIDE_FUNDAMENTAL * ratio, time);
    osc.connect(bandpass);
    osc.start(time);
    osc.stop(time + 1.05);
  }

  bandpass.connect(highpass);
  highpass.connect(masterGain);
  masterGain.connect(dest);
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
}
