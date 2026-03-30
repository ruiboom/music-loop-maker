// Compressor effect module — native DynamicsCompressorNode wrapper

import { clamp } from './fx-utils.js';

export function createCompressor(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();
  const compressor = audioContext.createDynamicsCompressor();

  let _bypassed = false;
  let _threshold = -24;
  let _ratio = 4;

  // Wiring: input → dryGain → output
  //         input → compressor → wetGain → output
  input.connect(dryGain);
  input.connect(compressor);
  compressor.connect(wetGain);
  dryGain.connect(output);
  wetGain.connect(output);

  // Set initial values
  compressor.threshold.setValueAtTime(_threshold, audioContext.currentTime);
  compressor.ratio.setValueAtTime(_ratio, audioContext.currentTime);

  function applyBypass() {
    if (_bypassed) {
      dryGain.gain.setValueAtTime(1, audioContext.currentTime);
      wetGain.gain.setValueAtTime(0, audioContext.currentTime);
    } else {
      dryGain.gain.setValueAtTime(0, audioContext.currentTime);
      wetGain.gain.setValueAtTime(1, audioContext.currentTime);
    }
  }

  applyBypass();

  return {
    type: 'compressor',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyBypass();
    },

    getParams() {
      return { threshold: _threshold, ratio: _ratio };
    },

    setParams(obj) {
      if (obj.threshold !== undefined) {
        _threshold = clamp(obj.threshold, -60, 0);
        compressor.threshold.setValueAtTime(_threshold, audioContext.currentTime);
      }
      if (obj.ratio !== undefined) {
        _ratio = clamp(obj.ratio, 1, 20);
        compressor.ratio.setValueAtTime(_ratio, audioContext.currentTime);
      }
    },

    paramDefs: [
      { name: 'threshold', label: 'Thresh', min: -60, max: 0, step: 1, defaultValue: -24, unit: 'dB' },
      { name: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, defaultValue: 4, unit: ':1' },
    ],

    destroy() {
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      compressor.disconnect();
      output.disconnect();
    },
  };
}
