// Digital delay effect module — beat-synced feedback delay line

import { getState, subscribe } from '../state.js';
import { clampInt, clamp } from './fx-utils.js';

// Beat division table: fraction of one beat (quarter note)
const DIVISIONS = [
  { value: 0, label: '1/32', fraction: 1/8 },
  { value: 1, label: '1/16', fraction: 1/4 },
  { value: 2, label: '1/8',  fraction: 1/2 },
  { value: 3, label: '3/16', fraction: 3/4 },
  { value: 4, label: '1/4',  fraction: 1 },
  { value: 5, label: '3/8',  fraction: 3/2 },
  { value: 6, label: '1/2',  fraction: 2 },
  { value: 7, label: '3/4',  fraction: 3 },
  { value: 8, label: '1',    fraction: 4 },
  { value: 9, label: '2',    fraction: 8 },
];

function divisionToMs(divIndex, bpm) {
  const beatMs = 60000 / bpm;
  return beatMs * DIVISIONS[divIndex].fraction;
}

export function createDelay(audioContext) {
  const input = audioContext.createGain();
  const output = audioContext.createGain();
  const dryGain = audioContext.createGain();
  const wetGain = audioContext.createGain();
  const delay = audioContext.createDelay(5.0); // up to 5s for slow BPM + 2 beats
  const feedbackGain = audioContext.createGain();

  // Subtle highpass in feedback loop prevents DC offset and sub-bass accumulation
  const feedbackHP = audioContext.createBiquadFilter();
  feedbackHP.type = 'highpass';
  feedbackHP.frequency.value = 80;
  feedbackHP.Q.value = 0.7;

  let _bypassed = false;
  let _division = 4; // 1/4 note (one beat)
  let _feedback = 40;
  let _mix = 30;

  // Wiring:
  // input → dryGain → output
  // input → delay → wetGain → output
  //            ↑        ↓
  //            └── feedbackHP ← feedbackGain ←┘
  input.connect(dryGain);
  input.connect(delay);
  delay.connect(wetGain);
  delay.connect(feedbackGain);
  feedbackGain.connect(feedbackHP);
  feedbackHP.connect(delay);
  dryGain.connect(output);
  wetGain.connect(output);

  function applyDelayTime() {
    const bpm = getState().bpm;
    const ms = divisionToMs(_division, bpm);
    delay.delayTime.setValueAtTime(ms / 1000, audioContext.currentTime);
  }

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

  // Set initial values
  applyDelayTime();
  feedbackGain.gain.setValueAtTime(_feedback / 100, audioContext.currentTime);
  applyMix();

  // Subscribe to BPM changes
  let _prevBpm = getState().bpm;
  const unsubscribe = subscribe((state) => {
    if (state.bpm !== _prevBpm) {
      _prevBpm = state.bpm;
      applyDelayTime();
    }
  });

  return {
    type: 'delay',
    input,
    output,
    bypassed: _bypassed,

    bypass(enabled) {
      _bypassed = enabled;
      this.bypassed = enabled;
      applyMix();
    },

    getParams() {
      return { division: _division, feedback: _feedback, mix: _mix };
    },

    setParams(obj) {
      if (obj.division !== undefined) {
        _division = clampInt(obj.division, 0, DIVISIONS.length - 1);
        applyDelayTime();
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
      {
        name: 'division', label: 'Time', type: 'select',
        options: DIVISIONS.map(d => ({ value: d.value, label: d.label })),
        defaultValue: 4,
      },
      { name: 'feedback', label: 'Fdbk', min: 0, max: 95, step: 1, defaultValue: 40, unit: '%' },
      { name: 'mix', label: 'Mix', min: 0, max: 100, step: 1, defaultValue: 30, unit: '%' },
    ],

    destroy() {
      unsubscribe();
      input.disconnect();
      dryGain.disconnect();
      wetGain.disconnect();
      delay.disconnect();
      feedbackGain.disconnect();
      feedbackHP.disconnect();
      output.disconnect();
    },
  };
}
