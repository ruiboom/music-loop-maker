// 10x16 step grid — rendering, click/velocity handling, step highlight, bass/pad note selectors

import { getState, subscribe, getCurrentPattern, updateCurrentPattern, INSTRUMENT_DEFS } from './state.js';
import { CHORD_INTERVALS } from './synth-drums.js';

const CHORD_ORDER = Object.keys(CHORD_INTERVALS); // ['none','maj','min','maj7','min7','dom7','sus2','sus4','dim','aug']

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

  // Track last-seen pattern reference to avoid re-rendering on every currentStep tick
  let lastPatternRef = null;
  let lastPatternIndex = -1;
  subscribe((state) => {
    const pattern = state.patterns[state.currentPatternIndex];

    // Only re-render step cells when pattern data actually changed
    if (pattern !== lastPatternRef || state.currentPatternIndex !== lastPatternIndex) {
      renderSteps(state);
      lastPatternRef = pattern;
      lastPatternIndex = state.currentPatternIndex;
    }

    highlightStep(state.currentStep);
  });
}

function buildGrid() {
  gridEl.innerHTML = '';
  stepButtons = {};

  for (const def of INSTRUMENT_DEFS) {
    const isBass = def.id === 'bass-synth';
    const isPad = def.id === 'pad-synth';

    const row = document.createElement('div');
    row.className = 'grid-row';
    if (isBass) row.classList.add('grid-row--bass');
    if (isPad) row.classList.add('grid-row--pad');
    row.dataset.instrument = def.id;

    const steps = document.createElement('div');
    steps.className = 'grid-steps';

    for (let s = 0; s < 16; s++) {
      const btn = document.createElement('button');
      btn.className = 'step';
      if (isBass) btn.classList.add('step--bass');
      if (isPad) btn.classList.add('step--pad');
      btn.dataset.step = s;
      btn.dataset.instrument = def.id;

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isPad) {
          handlePadStepClick(def.id, s, e);
        } else if (isBass) {
          handleBassStepClick(def.id, s, e);
        } else {
          handleStepClick(def.id, s, e);
        }
      });

      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleStepRightClick(def.id, s, isBass, isPad);
      });

      // Long-press fallback for Mac trackpads where right-click may not work
      let longPressTimer = null;
      let longPressTriggered = false;
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return; // only primary button
        longPressTriggered = false;
        longPressTimer = setTimeout(() => {
          longPressTriggered = true;
          handleStepRightClick(def.id, s, isBass, isPad);
        }, 400);
      });
      btn.addEventListener('pointerup', () => {
        clearTimeout(longPressTimer);
      });
      btn.addEventListener('pointerleave', () => {
        clearTimeout(longPressTimer);
      });
      // Suppress the click that follows a long-press
      btn.addEventListener('click', (e) => {
        if (longPressTriggered) {
          e.stopImmediatePropagation();
          longPressTriggered = false;
        }
      }, true); // capture phase so it runs before the normal click handler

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

// ── Pad step handlers ──

function handlePadStepClick(instrumentId, stepIndex, event) {
  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);
  const step = inst.steps[stepIndex];

  if (event.shiftKey) {
    cycleVelocity(instrumentId, stepIndex);
    return;
  }

  if (!step.active) {
    updateCurrentPattern(pat => {
      const instruments = pat.instruments.map(i => {
        if (i.id !== instrumentId) return i;
        const steps = [...i.steps];
        steps[stepIndex] = { ...steps[stepIndex], active: true, velocity: 1, note: steps[stepIndex].note || 'C3', chord: steps[stepIndex].chord || 'maj' };
        return { ...i, steps };
      });
      return { ...pat, instruments };
    });
    animateStep(instrumentId, stepIndex);
  } else {
    openPadSelector(instrumentId, stepIndex);
  }
}

function openPadSelector(instrumentId, stepIndex) {
  closeNoteSelector();

  const btn = stepButtons[`${instrumentId}-${stepIndex}`];
  if (!btn) return;

  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);
  const currentNote = inst.steps[stepIndex].note || 'C3';
  const currentChord = inst.steps[stepIndex].chord || 'maj';

  const selector = document.createElement('div');
  selector.className = 'note-selector note-selector--pad';

  const btnRect = btn.getBoundingClientRect();
  const gridRect = gridEl.getBoundingClientRect();
  selector.style.left = `${btnRect.left - gridRect.left}px`;
  selector.style.bottom = `${gridRect.bottom - btnRect.top + 4}px`;

  // Piano keyboard: octaves 3, 4, 5
  for (const oct of [3, 4, 5]) {
    selector.appendChild(buildPadOctaveKeys(oct, currentNote, instrumentId, stepIndex));
  }

  // Chord type buttons
  const chordRow = document.createElement('div');
  chordRow.className = 'chord-type-row';
  for (const chordType of CHORD_ORDER) {
    const chordBtn = document.createElement('button');
    chordBtn.className = 'chord-type-btn';
    if (chordType === currentChord) chordBtn.classList.add('chord-type-btn--active');
    chordBtn.textContent = chordType;
    chordBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setStepChord(instrumentId, stepIndex, chordType);
      // Update active state
      chordRow.querySelectorAll('.chord-type-btn').forEach(b => b.classList.remove('chord-type-btn--active'));
      chordBtn.classList.add('chord-type-btn--active');
    });
    chordRow.appendChild(chordBtn);
  }
  selector.appendChild(chordRow);

  // Delete button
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

  gridEl.appendChild(selector);
  activeNoteSelector = selector;
}

