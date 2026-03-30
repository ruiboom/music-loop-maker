// Audio export — offline render chain to WAV or MP3

import { getState, INSTRUMENT_DEFS } from './state.js';
import { trigger } from './instruments.js';
import { getModuleByType } from './effects/fx-registry.js';
import { shouldPlay } from './audio-utils.js';

const SAMPLE_RATE = 44100;
const TAIL_SECONDS = 2; // extra time for reverb/delay tails

// Compute the total duration of one pattern in seconds (swing averages out)
function patternDuration(bpm) {
  const secondsPerStep = (60 / bpm) / 4;
  return secondsPerStep * 16;
}

// Build the list of patterns to render
function getPatternsToRender(state) {
  // Song mode: expand arrangement into flat pattern list (each entry repeated bars times)
  if (state.song && state.song.enabled && state.song.arrangement.length > 0) {
    const list = [];
    for (const entry of state.song.arrangement) {
      const pattern = state.patterns[entry.patternIndex];
      if (pattern) {
        for (let b = 0; b < entry.bars; b++) {
          list.push(pattern);
        }
      }
    }
    return list.length > 0 ? list : [state.patterns[state.currentPatternIndex]];
  }
  if (state.chainEnabled && state.chain.length > 0) {
    return state.chain.map(idx => state.patterns[idx]).filter(Boolean);
  }
  return [state.patterns[state.currentPatternIndex]];
}

// Create effect chain for an instrument in the offline context
function buildEffectChain(offlineCtx, effectsData) {
  const modules = [];
  for (const fxData of effectsData) {
    const reg = getModuleByType(fxData.type);
    if (!reg) continue;
    const fx = reg.factory(offlineCtx);
    if (fxData.params) fx.setParams(fxData.params);
    fx.bypass(!!fxData.bypassed);
    modules.push(fx);
  }
  return modules;
}

// Wire an effect chain between source and destination nodes
function wireChain(sourceNode, chain, destNode) {
  if (chain.length === 0) {
    sourceNode.connect(destNode);
    return;
  }
  sourceNode.connect(chain[0].input);
  for (let i = 0; i < chain.length - 1; i++) {
    chain[i].output.connect(chain[i + 1].input);
  }
  chain[chain.length - 1].output.connect(destNode);
}

// Encode AudioBuffer to WAV Blob
function encodeWav(audioBuffer) {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const bytesPerSample = 2; // 16-bit
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');

  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);           // chunk size
  view.setUint16(20, 1, true);            // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);           // bits per sample

  // data chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Interleave channel data
  const channels = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

// Encode AudioBuffer to MP3 Blob using lamejs
function encodeMp3(audioBuffer) {
  if (typeof lamejs === 'undefined') {
    throw new Error('lamejs not loaded — MP3 export unavailable');
  }

  const sampleRate = audioBuffer.sampleRate;
  const numChannels = Math.min(audioBuffer.numberOfChannels, 2);
  const length = audioBuffer.length;
  const kbps = 192;

  const encoder = new lamejs.Mp3Encoder(numChannels, sampleRate, kbps);
  const mp3Data = [];
  const blockSize = 1152;

  // Convert float32 to int16
  function floatTo16(float32) {
    const int16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return int16;
  }

  const leftF = audioBuffer.getChannelData(0);
  const rightF = numChannels > 1 ? audioBuffer.getChannelData(1) : leftF;

  for (let i = 0; i < length; i += blockSize) {
    const end = Math.min(i + blockSize, length);
    const leftChunk = floatTo16(leftF.subarray(i, end));
    const rightChunk = floatTo16(rightF.subarray(i, end));

    const mp3buf = encoder.encodeBuffer(leftChunk, rightChunk);
    if (mp3buf.length > 0) {
      mp3Data.push(mp3buf);
    }
  }

  const flush = encoder.flush();
  if (flush.length > 0) {
    mp3Data.push(flush);
  }

  return new Blob(mp3Data, { type: 'audio/mpeg' });
}

/**
 * Export the current chain (or single pattern) as WAV or MP3.
 * @param {'wav'|'mp3'} format
 * @param {{ tail?: boolean }} options
 * @returns {Promise<void>}
 */
