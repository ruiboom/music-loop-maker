// 9x16 step grid — rendering, click/velocity handling, step highlight, bass note selector

import { getState, subscribe, getCurrentPattern, updateCurrentPattern, INSTRUMENT_DEFS } from './state.js';
import { BASS_NOTES } from './synth-drums.js';

let gridEl = null;
let stepButtons = {};  // { 'kick-0': buttonElement, ... }
let activeNoteSelector = null; // currently open note selector element

export function initGrid(container) {
  gridEl = document.createElement('div');
  gridEl.className = 'grid';
  container.appendChild(gridEl);

  buildGrid();

  // Close note selector on click-outside
  document.addEventListener('click', (e) => {
    if (activeNoteSelector && !activeNoteSelector.contains(e.target)) {
      closeNoteSelector();
    }
  });

  subscribe((state) => {
    renderSteps(state);
    highlightStep(state.currentStep);
    if (state.llmLoading) {
      gridEl.classList.add('grid--loading');
    } else {
      gridEl.classList.remove('grid--loading');
    }
  });
}

function buildGrid() {
  gridEl.innerHTML = '';
  stepButtons = {};

  for (const def of INSTRUMENT_DEFS) {
    const isBass = def.id === 'bass-synth';

    const row = document.createElement('div');
    row.className = 'grid-row';
    if (isBass) row.classList.add('grid-row--bass');
    row.dataset.instrument = def.id;

    const steps = document.createElement('div');
    steps.className = 'grid-steps';

    for (let s = 0; s < 16; s++) {
      const btn = document.createElement('button');
      btn.className = 'step';
      if (isBass) btn.classList.add('step--bass');
      btn.dataset.step = s;
      btn.dataset.instrument = def.id;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isBass) {
          handleBassStepClick(def.id, s, e);
        } else {
          handleStepClick(def.id, s, e);
        }
      });

      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (isBass) {
          cycleNote(def.id, s);
        } else {
          cycleVelocity(def.id, s);
        }
      });

      steps.appendChild(btn);
      stepButtons[`${def.id}-${s}`] = btn;
    }

    row.appendChild(steps);
    gridEl.appendChild(row);
  }

  // Initial render
  renderSteps(getState());
}

// ── Drum step handlers (unchanged) ──

function handleStepClick(instrumentId, stepIndex, event) {
  if (event.shiftKey) {
    cycleVelocity(instrumentId, stepIndex);
    return;
  }

  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      steps[stepIndex] = {
        ...steps[stepIndex],
        active: !steps[stepIndex].active,
        velocity: steps[stepIndex].active ? steps[stepIndex].velocity : 1,
      };
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });

  animateStep(instrumentId, stepIndex);
}

function cycleVelocity(instrumentId, stepIndex) {
  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      const step = steps[stepIndex];
      if (!step.active) {
        steps[stepIndex] = { ...step, active: true, velocity: 1 };
      } else {
        const nextVel = (step.velocity + 1) % 3;
        steps[stepIndex] = { ...step, velocity: nextVel };
      }
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });
}

// ── Bass step handlers ──

function handleBassStepClick(instrumentId, stepIndex, event) {
  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);
  const step = inst.steps[stepIndex];

  if (event.shiftKey) {
    // Shift+click cycles velocity on bass too
    cycleVelocity(instrumentId, stepIndex);
    return;
  }

  if (!step.active) {
    // Activate with default note
    updateCurrentPattern(pat => {
      const instruments = pat.instruments.map(i => {
        if (i.id !== instrumentId) return i;
        const steps = [...i.steps];
        steps[stepIndex] = { ...steps[stepIndex], active: true, velocity: 1, note: steps[stepIndex].note || 'C2' };
        return { ...i, steps };
      });
      return { ...pat, instruments };
    });
    animateStep(instrumentId, stepIndex);
  } else {
    // Already active — open note selector
    openNoteSelector(instrumentId, stepIndex);
  }
}

function cycleNote(instrumentId, stepIndex) {
  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      const step = steps[stepIndex];
      if (!step.active) {
        steps[stepIndex] = { ...step, active: true, velocity: 1, note: 'C2' };
      } else {
        const currentIdx = BASS_NOTES.indexOf(step.note);
        const nextIdx = (currentIdx + 1) % BASS_NOTES.length;
        steps[stepIndex] = { ...step, note: BASS_NOTES[nextIdx] };
      }
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });
}

// ── Note selector dropdown ──

// Piano keyboard layout: which notes are white vs black, and black key positions
const WHITE_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const BLACK_NOTES = ['C#', 'D#', 'F#', 'G#', 'A#'];
const BLACK_OFFSETS = { 'C#': 0, 'D#': 1, 'F#': 3, 'G#': 4, 'A#': 5 };
// Black keys sit between white key indices: C#→0-1, D#→1-2, F#→3-4, G#→4-5, A#→5-6

