// Pad synth editor modal UI

import { getState, setState, subscribe } from './state.js';
import { PAD_PRESETS, getPadPresetByName } from './pad-presets.js';
import {
  createSection, createToggleGroup, createSlider,
  syncControlsFromState, formatTime, formatFreq,
  createAdsrVisual, drawAdsr,
} from './ui-synth-shared.js';

const STATE_KEY = 'padSynthParams';

let overlayEl = null;
const controlRefs = {};
const toggleRefs = {};
let presetSelect = null;
let adsrAmpSvg = null;
let adsrFilterSvg = null;
let arpSectionBody = null;

// ── Public API ──

export function initPadEditor() {
  overlayEl = document.createElement('div');
  overlayEl.className = 'pad-editor-overlay';
  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) closePadEditor();
  });

  const modal = buildModal();
  overlayEl.appendChild(modal);
  document.body.appendChild(overlayEl);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlayEl.classList.contains('pad-editor-overlay--open')) {
      closePadEditor();
      e.stopPropagation();
    }
  });

  subscribe((state) => {
    if (!overlayEl.classList.contains('pad-editor-overlay--open')) return;
    syncControls(state.padSynthParams);
  });
}

export function openPadEditor() {
  if (!overlayEl) return;
  syncControls(getState().padSynthParams);
  overlayEl.classList.add('pad-editor-overlay--open');
}

export function closePadEditor() {
  if (!overlayEl) return;
  overlayEl.classList.remove('pad-editor-overlay--open');
}

// ── Build Modal ──

function buildModal() {
  const modal = document.createElement('div');
  modal.className = 'pad-editor-modal';

  // Header
  const header = document.createElement('div');
  header.className = 'pad-editor-header';

  const title = document.createElement('div');
  title.className = 'pad-editor-title';
  title.textContent = 'Pad Synth';

  presetSelect = document.createElement('select');
  presetSelect.className = 'synth-preset-select';
  for (const preset of PAD_PRESETS) {
    const opt = document.createElement('option');
    opt.value = preset.name;
    opt.textContent = preset.label;
    presetSelect.appendChild(opt);
  }
  presetSelect.addEventListener('change', () => {
    const preset = getPadPresetByName(presetSelect.value);
    if (preset) {
      setState({ padSynthParams: { ...preset.params, preset: preset.name } });
    }
  });

  const closeBtn = document.createElement('button');
  closeBtn.className = 'synth-editor-close';
  closeBtn.textContent = '\u00d7';
  closeBtn.addEventListener('click', closePadEditor);

  header.append(title, presetSelect, closeBtn);

  // Body
  const body = document.createElement('div');
  body.className = 'synth-editor-body';

  body.appendChild(buildOscSection());
  body.appendChild(buildAmpEnvSection());
  body.appendChild(buildFilterSection());
  body.appendChild(buildFilterEnvSection());
  body.appendChild(buildLfoSection());
  body.appendChild(buildArpSection());

  modal.append(header, body);
  return modal;
}

// ── Section Builders ──

function buildOscSection() {
  const section = createSection('Oscillator', 'pad-section-title');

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
  const section = createSection('Amp Envelope', 'pad-section-title');

  adsrAmpSvg = createAdsrVisual('amp');
  section.appendChild(adsrAmpSvg);

  section.appendChild(createSlider('ampAttack', 'Attack', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('ampDecay', 'Decay', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('ampSustain', 'Sustain', 0.0, 1.0, 0.01, '', (v) => Math.round(v * 100) + '%', false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('ampRelease', 'Release', 0.01, 3.0, 0.01, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildFilterSection() {
  const section = createSection('Filter', 'pad-section-title');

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
  const section = createSection('Filter Envelope', 'pad-section-title');

  adsrFilterSvg = createAdsrVisual('filter');
  section.appendChild(adsrFilterSvg);

  section.appendChild(createSlider('filterAttack', 'Attack', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterDecay', 'Decay', 0.001, 2.0, 0.001, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterSustain', 'Sustain', 0.0, 1.0, 0.01, '', (v) => Math.round(v * 100) + '%', false, STATE_KEY, controlRefs, updateAdsrVisuals));
  section.appendChild(createSlider('filterRelease', 'Release', 0.01, 3.0, 0.01, 's', formatTime, false, STATE_KEY, controlRefs, updateAdsrVisuals));

  return section;
}

function buildLfoSection() {
  const section = createSection('LFO', 'pad-section-title');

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

function buildArpSection() {
  const section = createSection('Arpeggiator', 'pad-section-title');

  // Enable toggle button (custom — not a standard toggle group)
  const enableGroup = document.createElement('div');
  enableGroup.className = 'synth-toggle-group';

  const enableBtn = document.createElement('button');
  enableBtn.className = 'synth-toggle-btn';
  enableBtn.textContent = 'ARP';
  enableBtn.dataset.value = 'arpToggle';
  enableBtn.addEventListener('click', () => {
    const p = getState().padSynthParams;
    setState({ padSynthParams: { ...p, arpEnabled: !p.arpEnabled, preset: '' } });
  });
  enableGroup.appendChild(enableBtn);
  toggleRefs['arpEnabled'] = [enableBtn];
  section.appendChild(enableGroup);

  // Arp body (dims when disabled)
  arpSectionBody = document.createElement('div');
  arpSectionBody.className = 'pad-arp-body';

  const rates = [
    { value: '1/4', label: '1/4' },
    { value: '1/8', label: '1/8' },
    { value: '1/16', label: '1/16' },
    { value: '1/8T', label: '1/8T' },
  ];
  arpSectionBody.appendChild(createToggleGroup('arpRate', rates, STATE_KEY, toggleRefs));

  const patterns = [
    { value: 'up', label: 'UP' },
    { value: 'down', label: 'DOWN' },
    { value: 'updown', label: 'U/D' },
    { value: 'random', label: 'RND' },
  ];
  arpSectionBody.appendChild(createToggleGroup('arpPattern', patterns, STATE_KEY, toggleRefs));

  arpSectionBody.appendChild(createSlider('arpOctaves', 'Octaves', 1, 3, 1, '', (v) => String(Math.round(v)), false, STATE_KEY, controlRefs, updateAdsrVisuals));

  section.appendChild(arpSectionBody);
  return section;
}

// ── Sync & ADSR Visuals ──

function syncControls(params) {
  syncControlsFromState(params, controlRefs, toggleRefs, presetSelect, (p) => {
    // Handle special arpEnabled toggle (not a standard value toggle)
    const arpBtns = toggleRefs['arpEnabled'];
    if (arpBtns) {
      arpBtns[0].classList.toggle('synth-toggle-btn--active', p.arpEnabled);
    }

    // Arp body dim state
    if (arpSectionBody) {
      arpSectionBody.classList.toggle('pad-arp-body--disabled', !p.arpEnabled);
    }

    updateAdsrVisuals();
  });
}

function updateAdsrVisuals() {
  const p = getState().padSynthParams;
  if (adsrAmpSvg) drawAdsr(adsrAmpSvg, p.ampAttack, p.ampDecay, p.ampSustain, p.ampRelease);
  if (adsrFilterSvg) drawAdsr(adsrFilterSvg, p.filterAttack, p.filterDecay, p.filterSustain, p.filterRelease);
}
