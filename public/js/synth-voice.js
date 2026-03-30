// Shared subtractive synth voice — used by bass and pad engines
//
// Graph: [unison oscillators] → mixGain → filter (ADSR) → ampGain (ADSR) → dest
//        optional LFO → filter.frequency / osc.detune / ampGain.gain

/**
 * @param {AudioContext} audioCtx
 * @param {AudioNode} dest - destination node
 * @param {number} time - AudioContext schedule time
 * @param {number} vel - velocity gain (0-1)
 * @param {number} freq - note frequency in Hz
 * @param {object} p - synth params (waveform, filter*, amp*, lfo*, unison*)
 * @param {number} noteDuration - duration before release (seconds)
 * @param {object} [options]
 * @param {number} [options.peakGain=0.8] - max amplitude at full velocity
 * @param {number} [options.glideFromFreq] - if set, glide from this frequency
 * @param {number} [options.glideTime] - glide time in ms (requires glideFromFreq)
 */
export function createVoice(audioCtx, dest, time, vel, freq, p, noteDuration, options = {}) {
  const peakGain = options.peakGain ?? 0.8;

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

    // Frequency with optional glide
    if (options.glideFromFreq && options.glideTime > 0 && options.glideFromFreq !== freq) {
      osc.frequency.setValueAtTime(options.glideFromFreq, time);
      osc.frequency.linearRampToValueAtTime(freq, time + options.glideTime / 1000);
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }

    osc.connect(mixGain);
    oscillators.push(osc);
  }

  // ── Filter ──
  const filter = audioCtx.createBiquadFilter();
  filter.type = p.filterType;
  filter.Q.setValueAtTime(p.filterResonance, time);

  // Filter ADSR — modulates cutoff frequency
  const baseCutoff = Math.max(20, Math.min(20000, p.filterCutoff));
  const envAmount = p.filterEnvAmount; // cents (bipolar)
  const peakCutoff = Math.max(20, Math.min(20000, baseCutoff * Math.pow(2, envAmount / 1200)));
  const filterSustainCutoff = Math.max(20, baseCutoff + (peakCutoff - baseCutoff) * p.filterSustain);
  const releaseStart = time + noteDuration;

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
  const peakLevel = vel * peakGain;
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
  const totalDuration = noteDuration + Math.max(p.ampRelease, p.filterRelease) + 0.05;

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

  // ── Start/Stop Oscillators + Cleanup ──
  for (const osc of oscillators) {
    osc.start(time);
    osc.stop(time + totalDuration);
  }

  // Disconnect entire voice subgraph when the last oscillator ends
  // This prevents node accumulation that degrades sound over time
  const lastOsc = oscillators[oscillators.length - 1];
  if (lastOsc) {
    lastOsc.onended = () => {
      try { mixGain.disconnect(); } catch (_) { /* already disconnected */ }
      try { filter.disconnect(); } catch (_) { /* already disconnected */ }
      try { ampGain.disconnect(); } catch (_) { /* already disconnected */ }
    };
  }
}
