// Configurable bass synth engine — reads state.synthParams at trigger time

import { getState } from './state.js';
import { VELOCITY_GAIN } from './audio-utils.js';
import { noteToFreq } from './music-utils.js';
import { createVoice } from './synth-voice.js';

let lastNoteFreq = null;

export function resetGlide() {
  lastNoteFreq = null;
}

export function triggerBass(audioCtx, dest, time, velocity, note, tune = 0) {
  const p = getState().synthParams;
  const vel = VELOCITY_GAIN[velocity];
  const baseFreq = noteToFreq(note);
  const freq = tune !== 0 ? baseFreq * Math.pow(2, tune / 12) : baseFreq;
  const bpm = getState().bpm;
  const stepDuration = (60 / bpm) / 4; // one 16th note

  createVoice(audioCtx, dest, time, vel, freq, p, stepDuration, {
    peakGain: 0.8,
    glideFromFreq: p.glideTime > 0 ? lastNoteFreq : undefined,
    glideTime: p.glideTime,
  });

  lastNoteFreq = freq;
}
