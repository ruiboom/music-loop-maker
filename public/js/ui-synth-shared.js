// Shared UI helpers for bass synth editor and pad synth editor

import { getState, setState } from './state.js';

export function formatValue(val, unit, formatter) {
  if (formatter) return formatter(val);
  const rounded = Math.round(val * 100) / 100;
  return unit ? `${rounded}${unit}` : String(rounded);
}

export function formatTime(val) {
  if (val < 0.01) return (val * 1000).toFixed(1) + 'ms';
  if (val < 1) return (val * 1000).toFixed(0) + 'ms';
  return Number(val).toFixed(2) + 's';
}

export function formatFreq(val) {
  if (val >= 1000) return (val / 1000).toFixed(1) + 'kHz';
  return Math.round(val) + 'Hz';
}

export function createSection(title, extraClass) {
  const section = document.createElement('div');
  section.className = 'synth-section';
  const titleEl = document.createElement('div');
  titleEl.className = 'synth-section-title' + (extraClass ? ` ${extraClass}` : '');
  titleEl.textContent = title;
  section.appendChild(titleEl);
  return section;
}

/**
 * @param {string} stateKey - 'synthParams' or 'padSynthParams'
 * @param {object} toggleRefs - mutable ref object to store toggle button arrays
 */
export function createToggleGroup(paramKey, options, stateKey, toggleRefs) {
  const group = document.createElement('div');
  group.className = 'synth-toggle-group';

  const buttons = [];
  for (const opt of options) {
    const btn = document.createElement('button');
    btn.className = 'synth-toggle-btn';
    btn.textContent = opt.label;
    btn.dataset.value = opt.value;
    btn.addEventListener('click', () => {
      const p = getState()[stateKey];
      setState({ [stateKey]: { ...p, [paramKey]: opt.value, preset: '' } });
    });
    group.appendChild(btn);
    buttons.push(btn);
  }

  toggleRefs[paramKey] = buttons;
  return group;
}

/**
 * @param {string} stateKey - 'synthParams' or 'padSynthParams'
 * @param {object} controlRefs - mutable ref object to store slider refs
 * @param {function} onInput - optional callback after state update (e.g., updateAdsrVisuals)
 */
export function createSlider(paramKey, label, min, max, step, unit, formatter, logScale, stateKey, controlRefs, onInput) {
  const group = document.createElement('div');
  group.className = 'synth-param-group';

  const labelEl = document.createElement('span');
  labelEl.className = 'synth-param-label';
  labelEl.textContent = label;

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'synth-param-slider';

  if (logScale) {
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
    const p = getState()[stateKey];
    setState({ [stateKey]: { ...p, [paramKey]: val, preset: '' } });
    valueEl.textContent = formatValue(val, unit, formatter);
    if (onInput) onInput();
  });

  group.append(labelEl, input, valueEl);

  controlRefs[paramKey] = { input, valueEl, min, max, unit, formatter, logScale };
  return group;
}

export function syncControlsFromState(params, controlRefs, toggleRefs, presetSelect, onSync) {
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

  if (onSync) onSync(params);
}

export function createAdsrVisual(type) {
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

export function drawAdsr(svg, a, d, s, r) {
  const W = 200, H = 40, pad = 2;
  const usableW = W - pad * 2;
  const usableH = H - pad * 2;

  const totalTime = a + d + 0.3 + r;
  const ax = pad + (a / totalTime) * usableW;
  const dx = ax + (d / totalTime) * usableW;
  const sx = dx + (0.3 / totalTime) * usableW;
  const rx = sx + (r / totalTime) * usableW;

  const top = pad;
  const bottom = H - pad;
  const sustainY = top + (1 - s) * usableH;

  const pathData = `M${pad},${bottom} L${ax},${top} L${dx},${sustainY} L${sx},${sustainY} L${rx},${bottom}`;

  const paths = svg.querySelectorAll('path');
  paths[0].setAttribute('d', pathData + ` L${pad},${bottom} Z`);
  paths[1].setAttribute('d', pathData);
}
