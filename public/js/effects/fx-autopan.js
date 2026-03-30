// AutoPan effect module — LFO-modulated stereo panning

import { clamp, clampInt } from './fx-utils.js';

export function createAutoPan(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();
  const panner = audioContext.createStereoPanner();

  let _bypassed = false;
  let _rate = 2;       // LFO Hz
  let _depth = 80;     // 0-100% of full pan range
  let _waveform = 0;   // 0=sine, 1=triangle, 2=square

  const WAVEFORMS = ['sine', 'triangle', 'square'];

  const lfo = audioContext.createOscillator();
  const lfoGain = audioContext.createGain();

  lfo.type = WAVEFORMS[_waveform];
  lfo.frequency.value = _rate;
  lfoGain.gain.value = _depth / 100;
  lfo.connect(lfoGain);
  lfoGain.connect(panner.pan);
  lfo.start();

  // Wiring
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
    type: 'autopan',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyBypass();
    },

    getParams() {
      return { rate: _rate, depth: _depth, waveform: _waveform };
    },

    setParams(obj) {
      if (obj.rate !== undefined) {
        _rate = clamp(obj.rate, 0.1, 20);
        lfo.frequency.setValueAtTime(_rate, audioContext.currentTime);
      }
      if (obj.depth !== undefined) {
        _depth = clamp(obj.depth, 0, 100);
        lfoGain.gain.setValueAtTime(_depth / 100, audioContext.currentTime);
      }
      if (obj.waveform !== undefined) {
        _waveform = clampInt(obj.waveform, 0, WAVEFORMS.length - 1);
        lfo.type = WAVEFORMS[_waveform];
      }
    },

    paramDefs: [
      { name: 'rate', label: 'Rate', min: 0.1, max: 20, step: 0.1, defaultValue: 2, unit: 'Hz' },
      { name: 'depth', label: 'Depth', min: 0, max: 100, step: 1, defaultValue: 80, unit: '%' },
      {
        name: 'waveform', label: 'Wave', type: 'select',
        options: [
          { value: 0, label: 'Sine' },
          { value: 1, label: 'Tri' },
          { value: 2, label: 'Square' },
        ],
        defaultValue: 0,
      },
    ],

    destroy() {
      lfo.stop();
      lfo.disconnect();
      lfoGain.disconnect();
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      panner.disconnect();
      output.disconnect();
    },
  };
}
