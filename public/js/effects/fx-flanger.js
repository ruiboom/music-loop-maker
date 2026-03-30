// Flanger effect module — short modulated delay with feedback for jet/sweep sounds

import { clamp } from './fx-utils.js';

export function createFlanger(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();

  let _bypassed = false;
  let _rate = 0.3;      // LFO Hz
  let _depth = 2;       // modulation depth in ms
  let _feedback = 50;   // 0-95%
  let _mix = 50;        // 0-100%

  const delay = audioContext.createDelay(0.02); // max 20ms
  const feedbackGain = audioContext.createGain();
  const lfo = audioContext.createOscillator();
  const lfoGain = audioContext.createGain();

  // Base delay — very short for flanging (2ms center)
  delay.delayTime.value = 0.002;

  // LFO modulates delay time
  lfo.type = 'sine';
  lfo.frequency.value = _rate;
  lfoGain.gain.value = _depth / 1000;
  lfo.connect(lfoGain);
  lfoGain.connect(delay.delayTime);
  lfo.start();

  // Feedback
  feedbackGain.gain.value = _feedback / 100;

  // Signal routing
  // input → dryGain → output
  // input → delay → wetGain → output
  //           ↑        ↓
  //           └── feedbackGain ←┘
  input.connect(dryGain);
  input.connect(delay);
  delay.connect(wetGain);
  delay.connect(feedbackGain);
  feedbackGain.connect(delay);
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
    type: 'flanger',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { rate: _rate, depth: _depth, feedback: _feedback, mix: _mix };
    },

    setParams(obj) {
      if (obj.rate !== undefined) {
        _rate = clamp(obj.rate, 0.05, 5);
        lfo.frequency.setValueAtTime(_rate, audioContext.currentTime);
      }
      if (obj.depth !== undefined) {
        _depth = clamp(obj.depth, 0.1, 10);
        lfoGain.gain.setValueAtTime(_depth / 1000, audioContext.currentTime);
      }
      if (obj.feedback !== undefined) {
        _feedback = clamp(obj.feedback, 0, 95);
        feedbackGain.gain.setValueAtTime(_feedback / 100, audioContext.currentTime);
      }
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
    },

    paramDefs: [
      { name: 'rate', label: 'Rate', min: 0.05, max: 5, step: 0.05, defaultValue: 0.3, unit: 'Hz' },
      { name: 'depth', label: 'Depth', min: 0.1, max: 10, step: 0.1, defaultValue: 2, unit: 'ms' },
      { name: 'feedback', label: 'Fdbk', min: 0, max: 95, step: 1, defaultValue: 50, unit: '%' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
    ],

    destroy() {
      lfo.stop();
      lfo.disconnect();
      lfoGain.disconnect();
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      delay.disconnect();
      feedbackGain.disconnect();
      output.disconnect();
    },
  };
}
