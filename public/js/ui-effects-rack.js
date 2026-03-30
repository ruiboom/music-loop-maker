// Effects rack UI — expandable panel per mixer channel

import { getEffectChain, addEffect, removeEffect, updateEffectParams, toggleEffectBypass } from './effects-rack.js';
import { FX_MODULES, getModuleByType } from './effects/fx-registry.js';
import { resampleChannel } from './resample.js';

let mixerContainer = null;
let openInstrumentId = null;

export function initEffectsRackUI(container) {
  mixerContainer = container;
}

// Format a param value with its unit for display
function formatValue(value, def) {
  if (def.unit === '%') return `${Math.round(value)}%`;
  if (def.unit === 'ms') return `${Math.round(value)}ms`;
  if (def.unit === 's') return `${value.toFixed(1)}s`;
  if (def.unit === 'dB') return `${Math.round(value)}dB`;
  if (def.unit === ':1') return `${value.toFixed(1)}:1`;
  return String(value);
}

// Render a single effect card
function renderEffectCard(instrumentId, module, position) {
  const card = document.createElement('div');
  card.className = 'fx-card';

  // Header: label + bypass + remove
  const header = document.createElement('div');
  header.className = 'fx-card-header';

  const label = document.createElement('span');
  label.className = 'fx-card-label';
  const reg = getModuleByType(module.type);
  label.textContent = reg ? reg.label : module.type;

  const bypassBtn = document.createElement('button');
  bypassBtn.className = 'fx-card-bypass' + (module.bypassed ? ' fx-card-bypass--active' : '');
  bypassBtn.textContent = 'BYP';
  bypassBtn.title = 'Bypass';
  bypassBtn.addEventListener('click', () => {
    toggleEffectBypass(instrumentId, position);
    refreshPanel(instrumentId);
  });

  const removeBtn = document.createElement('button');
  removeBtn.className = 'fx-card-remove';
  removeBtn.textContent = '\u00d7';
  removeBtn.title = 'Remove';
  removeBtn.addEventListener('click', () => {
    removeEffect(instrumentId, position);
    refreshPanel(instrumentId);
    updateFxBtnState(instrumentId);
  });

  header.append(label, bypassBtn, removeBtn);
  card.appendChild(header);

  // Parameter controls
  const params = module.getParams();
  if (module.paramDefs && module.paramDefs.length > 0) {
    const paramsContainer = document.createElement('div');
    paramsContainer.className = 'fx-card-params';

    for (const def of module.paramDefs) {
      const group = document.createElement('div');
      group.className = 'fx-param-group';

      const paramLabel = document.createElement('span');
      paramLabel.className = 'fx-param-label';
      paramLabel.textContent = def.label;

      if (def.type === 'select') {
        // Dropdown select for discrete options (e.g. beat divisions)
        const select = document.createElement('select');
        select.className = 'fx-param-select';
        for (const opt of def.options) {
          const option = document.createElement('option');
          option.value = opt.value;
          option.textContent = opt.label;
          select.appendChild(option);
        }
        select.value = params[def.name] ?? def.defaultValue;

        select.addEventListener('change', () => {
          const val = parseInt(select.value, 10);
          updateEffectParams(instrumentId, position, { [def.name]: val });
        });

        group.append(paramLabel, select);
      } else {
        // Range slider for continuous params
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.className = 'fx-param-slider';
        slider.min = def.min;
        slider.max = def.max;
        slider.step = def.step;
        slider.value = params[def.name] ?? def.defaultValue;

        const valueDisplay = document.createElement('span');
        valueDisplay.className = 'fx-param-value';
        valueDisplay.textContent = formatValue(parseFloat(slider.value), def);

        slider.addEventListener('input', () => {
          const val = parseFloat(slider.value);
          updateEffectParams(instrumentId, position, { [def.name]: val });
          valueDisplay.textContent = formatValue(val, def);
        });

        group.append(paramLabel, slider, valueDisplay);
      }

      paramsContainer.appendChild(group);
    }

    card.appendChild(paramsContainer);
  }

  return card;
}

// Show the module picker dropdown
function showPicker(instrumentId, anchorBtn) {
  // Close any existing picker
  closePicker();

  const dropdown = document.createElement('div');
  dropdown.className = 'fx-picker-dropdown';

  for (const mod of FX_MODULES) {
    const option = document.createElement('button');
    option.className = 'fx-picker-option';
    option.textContent = mod.label;
    option.addEventListener('click', (e) => {
      e.stopPropagation();
      const added = addEffect(instrumentId, mod.factory);
      if (!added) {
        alert('Bitcrusher is limited to one global instance for performance.');
        closePicker();
        return;
      }
      closePicker();
      refreshPanel(instrumentId);
      updateFxBtnState(instrumentId);
    });
    dropdown.appendChild(option);
  }

  // Position relative to the "+" button
  const panel = document.querySelector(`.effects-rack-panel[data-instrument="${instrumentId}"]`);
  if (panel) {
    panel.appendChild(dropdown);
    // Position near the add button
    const btnRect = anchorBtn.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    dropdown.style.left = `${btnRect.left - panelRect.left}px`;
    dropdown.style.top = `${btnRect.bottom - panelRect.top + 4}px`;
  }

  // Close on outside click (next tick to avoid immediate close)
  setTimeout(() => {
    document.addEventListener('click', closePicker, { once: true });
  }, 0);
}

