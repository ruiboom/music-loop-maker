// Phaser effect module — multi-stage allpass filter with LFO modulation

import { clamp, clampInt } from './fx-utils.js';

export function createPhaser(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();

  let _bypassed = false;
  let _rate = 0.5;    // LFO Hz
  let _depth = 60;    // 0-100%
  let _mix = 50;      // 0-100%
  let _stages = 4;    // 2,4,6,8

  // Create allpass filter stages
  const allpasses = [];
  for (let i = 0; i < 8; i++) {
    const ap = audioContext.createBiquadFilter();
    ap.type = 'allpass';
    ap.frequency.value = 1000;
    ap.Q.value = 0.5;
    allpasses.push(ap);
  }

  // LFO modulates allpass frequencies
  const lfo = audioContext.createOscillator();
  const lfoGain = audioContext.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = _rate;
  lfoGain.gain.value = _depth / 100 * 3000;
  lfo.connect(lfoGain);
  lfo.start();

  function wireStages() {
    // Disconnect all allpasses
    for (const ap of allpasses) {
      ap.disconnect();
      try { lfoGain.disconnect(ap.frequency); } catch (_) { /* already disconnected */ }
    }

    // Chain only the active stages
    let prev = input;
    for (let i = 0; i < _stages; i++) {
      prev.connect(allpasses[i]);
      lfoGain.connect(allpasses[i].frequency);
      prev = allpasses[i];
    }
    prev.connect(wetGain);
  }

  // Dry path
  input.connect(dryGain);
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

  wireStages();
  applyMix();

  return {
    type: 'phaser',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { rate: _rate, depth: _depth, mix: _mix, stages: _stages };
    },

    setParams(obj) {
      if (obj.rate !== undefined) {
        _rate = clamp(obj.rate, 0.05, 8);
        lfo.frequency.setValueAtTime(_rate, audioContext.currentTime);
      }
      if (obj.depth !== undefined) {
        _depth = clamp(obj.depth, 0, 100);
        lfoGain.gain.setValueAtTime(_depth / 100 * 3000, audioContext.currentTime);
      }
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
      if (obj.stages !== undefined) {
        const stageVal = clampInt(obj.stages, 2, 8);
        _stages = stageVal % 2 === 0 ? stageVal : stageVal + 1;
        wireStages();
      }
    },

    paramDefs: [
      { name: 'rate', label: 'Rate', min: 0.05, max: 8, step: 0.05, defaultValue: 0.5, unit: 'Hz' },
      { name: 'depth', label: 'Depth', min: 0, max: 100, step: 1, defaultValue: 60, unit: '%' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
      {
        name: 'stages', label: 'Stages', type: 'select',
        options: [
          { value: 2, label: '2' },
          { value: 4, label: '4' },
          { value: 6, label: '6' },
          { value: 8, label: '8' },
        ],
        defaultValue: 4,
      },
    ],

    destroy() {
      lfo.stop();
      lfo.disconnect();
      lfoGain.disconnect();
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      for (const ap of allpasses) ap.disconnect();
      output.disconnect();
    },
  };
}
