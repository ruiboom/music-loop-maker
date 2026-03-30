// Performance pads — MPC-style trigger pads with record-into-sequencer

import { getState, setState, subscribe, updateCurrentPattern, INSTRUMENT_DEFS } from './state.js';
import { getAudioContext, getInstrumentGain, getPatternStartTime } from './audio-engine.js';
import { trigger } from './instruments.js';

// Bottom keyboard row mapped to 10 pads
const PAD_KEYS = [
  'KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash',
];
const PAD_KEY_LABELS = ['Z','X','C','V','B','N','M','<','>','/'];

let recording = false;
let padElements = [];
let recBtn = null;

export function initPerformancePads(container) {
  const wrapper = document.createElement('div');
  wrapper.className = 'pads-section section';

  // Header with REC button
  const header = document.createElement('div');
  header.className = 'pads-header';

  const title = document.createElement('span');
  title.className = 'pads-title';
  title.textContent = 'PADS';

  recBtn = document.createElement('button');
  recBtn.className = 'pads-rec-btn';
  recBtn.textContent = 'REC';
  recBtn.title = 'Record pad hits into sequencer (must be playing)';
  recBtn.addEventListener('click', () => {
    recording = !recording;
    recBtn.classList.toggle('pads-rec-btn--active', recording);
  });

  header.append(title, recBtn);

  // Pad grid
  const padGrid = document.createElement('div');
  padGrid.className = 'pads-grid';

  padElements = [];
  for (let i = 0; i < INSTRUMENT_DEFS.length; i++) {
    const def = INSTRUMENT_DEFS[i];
    const pad = document.createElement('button');
    pad.className = 'pad';
    pad.dataset.instrument = def.id;
    pad.dataset.index = i;

    const nameEl = document.createElement('span');
    nameEl.className = 'pad-name';
    nameEl.textContent = def.name;

    const keyEl = document.createElement('span');
    keyEl.className = 'pad-key';
    keyEl.textContent = PAD_KEY_LABELS[i] || '';

    pad.append(nameEl, keyEl);

    // Mouse/touch interactions
    pad.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const velocity = e.shiftKey ? 2 : (e.ctrlKey || e.metaKey) ? 0 : 1;
      triggerPad(def.id, velocity);
      flashPad(pad, velocity);
    });

    // Select track on right-click
    pad.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      setState({ selectedTrack: def.id });
    });

    padGrid.appendChild(pad);
    padElements.push(pad);
  }

  wrapper.append(header, padGrid);
  container.appendChild(wrapper);

  // Keyboard handler for pad keys
  document.addEventListener('keydown', handlePadKeyDown);

  // Highlight selected track pad
  let lastSelectedTrack = null;
  subscribe((state) => {
    if (state.selectedTrack !== lastSelectedTrack) {
      lastSelectedTrack = state.selectedTrack;
      renderSelectedPad();
    }
  });

  // Flash pads on sequencer playback hits
  let lastPlayStep = -1;
  subscribe((state) => {
    if (state.currentStep !== lastPlayStep) {
      lastPlayStep = state.currentStep;
      if (state.isPlaying && state.currentStep >= 0) {
        flashPlayingPads(state);
      }
    }
  });

  renderSelectedPad();
}

function handlePadKeyDown(e) {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const padIdx = PAD_KEYS.indexOf(e.code);
  if (padIdx === -1 || padIdx >= INSTRUMENT_DEFS.length) return;

  e.preventDefault();
  const def = INSTRUMENT_DEFS[padIdx];
  const velocity = e.shiftKey ? 2 : (e.ctrlKey || e.metaKey) ? 0 : 1;
  triggerPad(def.id, velocity);
  flashPad(padElements[padIdx], velocity);
}

function triggerPad(instrumentId, velocity) {
  const audioCtx = getAudioContext();
  if (!audioCtx) return;

  const destGain = getInstrumentGain(instrumentId);
  if (!destGain) return;

  // Get note/chord defaults for melodic instruments
  let note, chord;
  if (instrumentId === 'bass-synth') {
    note = 'C2';
  } else if (instrumentId === 'pad-synth') {
    note = 'C3';
    chord = 'maj';
  }

  trigger(instrumentId, audioCtx, destGain, audioCtx.currentTime, velocity, note, chord);

  // Record into sequencer if armed and playing
  if (recording && getState().isPlaying) {
    recordHit(instrumentId, velocity, note, chord);
  }
}

function recordHit(instrumentId, velocity, note, chord) {
  const audioCtx = getAudioContext();
  if (!audioCtx) return;

  const state = getState();
  const bpm = state.bpm;
  const secondsPerStep = (60 / bpm) / 4;
  const patternDuration = secondsPerStep * 16;

  const now = audioCtx.currentTime;
  const patternStart = getPatternStartTime();

  // Compute elapsed time within the current pattern cycle
  let elapsed = (now - patternStart) % patternDuration;
  if (elapsed < 0) elapsed += patternDuration;

  // Quantize to nearest step
  const stepFloat = elapsed / secondsPerStep;
  const nearestStep = Math.round(stepFloat) % 16;

  // Write to the grid
  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      const step = { ...steps[nearestStep] };
      step.active = true;
      step.velocity = velocity;
      if (note) step.note = note;
      if (chord) step.chord = chord;
      steps[nearestStep] = step;
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });
}

function flashPad(padEl, velocity) {
  if (!padEl) return;

  // Remove any existing flash class first
  padEl.classList.remove('pad--flash-soft', 'pad--flash-medium', 'pad--flash-hard');

  const cls = velocity === 0 ? 'pad--flash-soft' : velocity === 2 ? 'pad--flash-hard' : 'pad--flash-medium';

  // Force reflow to restart animation
  void padEl.offsetWidth;
  padEl.classList.add(cls);

  setTimeout(() => {
    padEl.classList.remove(cls);
  }, 150);
}

function flashPlayingPads(state) {
  const pattern = state.patterns[state.currentPatternIndex];
  const step = state.currentStep;

  for (let i = 0; i < pattern.instruments.length; i++) {
    const inst = pattern.instruments[i];
    const stepData = inst.steps[step];
    if (stepData.active && !inst.muted) {
      flashPad(padElements[i], stepData.velocity);
    }
  }
}

function renderSelectedPad() {
  const selectedTrack = getState().selectedTrack;
  for (const pad of padElements) {
    pad.classList.toggle('pad--selected', pad.dataset.instrument === selectedTrack);
  }
}
