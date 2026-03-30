// Keyboard grid control — select instrument row (1-9), toggle steps (Q-P, A-H)

import { getState, setState, subscribe, updateCurrentPattern, INSTRUMENT_DEFS } from './state.js';

const KEYBOARD_INSTRUMENTS = INSTRUMENT_DEFS.slice(0, 9);

const STEP_KEYS = [
  'KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP',
  'KeyA','KeyS','KeyD','KeyF','KeyG','KeyH',
];
const STEP_KEY_LABELS = ['Q','W','E','R','T','Y','U','I','O','P','A','S','D','F','G','H'];

const INST_KEYS = [
  'Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9',
];

let overlayVisible = false;
let overlayElements = [];

export function initKeyboardGrid() {
  document.addEventListener('keydown', handleKeyDown);

  // Re-render highlight when selectedTrack changes
  let lastTrack = null;
  subscribe((state) => {
    if (state.selectedTrack !== lastTrack) {
      lastTrack = state.selectedTrack;
      renderRowHighlight();
      if (overlayVisible) renderOverlay();
    }
  });

  renderRowHighlight();
}

function handleKeyDown(e) {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const instIdx = INST_KEYS.indexOf(e.code);
  if (instIdx !== -1) {
    e.preventDefault();
    setState({ selectedTrack: KEYBOARD_INSTRUMENTS[instIdx].id });
    return;
  }

  const stepIdx = STEP_KEYS.indexOf(e.code);
  if (stepIdx !== -1) {
    e.preventDefault();
    const instrumentId = getState().selectedTrack;
    toggleStep(instrumentId, stepIdx);
    return;
  }
}

function toggleStep(instrumentId, stepIndex) {
  const isBass = instrumentId === 'bass-synth';

  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      const step = steps[stepIndex];
      if (isBass) {
        steps[stepIndex] = { ...step, active: !step.active, velocity: step.active ? step.velocity : 1, note: step.note || 'C2' };
      } else {
        steps[stepIndex] = { ...step, active: !step.active, velocity: step.active ? step.velocity : 1 };
      }
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });
}

export function toggleKeyOverlay() {
  overlayVisible = !overlayVisible;
  if (overlayVisible) {
    renderOverlay();
  } else {
    clearOverlay();
  }
  renderRowHighlight();
  return overlayVisible;
}

function renderOverlay() {
  clearOverlay();
  const instrumentId = getState().selectedTrack;

  for (let s = 0; s < 16; s++) {
    const btn = document.querySelector(`.step[data-instrument="${instrumentId}"][data-step="${s}"]`);
    if (!btn) continue;
    const label = document.createElement('span');
    label.className = 'key-overlay-label';
    label.textContent = STEP_KEY_LABELS[s];
    btn.appendChild(label);
    overlayElements.push(label);
  }
}

function clearOverlay() {
  for (const el of overlayElements) el.remove();
  overlayElements = [];
}

function renderRowHighlight() {
  document.querySelectorAll('.grid-row--keyboard-active').forEach(el => el.classList.remove('grid-row--keyboard-active'));
  document.querySelectorAll('.mixer-row--keyboard-active').forEach(el => el.classList.remove('mixer-row--keyboard-active'));

  const instrumentId = getState().selectedTrack;
  const gridRow = document.querySelector(`.grid-row[data-instrument="${instrumentId}"]`);
  const mixerRow = document.querySelector(`.mixer-row[data-instrument="${instrumentId}"]`);
  if (gridRow) gridRow.classList.add('grid-row--keyboard-active');
  if (mixerRow) mixerRow.classList.add('mixer-row--keyboard-active');
}
