// Distortion effect module — WaveShaperNode with selectable curve types

import { clamp, clampInt } from './fx-utils.js';

export function createDistortion(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();
  const shaper = audioContext.createWaveShaper();
  const preGain = audioContext.createGain();
  const postGain = audioContext.createGain();

  let _bypassed = false;
  let _drive = 50;     // 0-100
  let _tone = 4000;    // post-distortion LP filter cutoff
  let _mix = 50;       // 0-100%
  let _mode = 0;       // 0=soft, 1=hard, 2=fuzz
  let _curveQueued = false;

  const toneFilter = audioContext.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.frequency.value = _tone;
  toneFilter.Q.value = 0.7;

  function buildCurve() {
    const samples = 44100;
    const curve = new Float32Array(samples);
    const amount = _drive / 100;

    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      if (_mode === 0) {
        // Soft clip — tanh
        const k = amount * 10 + 1;
        curve[i] = Math.tanh(k * x);
      } else if (_mode === 1) {
        // Hard clip
        const threshold = 1 - amount * 0.9;
        curve[i] = Math.max(-threshold, Math.min(threshold, x)) / threshold;
      } else {
        // Fuzz — asymmetric polynomial
        const k = amount * 50 + 1;
        if (x >= 0) {
          curve[i] = 1 - Math.exp(-k * x);
        } else {
          curve[i] = -(1 - Math.exp(k * x));
        }
      }
    }
    shaper.curve = curve;
    shaper.oversample = amount > 0.5 ? '4x' : '2x';
  }

  // Compensate volume boost from distortion
  function applyGains() {
    const boost = 1 + (_drive / 100) * 2;
    preGain.gain.setValueAtTime(boost, audioContext.currentTime);
    postGain.gain.setValueAtTime(1 / boost, audioContext.currentTime);
  }

  // Wiring: input → dryGain → output
  //         input → preGain → shaper → toneFilter → postGain → wetGain → output
  input.connect(dryGain);
  input.connect(preGain);
  preGain.connect(shaper);
  shaper.connect(toneFilter);
  toneFilter.connect(postGain);
  postGain.connect(wetGain);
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

  function scheduleBuildCurve() {
    if (_curveQueued) return;
    _curveQueued = true;
    queueMicrotask(() => {
      _curveQueued = false;
      buildCurve();
    });
  }

  buildCurve();
  applyGains();
  applyMix();

  return {
    type: 'distortion',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { drive: _drive, tone: _tone, mix: _mix, mode: _mode };
    },

    setParams(obj) {
      let rebuildNeeded = false;
      if (obj.drive !== undefined) {
        _drive = clamp(obj.drive, 0, 100);
        rebuildNeeded = true;
        applyGains();
      }
      if (obj.mode !== undefined) {
        _mode = clampInt(obj.mode, 0, 2);
        rebuildNeeded = true;
      }
      if (rebuildNeeded) scheduleBuildCurve();
      if (obj.tone !== undefined) {
        _tone = clamp(obj.tone, 200, 12000);
        toneFilter.frequency.setValueAtTime(_tone, audioContext.currentTime);
      }
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
    },

    paramDefs: [
      { name: 'drive', label: 'Drive', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
      { name: 'tone', label: 'Tone', min: 200, max: 12000, step: 100, defaultValue: 4000, unit: 'Hz' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
      {
        name: 'mode', label: 'Mode', type: 'select',
        options: [
          { value: 0, label: 'Soft' },
          { value: 1, label: 'Hard' },
          { value: 2, label: 'Fuzz' },
        ],
        defaultValue: 0,
      },
    ],

    destroy() {
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      preGain.disconnect();
      shaper.disconnect();
      toneFilter.disconnect();
      postGain.disconnect();
      output.disconnect();
    },
  };
}
