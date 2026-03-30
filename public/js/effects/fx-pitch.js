// Pitch Shift effect module — semitone-based pitch shifting via playback rate detune
// Uses a delay-based approach with two crossfading grains for smooth shifting

import { clamp } from './fx-utils.js';

export function createPitch(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();

  let _bypassed = false;
  let _semitones = 0;   // -12 to +12
  let _mix = 100;       // 0-100%

  // Use two delay lines that crossfade for glitch-free pitch shifting
  const grainSize = 0.1; // 100ms grain
  const delay1 = audioContext.createDelay(1.0);
  const delay2 = audioContext.createDelay(1.0);
  const gain1 = audioContext.createGain();
  const gain2 = audioContext.createGain();

  // Sawtooth LFO drives the delay time ramp
  const lfo1 = audioContext.createOscillator();
  const lfo2 = audioContext.createOscillator();
  const lfoGain1 = audioContext.createGain();
  const lfoGain2 = audioContext.createGain();
  const lfoOffset1 = audioContext.createConstantSource();
  const lfoOffset2 = audioContext.createConstantSource();

  // Crossfade LFOs (triangular envelope for each grain)
  const fadeLfo1 = audioContext.createOscillator();
  const fadeLfo2 = audioContext.createOscillator();

  function computeRate() {
    // pitch ratio: 2^(semitones/12)
    // delay ramp rate = 1 - ratio, so shifting up = negative delay change
    return 1 - Math.pow(2, _semitones / 12);
  }

  function applyPitch() {
    const rate = computeRate();
    const grainRate = 1 / grainSize;

    // Sawtooth ramps the delay time
    lfo1.frequency.setValueAtTime(grainRate, audioContext.currentTime);
    lfo2.frequency.setValueAtTime(grainRate, audioContext.currentTime);

    // Scale controls how much the delay sweeps per grain
    const sweep = Math.abs(rate) * grainSize;
    lfoGain1.gain.setValueAtTime(sweep / 2, audioContext.currentTime);
    lfoGain2.gain.setValueAtTime(sweep / 2, audioContext.currentTime);

    // Offset centers the delay
    lfoOffset1.offset.setValueAtTime(grainSize / 2, audioContext.currentTime);
    lfoOffset2.offset.setValueAtTime(grainSize / 2, audioContext.currentTime);

    // Crossfade envelopes
    fadeLfo1.frequency.setValueAtTime(grainRate, audioContext.currentTime);
    fadeLfo2.frequency.setValueAtTime(grainRate, audioContext.currentTime);
  }

  // Setup LFOs — sawtooth for delay time ramp
  lfo1.type = 'sawtooth';
  lfo2.type = 'sawtooth';
  lfo1.connect(lfoGain1);
  lfo2.connect(lfoGain2);
  lfoGain1.connect(delay1.delayTime);
  lfoGain2.connect(delay2.delayTime);
  lfoOffset1.connect(delay1.delayTime);
  lfoOffset2.connect(delay2.delayTime);

  // Triangular crossfade envelopes
  fadeLfo1.type = 'triangle';
  fadeLfo2.type = 'triangle';
  fadeLfo1.connect(gain1.gain);
  fadeLfo2.connect(gain2.gain);

  // Start all oscillators
  const now = audioContext.currentTime;
  lfo1.start(now);
  lfo2.start(now + grainSize / 2); // phase offset by half grain
  lfoOffset1.start(now);
  lfoOffset2.start(now + grainSize / 2);
  fadeLfo1.start(now);
  fadeLfo2.start(now + grainSize / 2);

  // Signal routing
  input.connect(dryGain);
  input.connect(delay1);
  input.connect(delay2);
  delay1.connect(gain1);
  delay2.connect(gain2);
  gain1.connect(wetGain);
  gain2.connect(wetGain);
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

  applyPitch();
  applyMix();

  return {
    type: 'pitch',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { semitones: _semitones, mix: _mix };
    },

    setParams(obj) {
      if (obj.semitones !== undefined) {
        _semitones = clamp(obj.semitones, -12, 12);
        applyPitch();
      }
      if (obj.mix !== undefined) {
        _mix = clamp(obj.mix, 0, 100);
        applyMix();
      }
    },

    paramDefs: [
      { name: 'semitones', label: 'Pitch', min: -12, max: 12, step: 1, defaultValue: 0, unit: 'st' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 100, unit: '%' },
    ],

    destroy() {
      lfo1.stop();
      lfo2.stop();
      lfoOffset1.stop();
      lfoOffset2.stop();
      fadeLfo1.stop();
      fadeLfo2.stop();
      lfo1.disconnect();
      lfo2.disconnect();
      lfoGain1.disconnect();
      lfoGain2.disconnect();
      lfoOffset1.disconnect();
      lfoOffset2.disconnect();
      fadeLfo1.disconnect();
      fadeLfo2.disconnect();
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      delay1.disconnect();
      delay2.disconnect();
      gain1.disconnect();
      gain2.disconnect();
      output.disconnect();
    },
  };
}
