// Configurable bass synth engine — reads state.synthParams at trigger time

import { getState } from './state.js';
import { noteToFreq, VELOCITY_GAIN } from './synth-drums.js';

let lastNoteFreq = null;

export function resetGlide() {
  lastNoteFreq = null;
}

export function triggerBass(audioCtx, dest, time, velocity, note) {
  const p = getState().synthParams;
  const vel = VELOCITY_GAIN[velocity];
  const freq = noteToFreq(note);
  const bpm = getState().bpm;
  const stepDuration = (60 / bpm) / 4; // one 16th note

  // ── Oscillators (unison) ──
  const voiceCount = Math.max(1, Math.min(5, p.unisonVoices));
  const voiceScale = 1 / Math.sqrt(voiceCount);

  const mixGain = audioCtx.createGain();
  mixGain.gain.setValueAtTime(voiceScale, time);

  const oscillators = [];
  for (let i = 0; i < voiceCount; i++) {
    const osc = audioCtx.createOscillator();
    osc.type = p.waveform;

    // Spread detuning symmetrically across voices
    let detuneCents = 0;
    if (voiceCount > 1) {
      detuneCents = (i / (voiceCount - 1) - 0.5) * p.unisonSpread;
    }
    osc.detune.setValueAtTime(detuneCents, time);

    // Frequency with glide
    if (p.glideTime > 0 && lastNoteFreq !== null && lastNoteFreq !== freq) {
      osc.frequency.setValueAtTime(lastNoteFreq, time);
      osc.frequency.linearRampToValueAtTime(freq, time + p.glideTime / 1000);
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }

    osc.connect(mixGain);
    oscillators.push(osc);
  }
  lastNoteFreq = freq;

  // ── Filter ──
  const filter = audioCtx.createBiquadFilter();
  filter.type = p.filterType;
  filter.Q.setValueAtTime(p.filterResonance, time);

  // Filter ADSR — modulates cutoff frequency
  const baseCutoff = Math.max(20, Math.min(20000, p.filterCutoff));
  const envAmount = p.filterEnvAmount; // cents (bipolar)
  const peakCutoff = Math.max(20, Math.min(20000, baseCutoff * Math.pow(2, envAmount / 1200)));
  const filterSustainCutoff = Math.max(20, baseCutoff + (peakCutoff - baseCutoff) * p.filterSustain);
  const releaseStart = time + stepDuration;

  // Attack: base → peak
  filter.frequency.setValueAtTime(baseCutoff, time);
  filter.frequency.linearRampToValueAtTime(peakCutoff, time + Math.max(0.001, p.filterAttack));
  // Decay: peak → sustain
  filter.frequency.linearRampToValueAtTime(
    filterSustainCutoff,
    time + p.filterAttack + Math.max(0.001, p.filterDecay)
  );
  // Hold at sustain until note-off
  filter.frequency.setValueAtTime(filterSustainCutoff, releaseStart);
  // Release: sustain → base
  filter.frequency.linearRampToValueAtTime(baseCutoff, releaseStart + Math.max(0.001, p.filterRelease));

  mixGain.connect(filter);

  // ── Amp ADSR ──
  const ampGain = audioCtx.createGain();
  const peakLevel = vel * 0.8;
  const sustainLevel = Math.max(peakLevel * p.ampSustain, 0.001);

  // Attack
  ampGain.gain.setValueAtTime(0.001, time);
  ampGain.gain.linearRampToValueAtTime(peakLevel, time + Math.max(0.001, p.ampAttack));
  // Decay → sustain
  ampGain.gain.linearRampToValueAtTime(sustainLevel, time + p.ampAttack + Math.max(0.001, p.ampDecay));
  // Hold sustain until note-off
  ampGain.gain.setValueAtTime(sustainLevel, releaseStart);
  // Release
  ampGain.gain.exponentialRampToValueAtTime(0.001, releaseStart + Math.max(0.01, p.ampRelease));

  filter.connect(ampGain);
  ampGain.connect(dest);

  // ── LFO ──
  const totalDuration = stepDuration + Math.max(p.ampRelease, p.filterRelease) + 0.05;

  if (p.lfoDepth > 0) {
    const lfo = audioCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(p.lfoRate, time);

    const lfoGain = audioCtx.createGain();
    const depth = p.lfoDepth / 100;

    if (p.lfoTarget === 'filter') {
      lfoGain.gain.setValueAtTime(baseCutoff * depth, time);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
    } else if (p.lfoTarget === 'pitch') {
      // Modulate detune in cents (up to 100 cents at full depth)
      lfoGain.gain.setValueAtTime(depth * 100, time);
      lfo.connect(lfoGain);
      for (const osc of oscillators) {
        lfoGain.connect(osc.detune);
      }
    } else if (p.lfoTarget === 'amplitude') {
      lfoGain.gain.setValueAtTime(peakLevel * depth * 0.5, time);
      lfo.connect(lfoGain);
      lfoGain.connect(ampGain.gain);
    }

    lfo.start(time);
    lfo.stop(time + totalDuration);
  }

  // ── Start/Stop Oscillators ──
  for (const osc of oscillators) {
    osc.start(time);
    osc.stop(time + totalDuration);
  }
}
