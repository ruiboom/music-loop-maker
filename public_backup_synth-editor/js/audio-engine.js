// Audio engine — AudioContext, gain node graph, lookahead scheduler

import { getState, setState, subscribe, INSTRUMENT_DEFS } from './state.js';
import { trigger } from './instruments.js';
import { resetGlide } from './synth-bass-engine.js';

let audioCtx = null;
let masterGain = null;
let masterSend = null;       // post-master-FX node → destination
const instrumentGains = {};  // instrumentId -> GainNode
const effectSends = {};      // instrumentId -> GainNode (post-FX passthrough)

// Scheduler state
const SCHEDULE_AHEAD_TIME = 0.1;  // seconds
const LOOKAHEAD_INTERVAL = 25;     // ms
let timerID = null;
let nextStepTime = 0;
let currentStep = 0;
let startTime = 0;
let stepCount = 0;

// Draw queue for visual step indicator
const drawQueue = [];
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

export function initAudioEngine() {
  if (audioCtx) return;

  audioCtx = new AudioContext();

  masterSend = audioCtx.createGain();
  masterSend.gain.setValueAtTime(1.0, audioCtx.currentTime);
  masterSend.connect(audioCtx.destination);

  masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.8, audioCtx.currentTime);
  masterGain.connect(masterSend);

  // Create per-instrument gain nodes with effect send passthrough
  for (const def of INSTRUMENT_DEFS) {
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.8, audioCtx.currentTime);

    const send = audioCtx.createGain();
    send.gain.setValueAtTime(1.0, audioCtx.currentTime);
    send.connect(masterGain);

    gain.connect(send);
    instrumentGains[def.id] = gain;
    effectSends[def.id] = send;
  }

  // Subscribe to volume changes
  subscribe((state) => {
    const pattern = state.patterns[state.currentPatternIndex];
    for (const inst of pattern.instruments) {
      const gainNode = instrumentGains[inst.id];
      if (gainNode) {
        gainNode.gain.setValueAtTime(inst.volume, audioCtx.currentTime);
      }
    }
    // Master volume
    if (masterGain) {
      masterGain.gain.setValueAtTime(state.masterVolume, audioCtx.currentTime);
    }
  });
}

function shouldPlay(instrument, allInstruments) {
  const anySoloed = allInstruments.some(i => i.soloed);
  if (anySoloed) return instrument.soloed && !instrument.muted;
  return !instrument.muted;
}

function scheduleStep(step, time) {
  const state = getState();
  const pattern = state.patterns[state.currentPatternIndex];

  for (const inst of pattern.instruments) {
    if (!inst.steps[step].active) continue;
    if (!shouldPlay(inst, pattern.instruments)) continue;

    const destGain = instrumentGains[inst.id];
    if (!destGain) continue;

    trigger(inst.id, audioCtx, destGain, time, inst.steps[step].velocity, inst.steps[step].note);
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
  stepCount++;

  // Chain advance on pattern wrap
  if (currentStep === 0 && state.chainEnabled && state.chain.length > 0) {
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

function scheduler() {
  while (nextStepTime < audioCtx.currentTime + SCHEDULE_AHEAD_TIME) {
    scheduleStep(currentStep, nextStepTime);
    advanceStep();
  }
  timerID = setTimeout(scheduler, LOOKAHEAD_INTERVAL);
}

function drawLoop() {
  const now = audioCtx.currentTime;
  while (drawQueue.length && drawQueue[0].time < now) {
    const entry = drawQueue.shift();
    setState({ currentStep: entry.step });
  }
  if (getState().isPlaying) {
    drawRAF = requestAnimationFrame(drawLoop);
  }
}

export function startPlayback() {
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }

  currentStep = 0;
  stepCount = 0;
  nextStepTime = audioCtx.currentTime + 0.05; // Small delay to avoid glitches
  drawQueue.length = 0;

  setState({ isPlaying: true, currentStep: 0 });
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
  resetGlide();
  setState({ isPlaying: false, currentStep: -1 });
}
