// Audio engine — AudioContext, gain node graph, lookahead scheduler

import { getState, setState, subscribe, INSTRUMENT_DEFS } from './state.js';
import { trigger } from './instruments.js';
import { resetGlide } from './synth-bass-engine.js';
import { shouldPlay } from './audio-utils.js';

let audioCtx = null;
let masterGain = null;
let masterSend = null;       // post-master-FX node → destination
let masterLimiter = null;    // safety limiter on final output
let masterSoftClip = null;   // soft clipper after limiter
const instrumentGains = {};  // instrumentId -> GainNode
const effectSends = {};      // instrumentId -> GainNode (post-FX passthrough)
const panNodes = {};         // instrumentId -> StereoPannerNode
const analyserNodes = {};    // instrumentId -> AnalyserNode

// Scheduler state
const SCHEDULE_AHEAD_TIME = 0.1;  // seconds
const LOOKAHEAD_INTERVAL = 25;     // ms
let timerID = null;
let nextStepTime = 0;
let currentStep = 0;

// Song mode state
let songBarCount = 0;  // tracks bars within current arrangement entry

// Draw queue for visual step indicator
const drawQueue = [];
let drawQueueReadIndex = 0;
let drawRAF = null;

export function getAudioContext() {
  return audioCtx;
}

export function getInstrumentGain(instrumentId) {
  return instrumentGains[instrumentId];
}

export function getEffectSend(instrumentId) {
  return effectSends[instrumentId];
}

export function getMasterGain() {
  return masterGain;
}

export function getMasterSend() {
  return masterSend;
}

export function getPanNode(instrumentId) {
  return panNodes[instrumentId];
}

export function getAnalyserNode(instrumentId) {
  return analyserNodes[instrumentId];
}

export function initAudioEngine() {
  if (audioCtx) return;

  audioCtx = new AudioContext();

  masterSend = audioCtx.createGain();
  masterSend.gain.setValueAtTime(1.0, audioCtx.currentTime);
  masterLimiter = audioCtx.createDynamicsCompressor();
  masterLimiter.threshold.setValueAtTime(-6, audioCtx.currentTime);
  masterLimiter.knee.setValueAtTime(10, audioCtx.currentTime);
  masterLimiter.ratio.setValueAtTime(20, audioCtx.currentTime);
  masterLimiter.attack.setValueAtTime(0.003, audioCtx.currentTime);
  masterLimiter.release.setValueAtTime(0.08, audioCtx.currentTime);

  masterSoftClip = audioCtx.createWaveShaper();
  masterSoftClip.oversample = '2x';
  const clipCurve = new Float32Array(2048);
  for (let i = 0; i < clipCurve.length; i++) {
    const x = (i / (clipCurve.length - 1)) * 2 - 1;
    clipCurve[i] = Math.tanh(1.5 * x);
  }
  masterSoftClip.curve = clipCurve;

  masterSend.connect(masterLimiter);
  masterLimiter.connect(masterSoftClip);
  masterSoftClip.connect(audioCtx.destination);

  masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.8, audioCtx.currentTime);
  masterGain.connect(masterSend);

  // Create per-instrument gain nodes with effect send passthrough
  for (const def of INSTRUMENT_DEFS) {
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.8, audioCtx.currentTime);

    const send = audioCtx.createGain();
    send.gain.setValueAtTime(1.0, audioCtx.currentTime);

    // Pan node between effect send and master
    const pan = audioCtx.createStereoPanner();
    pan.pan.setValueAtTime(0, audioCtx.currentTime);
    send.connect(pan);
    pan.connect(masterGain);
    panNodes[def.id] = pan;

    // Analyser node tapped off instrumentGain (parallel, doesn't affect signal)
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    gain.connect(analyser);
    analyserNodes[def.id] = analyser;

    gain.connect(send);
    instrumentGains[def.id] = gain;
    effectSends[def.id] = send;
  }

  // Subscribe to volume + pan changes (with change detection to skip hot-path ticks)
  // Uses .value assignment instead of setValueAtTime to avoid AudioParam timeline
  // pollution — persistent gain nodes would accumulate thousands of timeline events.
  const lastVolumes = {};
  const lastPans = {};
  let lastMasterVolume = null;
  let lastPatternRef = null;
  let lastPatternIndex = -1;
  subscribe((state) => {
    const pattern = state.patterns[state.currentPatternIndex];
    const patternChanged = pattern !== lastPatternRef || state.currentPatternIndex !== lastPatternIndex;

    if (patternChanged) {
      for (const inst of pattern.instruments) {
        if (lastVolumes[inst.id] !== inst.volume) {
          const gainNode = instrumentGains[inst.id];
          if (gainNode) {
            gainNode.gain.cancelScheduledValues(audioCtx.currentTime);
            gainNode.gain.value = inst.volume;
            lastVolumes[inst.id] = inst.volume;
          }
        }
        const panVal = inst.pan || 0;
        if (lastPans[inst.id] !== panVal) {
          const panNode = panNodes[inst.id];
          if (panNode) {
            panNode.pan.cancelScheduledValues(audioCtx.currentTime);
            panNode.pan.value = panVal;
            lastPans[inst.id] = panVal;
          }
        }
      }
      lastPatternRef = pattern;
      lastPatternIndex = state.currentPatternIndex;
    }

    if (masterGain && state.masterVolume !== lastMasterVolume) {
      masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
      masterGain.gain.value = state.masterVolume;
      lastMasterVolume = state.masterVolume;
    }
  });
}

