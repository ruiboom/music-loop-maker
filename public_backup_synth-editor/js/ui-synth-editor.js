// Synth editor modal UI

import { getState, setState, subscribe } from './state.js';
import { SYNTH_PRESETS, getPresetByName } from './synth-presets.js';

let overlayEl = null;
let controlRefs = {};  // keyed by param name → { input, valueEl }
let toggleRefs = {};   // keyed by param name → array of button elements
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
    syncControlsFromState(state.synthParams);
  });
}

export function openSynthEditor() {
  if (!overlayEl) return;
  syncControlsFromState(getState().synthParams);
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
  closeBtn.textContent = '×';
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

  // Waveform toggle
  const waveforms = [
    { value: 'sawtooth', label: 'SAW' },
    { value: 'square', label: 'SQR' },
    { value: 'triangle', label: 'TRI' },
    { value: 'sine', label: 'SIN' },
  ];
  section.appendChild(createToggleGroup('waveform', waveforms));

  // Unison voices
  section.appendChild(createSlider('unisonVoices', 'Voices', 1, 5, 1, '', (v) => String(Math.round(v))));

  // Unison spread
  section.appendChild(createSlider('unisonSpread', 'Spread', 0, 100, 1, 'ct'));

  return section;
}

function buildAmpEnvSection() {
  const section = createSection('Amp Envelope');

  // ADSR visual
  adsrAmpSvg = createAdsrVisual('amp');
  section.appendChild(adsrAmpSvg);

  section.appendChild(createSlider('ampAttack', 'Attack', 0.001, 2.0, 0.001, 's', formatTime));
  section.appendChild(createSlider('ampDecay', 'Decay', 0.001, 2.0, 0.001, 's', formatTime));
  section.appendChild(createSlider('ampSustain', 'Sustain', 0.0, 1.0, 0.01, '', (v) => Math.round(v * 100) + '%'));
  section.appendChild(createSlider('ampRelease', 'Release', 0.01, 3.0, 0.01, 's', formatTime));

  return section;
}

function buildFilterSection() {
  const section = createSection('Filter');

  // Filter type toggle
  const types = [
    { value: 'lowpass', label: 'LP' },
    { value: 'highpass', label: 'HP' },
    { value: 'bandpass', label: 'BP' },
  ];
  section.appendChild(createToggleGroup('filterType', types));

  section.appendChild(createSlider('filterCutoff', 'Cutoff', 20, 20000, 1, 'Hz', formatFreq, true));
  section.appendChild(createSlider('filterResonance', 'Reso', 0, 30, 0.1, ''));
  section.appendChild(createSlider('filterEnvAmount', 'EnvAmt', -12000, 12000, 100, 'ct', (v) => (v > 0 ? '+' : '') + Math.round(v)));

  return section;
}

function buildFilterEnvSection() {
  const section = createSection('Filter Envelope');

  adsrFilterSvg = createAdsrVisual('filter');
  section.appendChild(adsrFilterSvg);

  section.appendChild(createSlider('filterAttack', 'Attack', 0.001, 2.0, 0.001, 's', formatTime));
  section.appendChild(createSlider('filterDecay', 'Decay', 0.001, 2.0, 0.001, 's', formatTime));
  section.appendChild(createSlider('filterSustain', 'Sustain', 0.0, 1.0, 0.01, '', (v) => Math.round(v * 100) + '%'));
  section.appendChild(createSlider('filterRelease', 'Release', 0.01, 3.0, 0.01, 's', formatTime));

  return section;
}

function buildLfoSection() {
  const section = createSection('LFO');

  // Target toggle
  const targets = [
    { value: 'filter', label: 'FILT' },
    { value: 'pitch', label: 'PITCH' },
    { value: 'amplitude', label: 'AMP' },
  ];
  section.appendChild(createToggleGroup('lfoTarget', targets));

  section.appendChild(createSlider('lfoRate', 'Rate', 0.1, 30, 0.1, 'Hz', (v) => Number(v).toFixed(1)));
  section.appendChild(createSlider('lfoDepth', 'Depth', 0, 100, 1, '%'));

  return section;
}

function buildGlideSection() {
  const section = createSection('Glide');
  section.appendChild(createSlider('glideTime', 'Time', 0, 500, 1, 'ms'));
  return section;
}

// ── Helpers ──

function createSection(title) {
  const section = document.createElement('div');
  section.className = 'synth-section';
  const titleEl = document.createElement('div');
  titleEl.className = 'synth-section-title';
  titleEl.textContent = title;
  section.appendChild(titleEl);
  return section;
}

