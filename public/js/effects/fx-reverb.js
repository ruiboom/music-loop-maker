// Reverb effect module — ConvolverNode with synthesized impulse response

import { clamp } from './fx-utils.js';

export function createReverb(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();
  const convolver = audioContext.createConvolver();

  let _bypassed = false;
  let _mix = 30;
  let _decay = 1.5;
  let _regenTimeout = null;

  // Build impulse response buffer
  function buildImpulse() {
    const rate = audioContext.sampleRate;
    const length = Math.floor(rate * _decay);
    const buffer = audioContext.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-3 * i / length);
      }
    }
    convolver.buffer = buffer;
  }

  // Initial wiring
  input.connect(dryGain);
  input.connect(convolver);
  convolver.connect(wetGain);
  dryGain.connect(output);
  wetGain.connect(output);

  // Set initial mix
  function applyMix() {
    if (_bypassed) {
      dryGain.gain.setValueAtTime(1, audioContext.currentTime);
      wetGain.gain.setValueAtTime(0, audioContext.currentTime);
    } else {
      const wet = _mix / 100;
      dryGain.gain.setValueAtTime(1 - wet, audioContext.currentTime);
      wetGain.gain.setValueAtTime(wet, audioContext.currentTime);
    }
  }

  buildImpulse();
  applyMix();

  return {
    type: 'reverb',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { mix: _mix, decay: _decay };
    },

    setParams(obj) {
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
      if (obj.decay !== undefined) {
        _decay = clamp(obj.decay, 0.1, 5.0);
        // Debounce impulse regeneration
        clearTimeout(_regenTimeout);
        _regenTimeout = setTimeout(buildImpulse, 100);
      }
    },

    paramDefs: [
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 30, unit: '%' },
      { name: 'decay', label: 'Decay', min: 0.1, max: 5.0, step: 0.1, defaultValue: 1.5, unit: 's' },
    ],

    destroy() {
      clearTimeout(_regenTimeout);
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      convolver.disconnect();
      output.disconnect();
    },
  };
}