function buildOctaveKeys(octave, currentNote, instrumentId, stepIndex) {
  const container = document.createElement('div');
  container.className = 'piano-octave';

  const WHITE_W = 28;

  // White keys first (flow layout)
  for (const name of WHITE_NOTES) {
    const note = `${name}${octave}`;
    const key = document.createElement('button');
    key.className = 'piano-key piano-key--white';
    if (note === currentNote) key.classList.add('piano-key--active');
    key.textContent = note;
    key.addEventListener('click', (e) => {
      e.stopPropagation();
      setStepNote(instrumentId, stepIndex, note);
      closeNoteSelector();
    });
    container.appendChild(key);
  }

  // Black keys (absolutely positioned on top)
  for (const name of BLACK_NOTES) {
    const note = `${name}${octave}`;
    const key = document.createElement('button');
    key.className = 'piano-key piano-key--black';
    if (note === currentNote) key.classList.add('piano-key--active');
    key.textContent = note;
    // Position: centered between the two white keys it sits between
    const whiteIndex = BLACK_OFFSETS[name];
    const leftPos = (whiteIndex + 1) * WHITE_W - 10; // centered on the gap
    key.style.left = `${leftPos}px`;
    key.addEventListener('click', (e) => {
      e.stopPropagation();
      setStepNote(instrumentId, stepIndex, note);
      closeNoteSelector();
    });
    container.appendChild(key);
  }

  return container;
}

function openNoteSelector(instrumentId, stepIndex) {
  closeNoteSelector();

  const btn = stepButtons[`${instrumentId}-${stepIndex}`];
  if (!btn) return;

  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);
  const currentNote = inst.steps[stepIndex].note || 'C2';

  const selector = document.createElement('div');
  selector.className = 'note-selector';

  // Position relative to the step button
  const btnRect = btn.getBoundingClientRect();
  const gridRect = gridEl.getBoundingClientRect();
  selector.style.left = `${btnRect.left - gridRect.left}px`;
  selector.style.bottom = `${gridRect.bottom - btnRect.top + 4}px`;

  // Build piano keyboard: two octaves
  for (const oct of [2, 3]) {
    selector.appendChild(buildOctaveKeys(oct, currentNote, instrumentId, stepIndex));
  }

  // Add a "delete" button to deactivate the step
  const delBtn = document.createElement('button');
  delBtn.className = 'note-selector-delete';
  delBtn.textContent = '✕';
  delBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    updateCurrentPattern(pat => {
      const instruments = pat.instruments.map(i => {
        if (i.id !== instrumentId) return i;
        const steps = [...i.steps];
        steps[stepIndex] = { ...steps[stepIndex], active: false };
        return { ...i, steps };
      });
      return { ...pat, instruments };
    });
    closeNoteSelector();
  });
  selector.appendChild(delBtn);

  gridEl.style.position = 'relative';
  gridEl.appendChild(selector);
  activeNoteSelector = selector;
}

function closeNoteSelector() {
  if (activeNoteSelector) {
    activeNoteSelector.remove();
    activeNoteSelector = null;
  }
}

function setStepNote(instrumentId, stepIndex, note) {
  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      steps[stepIndex] = { ...steps[stepIndex], note };
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });
}

// ── Shared ──

function animateStep(instrumentId, stepIndex) {
  const btn = stepButtons[`${instrumentId}-${stepIndex}`];
  if (btn) {
    btn.classList.remove('step--just-toggled');
    void btn.offsetWidth;
    btn.classList.add('step--just-toggled');
  }
}

let lastHighlightedStep = -1;

function highlightStep(currentStep) {
  if (lastHighlightedStep >= 0) {
    for (const def of INSTRUMENT_DEFS) {
      const btn = stepButtons[`${def.id}-${lastHighlightedStep}`];
      if (btn) btn.classList.remove('step--playing');
    }
  }

  if (currentStep >= 0) {
    for (const def of INSTRUMENT_DEFS) {
      const btn = stepButtons[`${def.id}-${currentStep}`];
      if (btn) btn.classList.add('step--playing');
    }
  }

  lastHighlightedStep = currentStep;
}

function renderSteps(state) {
  const pattern = state.patterns[state.currentPatternIndex];
  for (const inst of pattern.instruments) {
    const isBass = inst.id === 'bass-synth';
    for (let s = 0; s < 16; s++) {
      const btn = stepButtons[`${inst.id}-${s}`];
      if (!btn) continue;
      const step = inst.steps[s];

      btn.classList.toggle('step--active', step.active);
      btn.classList.toggle('step--vel-0', step.active && step.velocity === 0);
      btn.classList.toggle('step--vel-1', step.active && step.velocity === 1);
      btn.classList.toggle('step--vel-2', step.active && step.velocity === 2);

      // Show note name on bass steps
      if (isBass) {
        btn.textContent = step.active ? (step.note || 'C2') : '';
      }
    }
  }
}