function createToggleGroup(paramKey, options) {
  const group = document.createElement('div');
  group.className = 'synth-toggle-group';

  const buttons = [];
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.className = 'synth-toggle-btn';
    btn.textContent = opt.label;
    btn.dataset.value = opt.value;
    btn.addEventListener('click', () => {
      const p = getState().synthParams;
      setState({ synthParams: { ...p, [paramKey]: opt.value, preset: '' } });
    });
    group.appendChild(btn);
    buttons.push(btn);
  }

  toggleRefs[paramKey] = buttons;
  return group;
}

function createSlider(paramKey, label, min, max, step, unit, formatter, logScale) {
  const group = document.createElement('div');
  group.className = 'synth-param-group';

  const labelEl = document.createElement('span');
  labelEl.className = 'synth-param-label';
  labelEl.textContent = label;

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'synth-param-slider';

  if (logScale) {
    // Log scale: map slider 0-1000 to min-max logarithmically
    input.min = 0;
    input.max = 1000;
    input.step = 1;
  } else {
    input.min = min;
    input.max = max;
    input.step = step;
  }

  const valueEl = document.createElement('span');
  valueEl.className = 'synth-param-value';

  input.addEventListener('input', () => {
    let val;
    if (logScale) {
      const t = parseFloat(input.value) / 1000;
      val = min * Math.pow(max / min, t);
    } else {
      val = parseFloat(input.value);
    }
    const p = getState().synthParams;
    setState({ synthParams: { ...p, [paramKey]: val, preset: '' } });
    valueEl.textContent = formatValue(val, unit, formatter);
    updateAdsrVisuals();
  });

  group.append(labelEl, input, valueEl);

  controlRefs[paramKey] = { input, valueEl, min, max, unit, formatter, logScale };
  return group;
}

function syncControlsFromState(params) {
  // Sync sliders
  for (const [key, ref] of Object.entries(controlRefs)) {
    const val = params[key];
    if (val === undefined) continue;

    if (ref.logScale) {
      const t = Math.log(val / ref.min) / Math.log(ref.max / ref.min);
      ref.input.value = Math.round(t * 1000);
    } else {
      ref.input.value = val;
    }
    ref.valueEl.textContent = formatValue(val, ref.unit, ref.formatter);
  }

  // Sync toggle groups
  for (const [key, buttons] of Object.entries(toggleRefs)) {
    const val = params[key];
    for (const btn of buttons) {
      btn.classList.toggle('synth-toggle-btn--active', btn.dataset.value === String(val));
    }
  }

  // Sync preset select
  if (presetSelect) {
    presetSelect.value = params.preset || '';
  }

  updateAdsrVisuals();
}

function formatValue(val, unit, formatter) {
  if (formatter) return formatter(val);
  const rounded = Math.round(val * 100) / 100;
  return unit ? `${rounded}${unit}` : String(rounded);
}

function formatTime(val) {
  if (val < 0.01) return (val * 1000).toFixed(1) + 'ms';
  if (val < 1) return (val * 1000).toFixed(0) + 'ms';
  return Number(val).toFixed(2) + 's';
}

function formatFreq(val) {
  if (val >= 1000) return (val / 1000).toFixed(1) + 'kHz';
  return Math.round(val) + 'Hz';
}

// ── ADSR Visual ──

function createAdsrVisual(type) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `synth-adsr-visual synth-adsr-visual--${type}`);
  svg.setAttribute('viewBox', '0 0 200 40');
  svg.setAttribute('preserveAspectRatio', 'none');

  const fill = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  fill.setAttribute('class', 'adsr-fill');
  const stroke = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.append(fill, stroke);
  return svg;
}

function updateAdsrVisuals() {
  const p = getState().synthParams;
  if (adsrAmpSvg) drawAdsr(adsrAmpSvg, p.ampAttack, p.ampDecay, p.ampSustain, p.ampRelease);
  if (adsrFilterSvg) drawAdsr(adsrFilterSvg, p.filterAttack, p.filterDecay, p.filterSustain, p.filterRelease);
}

function drawAdsr(svg, a, d, s, r) {
  const W = 200, H = 40, pad = 2;
  const usableW = W - pad * 2;
  const usableH = H - pad * 2;

  // Allocate horizontal space: attack, decay, sustain-hold, release
  const totalTime = a + d + 0.3 + r; // 0.3s for sustain hold display
  const ax = pad + (a / totalTime) * usableW;
  const dx = ax + (d / totalTime) * usableW;
  const sx = dx + (0.3 / totalTime) * usableW;
  const rx = sx + (r / totalTime) * usableW;

  const top = pad;
  const bottom = H - pad;
  const sustainY = top + (1 - s) * usableH;

  const d_str = `M${pad},${bottom} L${ax},${top} L${dx},${sustainY} L${sx},${sustainY} L${rx},${bottom}`;

  const paths = svg.querySelectorAll('path');
  paths[0].setAttribute('d', d_str + ` L${pad},${bottom} Z`); // fill
  paths[1].setAttribute('d', d_str); // stroke
}
