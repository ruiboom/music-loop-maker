// Configurable pad synth engine — reads state.padSynthParams at trigger time
// Supports chords (multiple notes simultaneously) and within-step arpeggiator

import { getState } from './state.js';
import { VELOCITY_GAIN } from './audio-utils.js';
import { noteToMidi, midiToFreq } from './music-utils.js';
import { CHORD_INTERVALS } from './synth-drums.js';
import { createVoice } from './synth-voice.js';

// Arp rate → number of subdivisions per step
const ARP_SUBDIVISIONS = {
  '1/4': 1,
  '1/8': 2,
  '1/16': 4,
  '1/8T': 3,
};

function buildArpNotes(chordMidis, p) {
  // Expand by octaves
  let notes = [...chordMidis];
  for (let oct = 1; oct < p.arpOctaves; oct++) {
    for (const midi of chordMidis) {
      notes.push(midi + oct * 12);
    }
  }

  // Order by pattern
  switch (p.arpPattern) {
    case 'up':
      notes.sort((a, b) => a - b);
      break;
    case 'down':
      notes.sort((a, b) => b - a);
      break;
    case 'updown': {
      notes.sort((a, b) => a - b);
      if (notes.length > 2) {
        const down = notes.slice(1, -1).reverse();
        notes = [...notes, ...down];
      }
      break;
    }
    case 'random':
      for (let i = notes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [notes[i], notes[j]] = [notes[j], notes[i]];
      }
      break;
  }

  return notes;
}

export function triggerPad(audioCtx, dest, time, velocity, note, chord, bpm, tune = 0) {
  const p = getState().padSynthParams;
  const vel = VELOCITY_GAIN[velocity];
  const stepDuration = (60 / bpm) / 4;

  // Resolve chord notes (apply tune offset in semitones)
  const rootMidi = noteToMidi(note) + tune;
  const intervals = CHORD_INTERVALS[chord] || CHORD_INTERVALS.maj;
  const chordMidis = intervals.map(i => rootMidi + i);

  // Chord gain scaling: prevent clipping with multiple notes
  const chordGain = audioCtx.createGain();
  const noteCount = chordMidis.length;
  chordGain.gain.setValueAtTime(1 / Math.sqrt(noteCount), time);
  chordGain.connect(dest);

  const voiceOptions = { peakGain: 0.6 };

  // Calculate total voice duration for chordGain cleanup
  let maxVoiceDuration;

  if (p.arpEnabled && noteCount > 1) {
    // Arpeggiator mode: play notes sequentially within the step
    const arpNotes = buildArpNotes(chordMidis, p);
    const subdivisions = ARP_SUBDIVISIONS[p.arpRate] || 2;
    const arpNoteDuration = stepDuration / subdivisions;

    // Cycle through arp notes for each subdivision
    for (let i = 0; i < subdivisions; i++) {
      const noteIdx = i % arpNotes.length;
      const noteTime = time + i * arpNoteDuration;
      const freq = midiToFreq(arpNotes[noteIdx]);
      createVoice(audioCtx, chordGain, noteTime, vel, freq, p, arpNoteDuration, voiceOptions);
    }
    maxVoiceDuration = stepDuration + Math.max(p.ampRelease, p.filterRelease) + 0.1;
  } else {
    // Chord mode: play all notes simultaneously
    for (const midi of chordMidis) {
      const freq = midiToFreq(midi);
      createVoice(audioCtx, chordGain, time, vel, freq, p, stepDuration, voiceOptions);
    }
    maxVoiceDuration = stepDuration + Math.max(p.ampRelease, p.filterRelease) + 0.1;
  }

  // Schedule chordGain disconnect after all voices finish
  // Use a silent oscillator as a timer to avoid setTimeout drift
  const timer = audioCtx.createOscillator();
  timer.connect(audioCtx.createGain()); // connect to dummy to satisfy API
  timer.start(time);
  timer.stop(time + maxVoiceDuration);
  timer.onended = () => {
    try { chordGain.disconnect(); } catch (_) { /* already disconnected */ }
  };
}