function buildPadOctaveKeys(octave, currentNote, instrumentId, stepIndex) {
  const container = document.createElement('div');
  container.className = 'piano-octave';

  const WHITE_W = 28;

  for (const name of WHITE_NOTES) {
    const note = `${name}${octave}`;
    const key = document.createElement('button');
    key.className = 'piano-key piano-key--white';
    if (note === currentNote) key.classList.add('piano-key--active');
    key.textContent = note;
    key.addEventListener('click', (e) => {
      e.stopPropagation();
      setPadStepNote(instrumentId, stepIndex, note);
      closeNoteSelector();
    });
    container.appendChild(key);
  }

  for (const name of BLACK_NOTES) {
    const note = `${name}${octave}`;
    const key = document.createElement('button');
    key.className = 'piano-key piano-key--black';
    if (note === currentNote) key.classList.add('piano-key--active');
    key.textContent = note;
    const whiteIndex = BLACK_OFFSETS[name];
    const leftPos = (whiteIndex + 1) * WHITE_W - 10;
    key.style.left = `${leftPos}px`;
    key.addEventListener('click', (e) => {
      e.stopPropagation();
      setPadStepNote(instrumentId, stepIndex, note);
      closeNoteSelector();
    });
    container.appendChild(key);
  }

  return container;
}

function setPadStepNote(instrumentId, stepIndex, note) {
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

function setStepChord(instrumentId, stepIndex, chord) {
  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      steps[stepIndex] = { ...steps[stepIndex], chord };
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

  gridEl.appendChild(selector);
  activeNoteSelector = selector;
}

function closeNoteSelector() {
  if (activeNoteSelector) {
    activeNoteSelector.remove();
    activeNoteSelector = null;
  }
}

// ── Right-click / long-press handler ──

function handleStepRightClick(instrumentId, stepIndex, isBass, isPad) {
  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);
  const step = inst.steps[stepIndex];
  if (step.active) {
    openStepEditor(instrumentId, stepIndex, isBass, isPad);
  } else {
    // Activate the step on right-click if inactive
    if (isPad) {
      handlePadStepClick(instrumentId, stepIndex, { shiftKey: false });
    } else if (isBass) {
      handleBassStepClick(instrumentId, stepIndex, { shiftKey: false });
    } else {
      handleStepClick(instrumentId, stepIndex, { shiftKey: false });
    }
  }
}

// ── Unified step editor popup (right-click / long-press) ──

