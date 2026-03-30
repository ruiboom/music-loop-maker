// Pan effect module — static stereo panning using StereoPannerNode

import { clamp } from './fx-utils.js';

export function createPan(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();
  const panner = audioContext.createStereoPanner();

  let _bypassed = false;
  let _pan = 0; // -100 (full left) to +100 (full right)

  panner.pan.value = _pan / 100;

  // Wiring: input → dryGain → output (bypass path)
  //         input → panner → wetGain → output (wet path)
  input.connect(dryGain);
  input.connect(panner);
  panner.connect(wetGain);
  dryGain.connect(output);
  wetGain.connect(output);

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
    type: 'pan',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyBypass();
    },

    getParams() {
      return { pan: _pan };
    },

    setParams(obj) {
      if (obj.pan !== undefined) {
        _pan = clamp(obj.pan, -100, 100);
        panner.pan.setValueAtTime(_pan / 100, audioContext.currentTime);
      }
    },

    paramDefs: [
      { name: 'pan', label: 'Pan', min: -100, max: 100, step: 1, defaultValue: 0, unit: 'L/R' },
    ],

    destroy() {
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      panner.disconnect();
      output.disconnect();
    },
  };
}
