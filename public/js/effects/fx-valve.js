// Valve Warmth effect module — tube saturation with even harmonics + cabinet warmth

import { clamp } from './fx-utils.js';

export function createValve(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();

  let _bypassed = false;
  let _warmth = 50;    // 0-100 — saturation amount
  let _body = 2000;    // LP filter for cabinet warmth (200-8000 Hz)
  let _mix = 50;       // 0-100%
  let _curveQueued = false;

  const preGain = audioContext.createGain();
  const shaper = audioContext.createWaveShaper();
  const postGain = audioContext.createGain();

  // Low-shelf boost for bottom-end warmth
  const lowShelf = audioContext.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = 300;
  lowShelf.gain.value = 3;

  // LP filter simulates speaker cabinet roll-off
  const cabinet = audioContext.createBiquadFilter();
  cabinet.type = 'lowpass';
  cabinet.frequency.value = _body;
  cabinet.Q.value = 0.5;

  function buildCurve() {
    // Asymmetric soft-clip curve that adds even harmonics (tube character)
    const samples = 44100;
    const curve = new Float32Array(samples);
    const k = (_warmth / 100) * 6 + 0.5;

    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      // Asymmetric: positive side clips softer than negative (even harmonic bias)
      if (x >= 0) {
        curve[i] = Math.tanh(k * x);
      } else {
        curve[i] = Math.tanh(k * 1.2 * x) / 1.2;
      }
    }
    shaper.curve = curve;
    shaper.oversample = '4x';
  }

  function applyGains() {
    const boost = 1 + (_warmth / 100) * 1.5;
    preGain.gain.setValueAtTime(boost, audioContext.currentTime);
    postGain.gain.setValueAtTime(1 / boost, audioContext.currentTime);
  }

  // Wiring: input → preGain → shaper → lowShelf → cabinet → postGain → wetGain → output
  input.connect(dryGain);
  input.connect(preGain);
  preGain.connect(shaper);
  shaper.connect(lowShelf);
  lowShelf.connect(cabinet);
  cabinet.connect(postGain);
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
    type: 'valve',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { warmth: _warmth, body: _body, mix: _mix };
    },

    setParams(obj) {
      if (obj.warmth !== undefined) {
        _warmth = clamp(obj.warmth, 0, 100);
        scheduleBuildCurve();
        applyGains();
      }
      if (obj.body !== undefined) {
        _body = clamp(obj.body, 200, 8000);
        cabinet.frequency.setValueAtTime(_body, audioContext.currentTime);
      }
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
    },

    paramDefs: [
      { name: 'warmth', label: 'Warmth', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
      { name: 'body', label: 'Body', min: 200, max: 8000, step: 100, defaultValue: 2000, unit: 'Hz' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
    ],

    destroy() {
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      preGain.disconnect();
      shaper.disconnect();
      lowShelf.disconnect();
      cabinet.disconnect();
      postGain.disconnect();
      output.disconnect();
    },
  };
}