function scheduleStep(step, time, stepDuration) {
  const state = getState();
  const pattern = state.patterns[state.currentPatternIndex];

  for (const inst of pattern.instruments) {
    const stepData = inst.steps[step];
    if (!stepData.active) continue;
    if (!shouldPlay(inst, pattern.instruments)) continue;

    // Probability gate — skip this step randomly based on probability
    const prob = stepData.probability ?? 1.0;
    if (prob < 1 && Math.random() > prob) continue;

    const destGain = instrumentGains[inst.id];
    if (!destGain) continue;

    // Read tune + decay mod from global state
    const tune = state.tuning[inst.id] || 0;
    const decayMod = state.decayMod[inst.id] || 1.0;

    // Ratchet — subdivide step into multiple triggers
    const ratchetCount = stepData.ratchet || 1;
    if (ratchetCount > 1) {
      const ratchetInterval = stepDuration / ratchetCount;
      for (let r = 0; r < ratchetCount; r++) {
        trigger(inst.id, audioCtx, destGain, time + r * ratchetInterval, stepData.velocity, stepData.note, stepData.chord, { tune, decayMod });
      }
    } else {
      trigger(inst.id, audioCtx, destGain, time, stepData.velocity, stepData.note, stepData.chord, { tune, decayMod });
    }
  }

  // Queue for visual update
  drawQueue.push({ step, time });
}

function advanceStep() {
  const state = getState();
  const secondsPerBeat = 60.0 / state.bpm;
  const secondsPerStep = secondsPerBeat / 4; // 16th notes

  // Apply swing to odd-numbered steps
  if (currentStep % 2 === 1) {
    nextStepTime += secondsPerStep * (1 + state.swing);
  } else {
    nextStepTime += secondsPerStep * (1 - state.swing);
  }

  currentStep = (currentStep + 1) % 16;

  // On pattern wrap (step 0), handle chain and song mode
  if (currentStep === 0) {
    const song = state.song;

    if (song.enabled && song.arrangement.length > 0) {
      // Song mode: track bars within current arrangement entry
      songBarCount++;
      const currentEntry = song.arrangement[song.position];
      if (currentEntry && songBarCount >= currentEntry.bars) {
        songBarCount = 0;
        const nextPos = song.position + 1;
        if (nextPos >= song.arrangement.length) {
          // End of arrangement
          if (song.loop) {
            setState({
              song: { ...song, position: 0 },
              currentPatternIndex: song.arrangement[0].patternIndex,
            });
          } else {
            // Stop playback at end
            setTimeout(() => stopPlayback(), 0);
          }
        } else {
          const nextEntry = song.arrangement[nextPos];
          setState({
            song: { ...song, position: nextPos },
            currentPatternIndex: nextEntry.patternIndex,
          });
        }
      }
    } else if (state.chainEnabled && state.chain.length > 0) {
      // Chain mode (only when song mode is off)
      const nextChainPos = (state.chainPosition + 1) % state.chain.length;
      const nextPatternIndex = state.chain[nextChainPos];
      if (nextPatternIndex !== undefined && nextPatternIndex < state.patterns.length) {
        setState({
          chainPosition: nextChainPos,
          currentPatternIndex: nextPatternIndex,
        });
      }
    }
  }
}

function scheduler() {
  const state = getState();
  const secondsPerBeat = 60.0 / state.bpm;
  const secondsPerStep = secondsPerBeat / 4;

  while (nextStepTime < audioCtx.currentTime + SCHEDULE_AHEAD_TIME) {
    // Compute this step's duration (swing-adjusted) for ratchet subdivision
    const stepDuration = currentStep % 2 === 0
      ? secondsPerStep * (1 - state.swing)
      : secondsPerStep * (1 + state.swing);
    scheduleStep(currentStep, nextStepTime, stepDuration);
    advanceStep();
  }
  timerID = setTimeout(scheduler, LOOKAHEAD_INTERVAL);
}

function drawLoop() {
  const now = audioCtx.currentTime;
  while (drawQueueReadIndex < drawQueue.length && drawQueue[drawQueueReadIndex].time < now) {
    const entry = drawQueue[drawQueueReadIndex++];
    setState({ currentStep: entry.step });
  }

  // Batch-compact to avoid O(n) shift() and keep memory bounded.
  if (drawQueueReadIndex > 64 && drawQueueReadIndex * 2 > drawQueue.length) {
    drawQueue.splice(0, drawQueueReadIndex);
    drawQueueReadIndex = 0;
  }

  if (getState().isPlaying) {
    drawRAF = requestAnimationFrame(drawLoop);
  }
}

// Pattern start time for recording quantization
let patternStartTime = 0;

export function getPatternStartTime() {
  return patternStartTime;
}

export function startPlayback() {
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  currentStep = 0;
  nextStepTime = audioCtx.currentTime + 0.05; // Small delay to avoid glitches
  patternStartTime = nextStepTime;
  drawQueue.length = 0;
  drawQueueReadIndex = 0;
  songBarCount = 0;

  // If song mode is on, start from the beginning of the arrangement
  const state = getState();
  const songState = state.song;
  if (songState.enabled && songState.arrangement.length > 0) {
    setState({
      isPlaying: true,
      currentStep: 0,
      song: { ...songState, position: 0 },
      currentPatternIndex: songState.arrangement[0].patternIndex,
    });
  } else {
    setState({ isPlaying: true, currentStep: 0 });
  }
  scheduler();
  drawRAF = requestAnimationFrame(drawLoop);
}

export function stopPlayback() {
  clearTimeout(timerID);
  timerID = null;
  if (drawRAF) {
    cancelAnimationFrame(drawRAF);
    drawRAF = null;
  }
  drawQueue.length = 0;
  drawQueueReadIndex = 0;
  resetGlide();
  setState({ isPlaying: false, currentStep: -1 });
}
