// Bitcrusher effect module — sample rate reduction + bit depth reduction
// Uses ScriptProcessorNode (AudioWorklet would be ideal but this avoids build tooling)

import { clamp, clampInt } from './fx-utils.js';

export function createBitcrusher(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();

  let _bypassed = false;
  let _bits = 8;         // 1-16 bit depth
  let _downsample = 4;   // sample rate divisor (1 = no reduction, 32 = heavy)
  let _mix = 50;         // 0-100%

  // Use AudioWorkletNode if available, otherwise ScriptProcessor
  const bufferSize = 4096;
  const processor = audioContext.createScriptProcessor(bufferSize, 1, 1);

  let _held = 0;
  let _counter = 0;

  processor.onaudioprocess = function(e) {
    const inputData = e.inputBuffer.getChannelData(0);
    const outputData = e.outputBuffer.getChannelData(0);
    const step = Math.pow(0.5, _bits);

    for (let i = 0; i < inputData.length; i++) {
      _counter++;
      if (_counter >= _downsample) {
        _counter = 0;
        // Quantize to bit depth
        _held = step * Math.floor(inputData[i] / step + 0.5);
      }
      outputData[i] = _held;
    }
  };

  // Wiring
  input.connect(dryGain);
  input.connect(processor);
  processor.connect(wetGain);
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
    type: 'bitcrusher',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { bits: _bits, downsample: _downsample, mix: _mix };
    },

    setParams(obj) {
      if (obj.bits !== undefined) _bits = clampInt(obj.bits, 1, 16);
      if (obj.downsample !== undefined) _downsample = clampInt(obj.downsample, 1, 32);
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
    },

    paramDefs: [
      { name: 'bits', label: 'Bits', min: 1, max: 16, step: 1, defaultValue: 8, unit: 'bit' },
      { name: 'downsample', label: 'Crush', min: 1, max: 32, step: 1, defaultValue: 4, unit: 'x' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 50, unit: '%' },
    ],

    destroy() {
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      processor.disconnect();
      processor.onaudioprocess = null;
      output.disconnect();
    },
  };
}
