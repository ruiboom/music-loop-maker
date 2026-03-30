// Resample — render a single instrument hit with FX to an AudioBuffer,
// load it as the channel's sample, then strip all effects.

import { getAudioContext } from './audio-engine.js';
import { getEffectChain, restoreEffectsFromState } from './effects-rack.js';
import { getModuleByType } from './effects/fx-registry.js';
import { trigger, setSample } from './instruments.js';
import { getState, getCurrentPattern } from './state.js';

// Duration lookup for drum instruments (seconds)
const DRUM_DURATIONS = {
  'kick': 0.45,
  'snare': 0.22,
  'hihat-c': 0.08,
  'hihat-o': 0.32,
  'clap': 0.30,
  'tom-low': 0.32,
  'tom-high': 0.27,
  'ride': 1.05,
};

// Delay division table (must match fx-delay.js)
const DELAY_DIVISIONS = [
  { fraction: 1/8 },  // 1/32
  { fraction: 1/4 },  // 1/16
  { fraction: 1/2 },  // 1/8
  { fraction: 3/4 },  // 3/16
  { fraction: 1 },    // 1/4
  { fraction: 3/2 },  // 3/8
  { fraction: 2 },    // 1/2
  { fraction: 3 },    // 3/4
  { fraction: 4 },    // 1
  { fraction: 8 },    // 2
];

function computeRenderDuration(instrumentId, chainSnapshot) {
  const { bpm, synthParams, padSynthParams } = getState();
  const stepDuration = (60 / bpm) / 4;

  // Base instrument duration
  let base;
  if (instrumentId === 'bass-synth') {
    base = stepDuration + Math.max(synthParams.ampRelease, synthParams.filterRelease) + 0.05;
  } else if (instrumentId === 'pad-synth') {
    base = stepDuration + Math.max(padSynthParams.ampRelease, padSynthParams.filterRelease) + 0.05;
  } else {
    base = DRUM_DURATIONS[instrumentId] || 0.5;
  }

  // FX tail contributions
  let fxTail = 0;
  for (const snap of chainSnapshot) {
    if (snap.bypassed) continue;
    if (snap.type === 'reverb') {
      fxTail += (snap.params.decay || 1.5);
    } else if (snap.type === 'delay') {
      const div = snap.params.division ?? 4;
      const fb = (snap.params.feedback ?? 40) / 100;
      const beatMs = 60000 / bpm;
      const delaySec = (beatMs * DELAY_DIVISIONS[div].fraction) / 1000;
      if (fb > 0) {
        const repeats = Math.ceil(Math.log(0.001) / Math.log(fb));
        fxTail += Math.min(delaySec * repeats, 5.0);
      } else {
        fxTail += delaySec;
      }
    }
  }

  return Math.max(2.0, Math.min(base + fxTail + 0.5, 10.0));
}

function getDefaultNoteAndChord(instrumentId) {
  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);

  if (instrumentId === 'bass-synth') {
    const activeStep = inst?.steps.find(s => s.active);
    return { note: activeStep?.note || 'C2', chord: undefined };
  }
  if (instrumentId === 'pad-synth') {
    const activeStep = inst?.steps.find(s => s.active);
    return {
      note: activeStep?.note || 'C3',
      chord: activeStep?.chord || 'maj',
    };
  }
  return { note: undefined, chord: undefined };
}

function buildOfflineFXChain(offlineCtx, sourceGain, chainSnapshot) {
  const modules = [];

  for (const snap of chainSnapshot) {
    const reg = getModuleByType(snap.type);
    if (!reg) continue;

    let mod;
    try {
      mod = reg.factory(offlineCtx);
    } catch (err) {
      console.warn(`Resample: skipping ${snap.type} — unsupported in offline context`, err);
      continue;
    }

    mod.setParams(snap.params);
    mod.bypass(snap.bypassed);
    modules.push(mod);
  }

  // Wire the chain
  if (modules.length === 0) {
    sourceGain.connect(offlineCtx.destination);
  } else {
    sourceGain.connect(modules[0].input);
    for (let i = 0; i < modules.length - 1; i++) {
      modules[i].output.connect(modules[i + 1].input);
    }
    modules[modules.length - 1].output.connect(offlineCtx.destination);
  }

  return modules;
}

function trimSilence(liveCtx, buffer) {
  const threshold = 0.0001;
  const fadeMs = 50;
  const minSamples = Math.floor(0.1 * buffer.sampleRate);

  // Find last audible sample
  let endSample = buffer.length;
  const blockSize = 512;

  outer:
  for (let pos = buffer.length - blockSize; pos >= 0; pos -= blockSize) {
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      let sum = 0;
      const end = Math.min(pos + blockSize, buffer.length);
      for (let i = pos; i < end; i++) {
        sum += Math.abs(data[i]);
      }
      if (sum > threshold) {
        endSample = Math.min(end + blockSize, buffer.length);
        break outer;
      }
    }
  }

  // Add fade margin
  const fadeSamples = Math.floor(fadeMs * buffer.sampleRate / 1000);
  endSample = Math.min(endSample + fadeSamples, buffer.length);
  endSample = Math.max(endSample, minSamples);

  // Create trimmed buffer
  const trimmed = liveCtx.createBuffer(
    buffer.numberOfChannels, endSample, buffer.sampleRate
  );

  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const src = buffer.getChannelData(ch);
    const dst = trimmed.getChannelData(ch);
    dst.set(src.subarray(0, endSample));

    // Apply fade-out over last fadeSamples
    const fadeStart = endSample - fadeSamples;
    for (let i = fadeStart; i < endSample; i++) {
      dst[i] *= (endSample - i) / fadeSamples;
    }
  }

  return trimmed;
}

export async function resampleChannel(instrumentId) {
  const liveCtx = getAudioContext();
  if (!liveCtx) throw new Error('Audio context not initialized');

  const liveChain = getEffectChain(instrumentId);
  if (liveChain.length === 0) throw new Error('No effects to resample');

  // Snapshot live chain params before any mutation
  const chainSnapshot = liveChain.map(fx => ({
    type: fx.type,
    params: fx.getParams(),
    bypassed: fx.bypassed,
  }));

  const duration = computeRenderDuration(instrumentId, chainSnapshot);
  const sampleRate = liveCtx.sampleRate;
  const { note, chord } = getDefaultNoteAndChord(instrumentId);

  // Create offline context
  const offlineCtx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const offlineGain = offlineCtx.createGain();
  offlineGain.gain.setValueAtTime(1.0, 0);

  // Build offline FX chain
  const offlineModules = buildOfflineFXChain(offlineCtx, offlineGain, chainSnapshot);

  // Wait for debounced operations (e.g. reverb impulse rebuild)
  await new Promise(resolve => setTimeout(resolve, 150));

  // Trigger instrument at time 0, full velocity (2 = hard)
  trigger(instrumentId, offlineCtx, offlineGain, 0, 2, note, chord);

  // Render
  const renderedBuffer = await offlineCtx.startRendering();

  // Trim trailing silence
  const trimmed = trimSilence(liveCtx, renderedBuffer);

  // Load as sample on the channel
  setSample(instrumentId, trimmed);

  // Clear all effects from the live chain
  restoreEffectsFromState(instrumentId, []);

  // Cleanup offline modules
  for (const mod of offlineModules) {
    if (mod.destroy) mod.destroy();
  }
}
