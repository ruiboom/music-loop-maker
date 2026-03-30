// Mixer — per-instrument volume, mute, solo, sample loading

import { getState, setState, subscribe, updateCurrentPattern, INSTRUMENT_DEFS } from './state.js';
import { setSample, clearSample, hasSample } from './instruments.js';
import { loadSampleFromFile } from './sample-loader.js';
import { getAudioContext } from './audio-engine.js';
import { toggleRackPanel } from './ui-effects-rack.js';
import { openSynthEditor } from './ui-synth-editor.js';
import { openPadEditor } from './ui-pad-editor.js';
import { getAvailableSets } from './sound-sets.js';

export function initMixer(container) {
  container.classList.add('mixer');
  buildMixer(container);
}

function buildMixer(container) {
  container.innerHTML = '';
  const rowRefs = {};

  for (const def of INSTRUMENT_DEFS) {
    const row = document.createElement('div');
    row.className = 'mixer-row';
    row.dataset.instrument = def.id;

    // Label
    const label = document.createElement('div');
    label.className = 'mixer-label';
    label.textContent = def.name;

    // Volume fader
    const volume = document.createElement('input');
    volume.type = 'range';
    volume.className = 'mixer-volume';
    volume.min = 0;
    volume.max = 100;
    volume.value = 80;
    volume.addEventListener('input', () => {
      updateCurrentPattern(pattern => {
        const instruments = pattern.instruments.map(inst => {
          if (inst.id !== def.id) return inst;
          return { ...inst, volume: parseInt(volume.value) / 100 };
        });
        return { ...pattern, instruments };
      });
    });

    // Mute button
    const muteBtn = document.createElement('button');
    muteBtn.className = 'mixer-btn mixer-btn--mute';
    muteBtn.textContent = 'M';
    muteBtn.addEventListener('click', () => {
      updateCurrentPattern(pattern => {
        const instruments = pattern.instruments.map(inst => {
          if (inst.id !== def.id) return inst;
          return { ...inst, muted: !inst.muted };
        });
        return { ...pattern, instruments };
      });
    });

    // Solo button
    const soloBtn = document.createElement('button');
    soloBtn.className = 'mixer-btn mixer-btn--solo';
    soloBtn.textContent = 'S';
    soloBtn.addEventListener('click', () => {
      updateCurrentPattern(pattern => {
        const instruments = pattern.instruments.map(inst => {
          if (inst.id !== def.id) return inst;
          return { ...inst, soloed: !inst.soloed };
        });
        return { ...pattern, instruments };
      });
    });

    // Sample load button
    const sampleBtn = document.createElement('button');
    sampleBtn.className = 'mixer-sample-btn';
    sampleBtn.textContent = '♪';
    sampleBtn.title = 'Load sample';
    sampleBtn.addEventListener('click', () => {
      const ctx = getAudioContext();
      if (!ctx) return;

      if (hasSample(def.id)) {
        // Clear sample, revert to synth
        clearSample(def.id);
        sampleBtn.textContent = '♪';
        sampleBtn.title = 'Load sample';
        return;
      }

      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.wav,.mp3,.ogg';
      input.addEventListener('change', async () => {
        const file = input.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
          alert('Sample file must be under 5MB');
          return;
        }
        try {
          const buffer = await loadSampleFromFile(ctx, file);
          setSample(def.id, buffer);
          sampleBtn.textContent = '✕';
          sampleBtn.title = `Revert to synth (${file.name})`;
        } catch (e) {
          console.error('Failed to load sample:', e);
        }
      });
      input.click();
    });

    // FX rack button
    const fxBtn = document.createElement('button');
    fxBtn.className = 'fx-btn';
    fxBtn.textContent = 'FX';
    fxBtn.title = 'Effects rack';
    fxBtn.addEventListener('click', () => {
      toggleRackPanel(def.id);
    });

    // Sound set dropdown (drum instruments only, not bass/pad synth)
    const isDrum = def.id !== 'bass-synth' && def.id !== 'pad-synth';
    if (isDrum) {
      const soundSetSelect = document.createElement('select');
      soundSetSelect.className = 'mixer-sound-set';
      soundSetSelect.dataset.instrument = def.id;
      const sets = getAvailableSets();
      for (const set of sets) {
        const opt = document.createElement('option');
        opt.value = set.id;
        opt.textContent = set.label;
        soundSetSelect.appendChild(opt);
      }
      soundSetSelect.value = getState().soundSets[def.id] || 'default';
      soundSetSelect.addEventListener('change', () => {
        const soundSets = { ...getState().soundSets };
        soundSets[def.id] = soundSetSelect.value;
        setState({ soundSets });
      });
      row.append(label, soundSetSelect, volume, muteBtn, soloBtn, sampleBtn, fxBtn);
    } else {
      row.append(label, volume, muteBtn, soloBtn, sampleBtn, fxBtn);
    }

    // Bass synth editor button
    if (def.id === 'bass-synth') {
      const synthBtn = document.createElement('button');
      synthBtn.className = 'mixer-btn mixer-btn--bass-mode';
      synthBtn.textContent = 'SYNTH';
      synthBtn.title = 'Open synth editor';
      synthBtn.addEventListener('click', () => {
        openSynthEditor();
      });
      row.appendChild(synthBtn);
    }

    // Pad synth editor button
    if (def.id === 'pad-synth') {
      const padBtn = document.createElement('button');
      padBtn.className = 'mixer-btn mixer-btn--pad-mode';
      padBtn.textContent = 'SYNTH';
      padBtn.title = 'Open pad synth editor';
      padBtn.addEventListener('click', () => {
        openPadEditor();
      });
      row.appendChild(padBtn);
    }

    container.appendChild(row);
    rowRefs[def.id] = {
      volumeEl: row.querySelector('.mixer-volume'),
      muteEl: row.querySelector('.mixer-btn--mute'),
      soloEl: row.querySelector('.mixer-btn--solo'),
      soundSetEl: row.querySelector(`select.mixer-sound-set[data-instrument="${def.id}"]`),
    };
  }

  // Subscribe to state for mute/solo/volume/sound-set visual updates
  let lastPatternRef = null;
  let lastPatternIndex = -1;
  let lastSoundSetsRef = null;
  subscribe((state) => {
    const pattern = state.patterns[state.currentPatternIndex];
    const patternChanged = pattern !== lastPatternRef || state.currentPatternIndex !== lastPatternIndex;

    if (patternChanged) {
      for (const inst of pattern.instruments) {
        const refs = rowRefs[inst.id];
        if (!refs) continue;
        if (refs.volumeEl) refs.volumeEl.value = Math.round(inst.volume * 100);
        if (refs.muteEl) refs.muteEl.classList.toggle('mixer-btn--active', inst.muted);
        if (refs.soloEl) refs.soloEl.classList.toggle('mixer-btn--active', inst.soloed);
      }
      lastPatternRef = pattern;
      lastPatternIndex = state.currentPatternIndex;
    }

    // Sync sound set dropdowns
    if (state.soundSets && state.soundSets !== lastSoundSetsRef) {
      for (const [instId, setId] of Object.entries(state.soundSets)) {
        const sel = rowRefs[instId]?.soundSetEl;
        if (sel && sel.value !== setId) sel.value = setId;
      }
      lastSoundSetsRef = state.soundSets;
    }
  });
}