function openStepEditor(instrumentId, stepIndex, isBass, isPad) {
  closeNoteSelector();

  const btn = stepButtons[`${instrumentId}-${stepIndex}`];
  if (!btn) return;

  const pattern = getCurrentPattern();
  const inst = pattern.instruments.find(i => i.id === instrumentId);
  const step = inst.steps[stepIndex];

  const editor = document.createElement('div');
  editor.className = 'step-editor';

  // Position relative to the step button
  const btnRect = btn.getBoundingClientRect();
  const gridRect = gridEl.getBoundingClientRect();
  editor.style.left = `${btnRect.left - gridRect.left}px`;
  editor.style.bottom = `${gridRect.bottom - btnRect.top + 4}px`;

  // ── Velocity row ──
  const velRow = document.createElement('div');
  velRow.className = 'step-editor-row';
  const velLabel = document.createElement('span');
  velLabel.className = 'step-editor-label';
  velLabel.textContent = 'VEL';
  velRow.appendChild(velLabel);

  const velBtns = document.createElement('div');
  velBtns.className = 'step-editor-buttons';
  const velNames = ['Soft', 'Med', 'Hard'];
  for (let v = 0; v < 3; v++) {
    const vb = document.createElement('button');
    vb.className = 'step-editor-btn';
    if (step.velocity === v) vb.classList.add('step-editor-btn--active');
    vb.textContent = velNames[v];
    vb.addEventListener('click', (e) => {
      e.stopPropagation();
      updateStepField(instrumentId, stepIndex, 'velocity', v);
      velBtns.querySelectorAll('.step-editor-btn').forEach(b => b.classList.remove('step-editor-btn--active'));
      vb.classList.add('step-editor-btn--active');
    });
    velBtns.appendChild(vb);
  }
  velRow.appendChild(velBtns);
  editor.appendChild(velRow);

  // ── Probability row ──
  const probRow = document.createElement('div');
  probRow.className = 'step-editor-row';
  const probLabel = document.createElement('span');
  probLabel.className = 'step-editor-label';
  probLabel.textContent = 'PROB';
  probRow.appendChild(probLabel);

  const probControl = document.createElement('div');
  probControl.className = 'step-editor-slider-group';
  const probSlider = document.createElement('input');
  probSlider.type = 'range';
  probSlider.className = 'step-editor-slider';
  probSlider.min = '0';
  probSlider.max = '100';
  probSlider.value = String(Math.round((step.probability ?? 1.0) * 100));
  const probValue = document.createElement('span');
  probValue.className = 'step-editor-value';
  probValue.textContent = `${probSlider.value}%`;
  probSlider.addEventListener('input', (e) => {
    e.stopPropagation();
    const val = Number(probSlider.value) / 100;
    probValue.textContent = `${probSlider.value}%`;
    updateStepField(instrumentId, stepIndex, 'probability', val);
  });
  probControl.append(probSlider, probValue);
  probRow.appendChild(probControl);
  editor.appendChild(probRow);

  // ── Ratchet row ──
  const ratchetRow = document.createElement('div');
  ratchetRow.className = 'step-editor-row';
  const ratchetLabel = document.createElement('span');
  ratchetLabel.className = 'step-editor-label';
  ratchetLabel.textContent = 'RATCH';
  ratchetRow.appendChild(ratchetLabel);

  const ratchetBtns = document.createElement('div');
  ratchetBtns.className = 'step-editor-buttons';
  for (let r = 1; r <= 4; r++) {
    const rb = document.createElement('button');
    rb.className = 'step-editor-btn';
    if ((step.ratchet || 1) === r) rb.classList.add('step-editor-btn--active');
    rb.textContent = `${r}×`;
    rb.addEventListener('click', (e) => {
      e.stopPropagation();
      updateStepField(instrumentId, stepIndex, 'ratchet', r);
      ratchetBtns.querySelectorAll('.step-editor-btn').forEach(b => b.classList.remove('step-editor-btn--active'));
      rb.classList.add('step-editor-btn--active');
    });
    ratchetBtns.appendChild(rb);
  }
  ratchetRow.appendChild(ratchetBtns);
  editor.appendChild(ratchetRow);

  // ── Bass: piano keyboard ──
  if (isBass) {
    const currentNote = step.note || 'C2';
    for (const oct of [2, 3]) {
      editor.appendChild(buildOctaveKeys(oct, currentNote, instrumentId, stepIndex));
    }
  }

  // ── Pad: piano keyboard + chord selector ──
  if (isPad) {
    const currentNote = step.note || 'C3';
    const currentChord = step.chord || 'maj';
    for (const oct of [3, 4, 5]) {
      editor.appendChild(buildPadOctaveKeys(oct, currentNote, instrumentId, stepIndex));
    }
    // Chord type buttons
    const chordRow = document.createElement('div');
    chordRow.className = 'chord-type-row';
    for (const chordType of CHORD_ORDER) {
      const chordBtn = document.createElement('button');
      chordBtn.className = 'chord-type-btn';
      if (chordType === currentChord) chordBtn.classList.add('chord-type-btn--active');
      chordBtn.textContent = chordType;
      chordBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setStepChord(instrumentId, stepIndex, chordType);
        chordRow.querySelectorAll('.chord-type-btn').forEach(b => b.classList.remove('chord-type-btn--active'));
        chordBtn.classList.add('chord-type-btn--active');
      });
      chordRow.appendChild(chordBtn);
    }
    editor.appendChild(chordRow);
  }

  // ── Delete button ──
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
  editor.appendChild(delBtn);

  gridEl.appendChild(editor);
  activeNoteSelector = editor;
}

function updateStepField(instrumentId, stepIndex, field, value) {
  updateCurrentPattern(pattern => {
    const instruments = pattern.instruments.map(inst => {
      if (inst.id !== instrumentId) return inst;
      const steps = [...inst.steps];
      steps[stepIndex] = { ...steps[stepIndex], [field]: value };
      return { ...inst, steps };
    });
    return { ...pattern, instruments };
  });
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
    const isPad = inst.id === 'pad-synth';
    for (let s = 0; s < 16; s++) {
      const btn = stepButtons[`${inst.id}-${s}`];
      if (!btn) continue;
      const step = inst.steps[s];

      btn.classList.toggle('step--active', step.active);
      btn.classList.toggle('step--vel-0', step.active && step.velocity === 0);
      btn.classList.toggle('step--vel-1', step.active && step.velocity === 1);
      btn.classList.toggle('step--vel-2', step.active && step.velocity === 2);

      // Probability + ratchet visual indicators
      const prob = step.probability ?? 1.0;
      btn.classList.toggle('step--prob', step.active && prob < 1);
      btn.classList.toggle('step--ratchet-2', step.active && step.ratchet === 2);
      btn.classList.toggle('step--ratchet-3', step.active && step.ratchet === 3);
      btn.classList.toggle('step--ratchet-4', step.active && step.ratchet === 4);

      // Show note name on bass steps
      if (isBass) {
        btn.textContent = step.active ? (step.note || 'C2') : '';
      }
      // Show note + chord on pad steps
      if (isPad) {
        if (step.active) {
          btn.innerHTML = `<span class="step-note">${step.note || 'C3'}</span><span class="step-chord">${step.chord || 'maj'}</span>`;
        } else {
          btn.textContent = '';
        }
      }
    }
  }
}
