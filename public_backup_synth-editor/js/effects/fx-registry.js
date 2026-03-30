// Effect module registry — maps type strings to factory functions

import { createReverb } from './fx-reverb.js';
import { createDelay } from './fx-delay.js';
import { createCompressor } from './fx-compressor.js';

export const FX_MODULES = [
  { type: 'reverb',     label: 'Reverb',     factory: createReverb },
  { type: 'delay',      label: 'Delay',      factory: createDelay },
  { type: 'compressor', label: 'Compressor', factory: createCompressor },
];

export function getModuleByType(type) {
  return FX_MODULES.find(m => m.type === type);
}