function closePicker() {
  const existing = document.querySelector('.fx-picker-dropdown');
  if (existing) existing.remove();
}

// Refresh the panel contents for a given instrument
function refreshPanel(instrumentId) {
  const panel = document.querySelector(`.effects-rack-panel[data-instrument="${instrumentId}"]`);
  if (!panel) return;

  // Clear panel contents
  panel.innerHTML = '';

  const chain = getEffectChain(instrumentId);

  if (chain.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'effects-rack-empty';
    empty.textContent = 'No effects loaded';
    panel.appendChild(empty);
  } else {
    for (let i = 0; i < chain.length; i++) {
      panel.appendChild(renderEffectCard(instrumentId, chain[i], i));
    }
  }

  // Add button (always enabled now)
  const addBtn = document.createElement('button');
  addBtn.className = 'effects-rack-add';
  addBtn.textContent = '+';
  addBtn.title = 'Add effect';
  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showPicker(instrumentId, addBtn);
  });
  panel.appendChild(addBtn);

  // Resample button — only for per-channel panels with effects loaded
  if (instrumentId !== 'master' && chain.length > 0) {
    const resampleBtn = document.createElement('button');
    resampleBtn.className = 'effects-rack-resample';
    resampleBtn.textContent = 'RESAMPLE';
    resampleBtn.title = 'Render instrument + effects to a sample, then remove effects';
    resampleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      resampleBtn.disabled = true;
      resampleBtn.textContent = 'Rendering\u2026';
      try {
        await resampleChannel(instrumentId);
        updateMixerSampleButton(instrumentId);
        updateFxBtnState(instrumentId);
        refreshPanel(instrumentId);
      } catch (err) {
        console.error('Resample failed:', err);
        resampleBtn.textContent = 'RESAMPLE';
        resampleBtn.disabled = false;
      }
    });
    panel.appendChild(resampleBtn);
  }
}

// Update the mixer sample button after resampling
function updateMixerSampleButton(instrumentId) {
  if (!mixerContainer) return;
  const row = mixerContainer.querySelector(`.mixer-row[data-instrument="${instrumentId}"]`);
  if (!row) return;
  const sampleBtn = row.querySelector('.mixer-sample-btn');
  if (!sampleBtn) return;
  sampleBtn.textContent = '\u2715';
  sampleBtn.title = 'Revert to synth (resampled)';
}

// Update the FX button visual state on the mixer row or transport
function updateFxBtnState(instrumentId) {
  let fxBtn;
  if (instrumentId === 'master') {
    fxBtn = document.querySelector('.transport-master-fx');
  } else {
    const row = mixerContainer.querySelector(`.mixer-row[data-instrument="${instrumentId}"]`);
    if (!row) return;
    fxBtn = row.querySelector('.fx-btn');
  }
  if (!fxBtn) return;

  const chain = getEffectChain(instrumentId);
  if (chain.length > 0) {
    fxBtn.classList.add('fx-btn--has-effects');
  } else {
    fxBtn.classList.remove('fx-btn--has-effects');
  }
}

// Called from the FX button in ui-mixer.js or ui-transport.js
export function toggleRackPanel(instrumentId) {
  // Find any existing open panel (could be in mixer or after transport)
  const existing = document.querySelector('.effects-rack-panel');

  // Close any open panel
  if (existing) {
    const wasOpen = existing.dataset.instrument === instrumentId;
    existing.remove();
    // Deactivate all FX buttons everywhere
    document.querySelectorAll('.fx-btn--open').forEach(btn => btn.classList.remove('fx-btn--open'));
    openInstrumentId = null;
    if (wasOpen) return; // Toggle off
  }

  const panel = document.createElement('div');
  panel.className = 'effects-rack-panel';
  panel.dataset.instrument = instrumentId;

  if (instrumentId === 'master') {
    // Insert after the transport container
    const transport = document.getElementById('transport-container');
    if (!transport) return;
    transport.after(panel);

    // Activate the FX button in the transport bar
    const fxBtn = transport.querySelector('.transport-master-fx');
    if (fxBtn) fxBtn.classList.add('fx-btn--open');
  } else {
    // Insert after the mixer row
    const row = mixerContainer.querySelector(`.mixer-row[data-instrument="${instrumentId}"]`);
    if (!row) return;
    row.after(panel);

    // Activate the FX button on the mixer row
    const fxBtn = row.querySelector('.fx-btn');
    if (fxBtn) fxBtn.classList.add('fx-btn--open');
  }

  openInstrumentId = instrumentId;

  // Build panel contents
  refreshPanel(instrumentId);
}

export function isRackOpen(instrumentId) {
  return openInstrumentId === instrumentId;
}
