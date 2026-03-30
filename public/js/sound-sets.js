// Sound Set Registry — maps set IDs to per-instrument synth functions

import {
  synthKick, synthSnare, synthHiHatClosed, synthHiHatOpen,
  synthClap, synthTomLow, synthTomHigh, synthRide,
} from './synth-drums.js';

// Re-export choke helpers so synth variant files can import from here
export { registerOpenHiHat, chokeOpenHiHat } from './hihat-choke.js';

// Re-export noise buffer for synth variant files
export { getNoiseBuffer as getSharedNoiseBuffer } from './audio-utils.js';

// ── Sound Set Registry ───────────────────────────────

const SOUND_SETS = [
  {
    id: 'default',
    label: 'Default',
    instruments: {
      'kick': synthKick,
      'snare': synthSnare,
      'hihat-c': synthHiHatClosed,
      'hihat-o': synthHiHatOpen,
      'clap': synthClap,
      'tom-low': synthTomLow,
      'tom-high': synthTomHigh,
      'ride': synthRide,
    },
  },
];

export function registerSoundSet(set) {
  const existing = SOUND_SETS.findIndex(s => s.id === set.id);
  if (existing >= 0) SOUND_SETS[existing] = set;
  else SOUND_SETS.push(set);
}

export function getSynthFnForInstrument(instrumentId, setId) {
  const set = SOUND_SETS.find(s => s.id === setId);
  const fn = set?.instruments[instrumentId];
  if (fn) return fn;
  return SOUND_SETS[0].instruments[instrumentId];
}

export function getAvailableSets() {
  return SOUND_SETS.map(s => ({ id: s.id, label: s.label }));
}
