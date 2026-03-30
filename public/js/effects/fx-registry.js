// Effect module registry — maps type strings to factory functions

import { createReverb } from './fx-reverb.js';
import { createDelay } from './fx-delay.js';
import { createCompressor } from './fx-compressor.js';
import { createPhaser } from './fx-phaser.js';
import { createChorus } from './fx-chorus.js';
import { createFlanger } from './fx-flanger.js';
import { createPan } from './fx-pan.js';
import { createAutoPan } from './fx-autopan.js';
import { createPitch } from './fx-pitch.js';
import { createDistortion } from './fx-distortion.js';
import { createBitcrusher } from './fx-bitcrusher.js';
import { createValve } from './fx-valve.js';

export const FX_MODULES = [
  { type: 'reverb',     label: 'Reverb',     factory: createReverb },
  { type: 'delay',      label: 'Delay',      factory: createDelay },
  { type: 'compressor', label: 'Compressor', factory: createCompressor },
  { type: 'phaser',     label: 'Phaser',     factory: createPhaser },
  { type: 'chorus',     label: 'Chorus',     factory: createChorus },
  { type: 'flanger',    label: 'Flanger',    factory: createFlanger },
  { type: 'pan',        label: 'Pan',        factory: createPan },
  { type: 'autopan',    label: 'AutoPan',    factory: createAutoPan },
  { type: 'pitch',      label: 'Pitch',      factory: createPitch },
  { type: 'distortion', label: 'Distortion', factory: createDistortion },
  { type: 'bitcrusher', label: 'Bitcrusher', factory: createBitcrusher },
  { type: 'valve',      label: 'Valve',      factory: createValve },
];

export function getModuleByType(type) {
  return FX_MODULES.find(m => m.type === type);
}