export async function exportAudio(format = 'wav', { tail = true } = {}) {
  const state = getState();
  const patterns = getPatternsToRender(state);
  const patDuration = patternDuration(state.bpm);
  const totalDuration = patDuration * patterns.length + (tail ? TAIL_SECONDS : 0);
  const totalSamples = Math.ceil(SAMPLE_RATE * totalDuration);

  // Create offline context
  const offlineCtx = new OfflineAudioContext(2, totalSamples, SAMPLE_RATE);

  // Build master bus: masterGain → [master FX] → masterSend → destination
  const masterSend = offlineCtx.createGain();
  masterSend.gain.setValueAtTime(1.0, 0);
  masterSend.connect(offlineCtx.destination);

  const masterGain = offlineCtx.createGain();
  masterGain.gain.setValueAtTime(state.masterVolume, 0);

  // Master effects
  const masterFxChain = buildEffectChain(offlineCtx, state.masterEffects || []);
  wireChain(masterGain, masterFxChain, masterSend);

  // Build per-instrument nodes
  const instrumentGains = {};
  const effectSends = {};
  const instrumentFxChains = {};

  // We need the first pattern's instrument data for volumes/effects
  // But volumes and effects can differ per pattern — use the current pattern's settings
  const refPattern = patterns[0];

  for (const instDef of INSTRUMENT_DEFS) {
    const inst = refPattern.instruments.find(i => i.id === instDef.id);
    const volume = inst ? inst.volume : 0.8;

    const gain = offlineCtx.createGain();
    gain.gain.setValueAtTime(volume, 0);

    const send = offlineCtx.createGain();
    send.gain.setValueAtTime(1.0, 0);

    // Pan node between send and masterGain
    const pan = offlineCtx.createStereoPanner();
    pan.pan.setValueAtTime(inst ? (inst.pan || 0) : 0, 0);
    send.connect(pan);
    pan.connect(masterGain);

    // Build per-channel effects from first pattern
    const effectsData = inst ? (inst.effects || []) : [];
    const fxChain = buildEffectChain(offlineCtx, effectsData);
    wireChain(gain, fxChain, send);

    instrumentGains[instDef.id] = gain;
    effectSends[instDef.id] = send;
    instrumentFxChains[instDef.id] = fxChain;
  }

  // Schedule all events
  let time = 0;
  const secondsPerBeat = 60.0 / state.bpm;
  const secondsPerStep = secondsPerBeat / 4;

  for (const pattern of patterns) {
    for (let step = 0; step < 16; step++) {
      // Calculate step time with swing
      let stepTime;
      if (step === 0) {
        stepTime = time;
      } else {
        // Accumulate from pattern start
        let t = time;
        for (let s = 0; s < step; s++) {
          if (s % 2 === 0) {
            t += secondsPerStep * (1 - state.swing);
          } else {
            t += secondsPerStep * (1 + state.swing);
          }
        }
        stepTime = t;
      }

      // Compute this step's swing-adjusted duration for ratchet subdivision
      const stepDuration = step % 2 === 0
        ? secondsPerStep * (1 - state.swing)
        : secondsPerStep * (1 + state.swing);

      for (const inst of pattern.instruments) {
        const stepData = inst.steps[step];
        if (!stepData.active) continue;
        if (!shouldPlay(inst, pattern.instruments)) continue;

        // Probability gate
        const prob = stepData.probability ?? 1.0;
        if (prob < 1 && Math.random() > prob) continue;

        const destGain = instrumentGains[inst.id];
        if (!destGain) continue;

        // Read tune + decay mod from global state
        const tune = state.tuning[inst.id] || 0;
        const decayMod = state.decayMod[inst.id] || 1.0;

        // Ratchet — subdivide step into multiple triggers
        const ratchetCount = stepData.ratchet || 1;
        if (ratchetCount > 1) {
          const ratchetInterval = stepDuration / ratchetCount;
          for (let r = 0; r < ratchetCount; r++) {
            trigger(inst.id, offlineCtx, destGain, stepTime + r * ratchetInterval, stepData.velocity, stepData.note, stepData.chord, { tune, decayMod });
          }
        } else {
          trigger(inst.id, offlineCtx, destGain, stepTime, stepData.velocity, stepData.note, stepData.chord, { tune, decayMod });
        }
      }
    }

    time += patDuration;
  }

  // Render
  const audioBuffer = await offlineCtx.startRendering();

  // Encode
  let blob;
  let ext;
  if (format === 'mp3') {
    blob = encodeMp3(audioBuffer);
    ext = 'mp3';
  } else {
    blob = encodeWav(audioBuffer);
    ext = 'wav';
  }

  // Download
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drumpattern-${Date.now()}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}
