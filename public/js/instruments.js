// Instrument registry — unified trigger interface for synth and sample playback

import { playSample } from './sample-loader.js';
import { triggerBass } from './synth-bass-engine.js';
import { triggerPad } from './synth-pad-engine.js';
import { getState } from './state.js';
import { getSynthFnForInstrument } from './sound-sets.js';

const instruments = {
  'kick':       { name: 'Kick',      buffer: null },
  'snare':      { name: 'Snare',     buffer: null },
  'hihat-c':    { name: 'Closed HH', buffer: null },
  'hihat-o':    { name: 'Open HH',   buffer: null },
  'clap':       { name: 'Clap',      buffer: null },
  'tom-low':    { name: 'Tom Low',   buffer: null },
  'tom-high':   { name: 'Tom High',  buffer: null },
  'ride':       { name: 'Ride',      buffer: null },
  'bass-synth': { name: 'Bass',      buffer: null },
  'pad-synth':  { name: 'Pad',       buffer: null },
};

export function trigger(instrumentId, audioCtx, destNode, time, velocity, note, chord, { tune = 0, decayMod = 1.0 } = {}) {
  const inst = instruments[instrumentId];
  if (!inst) return;

  if (inst.buffer) {
    playSample(audioCtx, inst.buffer, destNode, time, velocity, tune);
  } else if (instrumentId === 'bass-synth') {
    triggerBass(audioCtx, destNode, time, velocity, note, tune);
  } else if (instrumentId === 'pad-synth') {
    triggerPad(audioCtx, destNode, time, velocity, note, chord, getState().bpm, tune);
  } else {
    const setId = getState().soundSets?.[instrumentId] || 'default';
    const synthFn = getSynthFnForInstrument(instrumentId, setId);
    if (synthFn) synthFn(audioCtx, destNode, time, velocity, note, { tune, decayMod });
  }
}

export function setSample(instrumentId, audioBuffer) {
  if (instruments[instrumentId]) {
    instruments[instrumentId].buffer = audioBuffer;
  }
}

export function clearSample(instrumentId) {
  if (instruments[instrumentId]) {
    instruments[instrumentId].buffer = null;
  }
}

export function hasSample(instrumentId) {
  return instruments[instrumentId]?.buffer !== null;
}
