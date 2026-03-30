// Chorus effect module — modulated delay line for thickening

import { clamp } from './fx-utils.js';

export function createChorus(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();

  let _bypassed = false;
  let _rate = 1.0;    // LFO Hz
  let _depth = 5;     // delay modulation depth in ms
  let _mix = 50;      // 0-100%

  // Two modulated delay lines for stereo-like thickening
  const delay1 = audioContext.createDelay(0.05);
  const delay2 = audioContext.createDelay(0.05);
  const lfo1 = audioContext.createOscillator();
  const lfo2 = audioContext.createOscillator();
  const lfoGain1 = audioContext.createGain();
  const lfoGain2 = audioContext.createGain();
  const merge = audioContext.createGain();

  // Base delay offset (center of modulation)
  const baseDelay = 0.01; // 10ms
  delay1.delayTime.value = baseDelay;
  delay2.delayTime.value = baseDelay;

  // LFO1
  lfo1.type = 'sine';
  lfo1.frequency.value = _rate;
  lfoGain1.gain.value = _depth / 1000;
  lfo1.connect(lfoGain1);
  lfoGain1.connect(delay1.delayTime);
  lfo1.start();

  // LFO2 — slightly detuned and phase-offset for width
  lfo2.type = 'sine';
  lfo2.frequency.value = _rate * 1.1;
  lfoGain2.gain.value = _depth / 1000;
  lfo2.connect(lfoGain2);
  lfoGain2.connect(delay2.delayTime);
  lfo2.start();

  // Signal routing
  input.connect(dryGain);
  input.connect(delay1);
  input.connect(delay2);
  delay1.connect(merge);
  delay2.connect(merge);
  merge.gain.value = 0.5; // average the two voices
  merge.connect(wetGain);
  dryGain.connect(output);
  wetGain.connect(output);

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

  applyMix();

  return {
    type: 'chorus',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { rate: _rate, depth: _depth, mix: _mix };
    },

    setParams(obj) {
      if (obj.rate !== undefined) {
        _rate = clamp(obj.rate, 0.1, 5);
        lfo1.frequency.setValueAtTime(_rate, audioContext.currentTime);
        lfo2.frequency.setValueAtTime(_rate * 1.1, audioContext.currentTime);
      }
      if (obj.depth !== undefined) {
        _depth = clamp(obj.depth, 0.5, 15);
        lfoGain1.gain.setValueAtTime(_depth / 1000, audioContext.currentTime);
        lfoGain2.gain.setValueAtTime(_depth / 1000, audioContext.currentTime);
      }
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
    },

    paramDefs: [
      { name: 'rate', label: 'Rate', min: 0.1, max: 5, step: 0.1, defaultValue: 1.0, unit: 'Hz' },
      { name: 'depth', label: 'Depth', min: 0.5, max: 15, step: 0.5, defaultValue: 5, unit: 'ms' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
    ],

    destroy() {
      lfo1.stop();
      lfo2.stop();
      lfo1.disconnect();
      lfo2.disconnect();
      lfoGain1.disconnect();
      lfoGain2.disconnect();
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      delay1.disconnect();
      delay2.disconnect();
      merge.disconnect();
      output.disconnect();
    },
  };
}
