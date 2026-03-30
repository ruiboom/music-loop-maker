// Synth editor modal UI

import { getState, setState, subscribe } from './state.js';
import { SYNTH_PRESETS, getPresetByName } from './synth-presets.js';
import {
  createSection, createToggleGroup, createSlider,
  syncControlsFromState, formatTime, formatFreq,
  createAdsrVisual, drawAdsr,
} from './ui-synth-shared.js';

const STATE_KEY = 'synthParams';

let overlayEl = null;
const controlRefs = {};
const toggleRefs = {};
let presetSelect = null;
let adsrAmpSvg = null;
let adsrFilterSvg = null;

// ── Public API ──

export function initSynthEditor() {
  overlayEl = document.createElement('div');
  overlayEl.className = 'synth-editor-overlay';
  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) closeSynthEditor();
  });

  const modal = buildModal();
  overlayEl.appendChild(modal);
  document.body.appendChild(overlayEl);

  // Keyboard close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlayEl.classList.contains('synth-editor-overlay--open')) {
      closeSynthEditor();
      e.stopPropagation();
    }
  });

  // Reactive state sync
  subscribe((state) => {
    if (!overlayEl.classList.contains('synth-editor-overlay--open')) return;
    syncControls(state.synthParams);
  });
}

export function openSynthEditor() {
  if (!overlayEl) return;
  syncControls(getState().synthParams);
  overlayEl.classList.add('synth-editor-overlay--open');
}

export function closeSynthEditor() {
  if (!overlayEl) return;
  overlayEl.classList.remove('synth-editor-overlay--open');
}

// ── Build Modal ──

function buildModal() {
  const modal = document.createElement('div');
  modal.className = 'synth-editor-modal';

  // Header
  const header = document.createElement('div');
  header.className = 'synth-editor-header';

  const title = document.createElement('div');
  title.className = 'synth-editor-title';
  title.textContent = 'Bass Synth';

  presetSelect = document.createElement('select');
  presetSelect.className = 'synth-preset-select';
  for (const preset of SYNTH_PRESETS) {
    const opt = document.createElement('option');
    opt.value = preset.name;
    opt.textContent = preset.label;
    presetSelect.appendChild(opt);
  }
  presetSelect.addEventListener('change', () => {
    const preset = getPresetByName(presetSelect.value);
    if (preset) {
      setState({ synthParams: { ...preset.params, preset: preset.name } });
    }
  });

  const closeBtn = document.createElement('button');
  closeBtn.className = 'synth-editor-close';
  closeBtn.textContent = '\u00d7';
  closeBtn.addEventListener('click', closeSynthEditor);

  header.append(title, presetSelect, closeBtn);

  // Body
  const body = document.createElement('div');
  body.className = 'synth-editor-body';

  body.appendChild(buildOscSection());
  body.appendChild(buildAmpEnvSection());
  body.appendChild(buildFilterSection());
  body.appendChild(buildFilterEnvSection());
  body.appendChild(buildLfoSection());
  body.appendChild(buildGlideSection());

  modal.append(header, body);
  return modal;
}

// ── Section Builders ──

function buildOscSection() {
  const section = createSection('Oscillator');

  const waveforms = [
    { value: 'sawtooth', label: 'SAW' },
    { value: 'square', label: 'SQR' },
    { value: 'triangle', label: 'TRI' },
    { value: 'sine', label: 'SIN' },
  ];
  section.appendChild(createToggleGroup('waveform', waveforms, STATE_KEY, toggleRefs));
  section.appendChild(createSlider('unisonVoices', 'Voices', 1, 5, 1, '', (v) => String(Math.round(v)), false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('unisonSpread', 'Spread', 0, 100, 1, 'ct', null, false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildAmpEnvSection() {
  const section = createSection('Amp Envelope');

  adsrAmpSvg = createAdsrVisual('amp');
  section.appendChild(adsrAmpSvg);

  section.appendChild(createSlider('ampAttack', 'Attack', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('ampDecay', 'Decay', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('ampSustain', 'Sustain', 0.0, 1.0, 0.01, '', (v) => Math.round(v * 100) + '%', false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('ampRelease', 'Release', 0.01, 3.0, 0.01, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildFilterSection() {
  const section = createSection('Filter');

  const types = [
    { value: 'lowpass', label: 'LP' },
    { value: 'highpass', label: 'HP' },
    { value: 'bandpass', label: 'BP' },
  ];
  section.appendChild(createToggleGroup('filterType', types, STATE_KEY, toggleRefs));
  section.appendChild(createSlider('filterCutoff', 'Cutoff', 20, 20000, 1, 'Hz', formatFreq, true, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterResonance', 'Reso', 0, 30, 0.1, '', null, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterEnvAmount', 'EnvAmt', -12000, 12000, 100, 'ct', (v) => (v > 0 ? '+' : '') + Math.round(v), false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildFilterEnvSection() {
  const section = createSection('Filter Envelope');

  adsrFilterSvg = createAdsrVisual('filter');
  section.appendChild(adsrFilterSvg);

  section.appendChild(createSlider('filterAttack', 'Attack', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterDecay', 'Decay', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterSustain', 'Sustain', 0.0, 1.0, 0.01, '', (v) => Math.round(v * 100) + '%', false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterRelease', 'Release', 0.01, 3.0, 0.01, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildLfoSection() {
  const section = createSection('LFO');

  const targets = [
    { value: 'filter', label: 'FILT' },
    { value: 'pitch', label: 'PITCH' },
    { value: 'amplitude', label: 'AMP' },
  ];
  section.appendChild(createToggleGroup('lfoTarget', targets, STATE_KEY, toggleRefs));
  section.appendChild(createSlider('lfoRate', 'Rate', 0.1, 30, 0.1, 'Hz', (v) => Number(v).toFixed(1), false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('lfoDepth', 'Depth', 0, 100, 1, '%', null, false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildGlideSection() {
  const section = createSection('Glide');
  section.appendChild(createSlider('glideTime', 'Time', 0, 500, 1, 'ms', null, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  return section;
}

// ── ADSR Visual Update ──

function syncControls(params) {
  syncControlsFromState(params, controlRefs, toggleRefs, presetSelect, () => {
    updateAdsrVisuals();
  });
}

function updateAdsrVisuals() {
  const p = getState().synthParams;
  if (adsrAmpSvg) drawAdsr(adsrAmpSvg, p.ampAttack, p.ampDecay, p.ampSustain, p.ampRelease);
  if (adsrFilterSvg) drawAdsr(adsrFilterSvg, p.filterAttack, p.filterDecay, p.filterSustain, p.filterRelease);
}
