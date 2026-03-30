// Instrument registry — unified trigger interface for synth and sample playback

import {
  synthKick, synthSnare, synthHiHatClosed, synthHiHatOpen,
  synthClap, synthTomLow, synthTomHigh, synthRide,
} from './synth-drums.js';
import { playSample } from './sample-loader.js';
import { triggerBass } from './synth-bass-engine.js';

const instruments = {
  'kick':       { name: 'Kick',      synthFn: synthKick,        buffer: null },
  'snare':      { name: 'Snare',     synthFn: synthSnare,       buffer: null },
  'hihat-c':    { name: 'Closed HH', synthFn: synthHiHatClosed, buffer: null },
  'hihat-o':    { name: 'Open HH',   synthFn: synthHiHatOpen,   buffer: null },
  'clap':       { name: 'Clap',      synthFn: synthClap,        buffer: null },
  'tom-low':    { name: 'Tom Low',   synthFn: synthTomLow,      buffer: null },
  'tom-high':   { name: 'Tom High',  synthFn: synthTomHigh,     buffer: null },
  'ride':       { name: 'Ride',      synthFn: synthRide,        buffer: null },
  'bass-synth': { name: 'Bass',      buffer: null },
};

export function trigger(instrumentId, audioCtx, destNode, time, velocity, note) {
  const inst = instruments[instrumentId];
  if (!inst) return;

  if (inst.buffer) {
    playSample(audioCtx, inst.buffer, destNode, time, velocity);
  } else if (instrumentId === 'bass-synth') {
    triggerBass(audioCtx, destNode, time, velocity, note);
  } else {
    inst.synthFn(audioCtx, destNode, time, velocity, note);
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
