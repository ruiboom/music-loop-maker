// JSON export/import for patterns

import { getState, setState } from './state.js';
import { getAudioContext } from './audio-engine.js';
import { restoreEffectsFromState } from './effects-rack.js';
import { exportAudio } from './audio-export.js';
import { DEFAULT_SYNTH_PARAMS } from './synth-presets.js';

export function initFileIO(container) {
  const exportBtn = document.createElement('button');
  exportBtn.className = 'btn';
  exportBtn.textContent = 'Export';
  exportBtn.addEventListener('click', exportPattern);

  const importBtn = document.createElement('button');
  importBtn.className = 'btn';
  importBtn.textContent = 'Import';
  importBtn.addEventListener('click', importPattern);

  const tailLabel = document.createElement('label');
  tailLabel.className = 'tail-checkbox';
  const tailCheckbox = document.createElement('input');
  tailCheckbox.type = 'checkbox';
  tailCheckbox.checked = true;
  const tailText = document.createTextNode(' Tail');
  tailLabel.append(tailCheckbox, tailText);

  const wavBtn = document.createElement('button');
  wavBtn.className = 'btn';
  wavBtn.textContent = 'WAV';
  wavBtn.addEventListener('click', async () => {
    wavBtn.disabled = true;
    wavBtn.textContent = 'Rendering…';
    try {
      await exportAudio('wav', { tail: tailCheckbox.checked });
    } catch (e) {
      console.error('WAV export failed:', e);
      alert('WAV export failed: ' + e.message);
    }
    wavBtn.disabled = false;
    wavBtn.textContent = 'WAV';
  });

  const mp3Btn = document.createElement('button');
  mp3Btn.className = 'btn';
  mp3Btn.textContent = 'MP3';
  mp3Btn.addEventListener('click', async () => {
    mp3Btn.disabled = true;
    mp3Btn.textContent = 'Rendering…';
    try {
      await exportAudio('mp3', { tail: tailCheckbox.checked });
    } catch (e) {
      console.error('MP3 export failed:', e);
      alert('MP3 export failed: ' + e.message);
    }
    mp3Btn.disabled = false;
    mp3Btn.textContent = 'MP3';
  });

  container.append(exportBtn, importBtn, wavBtn, mp3Btn, tailLabel);
}

function exportPattern() {
  const state = getState();
  const data = {
    version: 3,
    exportedAt: new Date().toISOString(),
    bpm: state.bpm,
    swing: state.swing,
    patterns: state.patterns.map(p => ({
      id: p.id,
      name: p.name,
      instruments: p.instruments.map(inst => ({
        id: inst.id,
        name: inst.name,
        type: inst.type === 'sample' ? 'sample' : 'synth',
        steps: inst.steps,
        volume: inst.volume,
        muted: inst.muted,
        soloed: inst.soloed,
        effects: inst.effects || [],
      })),
    })),
    chain: state.chain,
    chainEnabled: state.chainEnabled,
    masterEffects: state.masterEffects || [],
    synthParams: state.synthParams,
  };

  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drumpattern-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importPattern() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!validateImport(data)) {
        alert('Invalid pattern file format.');
        return;
      }

      // Default missing effects arrays for v1 files
      for (const pattern of data.patterns) {
        for (const inst of pattern.instruments) {
          if (!inst.effects) inst.effects = [];
        }
      }

      setState({
        bpm: data.bpm || 120,
        swing: data.swing || 0,
        patterns: data.patterns,
        chain: data.chain || [0],
        chainEnabled: data.chainEnabled || false,
        currentPatternIndex: 0,
        masterEffects: data.masterEffects || [],
        synthParams: data.synthParams || DEFAULT_SYNTH_PARAMS,
      });

      // Restore effect chains if audio is initialized
      if (getAudioContext()) {
        const currentPattern = data.patterns[0];
        for (const inst of currentPattern.instruments) {
          if (inst.effects && inst.effects.length > 0) {
            restoreEffectsFromState(inst.id, inst.effects);
          }
        }
        // Restore master effects
        if (data.masterEffects && data.masterEffects.length > 0) {
          restoreEffectsFromState('master', data.masterEffects);
        }
      }
    } catch (e) {
      console.error('Import failed:', e);
      alert('Failed to import pattern file.');
    }
  });
  input.click();
}

function validateImport(data) {
  if (!data || (data.version !== 1 && data.version !== 2 && data.version !== 3)) return false;
  if (!Array.isArray(data.patterns)) return false;

  for (const pattern of data.patterns) {
    if (!pattern.instruments || pattern.instruments.length !== 9) return false;
    for (const inst of pattern.instruments) {
      if (!inst.steps || inst.steps.length !== 16) return false;
      for (const step of inst.steps) {
        if (typeof step.active !== 'boolean') return false;
        if (![0, 1, 2].includes(step.velocity)) return false;
      }
    }
  }

  return true;
}
