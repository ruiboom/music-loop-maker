// LLM generation panel — sliders, genre dropdown, text input, generate/undo

import { getState, setState, subscribe } from './state.js';
import { generatePattern, undoGeneration, hasUndo } from './llm-client.js';

const GENRES = [
  'Electronic', 'Hip Hop', 'Jazz', 'Rock', 'Funk',
  'Latin', 'Afrobeat', 'Drum & Bass', 'Lo-Fi', 'Trap',
];

export function initLLMPanel(container) {
  const panel = document.createElement('div');
  panel.className = 'llm-panel';

  // Header
  const header = document.createElement('div');
  header.className = 'llm-header';
  const title = document.createElement('h2');
  title.textContent = 'AI Pattern Generator';
  header.appendChild(title);

  // Controls grid
  const controls = document.createElement('div');
  controls.className = 'llm-controls';

  // Density slider
  const densityControl = createSlider('DENSITY', 'llmDensity', 0, 100, getState().llmDensity);
  // Complexity slider
  const complexityControl = createSlider('COMPLEXITY', 'llmComplexity', 0, 100, getState().llmComplexity);
  // Swing feel slider
  const swingControl = createSlider('SWING FEEL', 'llmSwing', 0, 100, getState().llmSwing);

  // Genre dropdown
  const genreControl = document.createElement('div');
  genreControl.className = 'llm-control';
  const genreLabel = document.createElement('div');
  genreLabel.className = 'label';
  genreLabel.textContent = 'STYLE';
  const genreSelect = document.createElement('select');
  for (const genre of GENRES) {
    const opt = document.createElement('option');
    opt.value = genre.toLowerCase();
    opt.textContent = genre;
    genreSelect.appendChild(opt);
  }
  genreSelect.value = getState().llmGenre;
  genreSelect.addEventListener('change', () => {
    setState({ llmGenre: genreSelect.value });
  });
  genreControl.append(genreLabel, genreSelect);

  // Custom text
  const textControl = document.createElement('div');
  textControl.className = 'llm-control';
  textControl.style.gridColumn = 'span 2';
  const textLabel = document.createElement('div');
  textLabel.className = 'label';
  textLabel.textContent = 'ADDITIONAL INSTRUCTIONS';
  const textArea = document.createElement('textarea');
  textArea.placeholder = 'e.g., "four on the floor with offbeat hihats"';
  textArea.value = getState().llmCustomPrompt;
  textArea.addEventListener('input', () => {
    setState({ llmCustomPrompt: textArea.value });
  });
  textControl.append(textLabel, textArea);

  controls.append(densityControl, complexityControl, swingControl, genreControl, textControl);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'llm-actions';

  const generateBtn = document.createElement('button');
  generateBtn.className = 'llm-generate-btn';
  generateBtn.textContent = 'Generate Pattern';
  generateBtn.addEventListener('click', async () => {
    try {
      await generatePattern();
      undoBtn.disabled = false;
      errorEl.textContent = '';
    } catch (e) {
      errorEl.textContent = e.message || 'Generation failed';
    }
  });

  const undoBtn = document.createElement('button');
  undoBtn.className = 'llm-undo-btn';
  undoBtn.textContent = 'Undo';
  undoBtn.disabled = true;
  undoBtn.addEventListener('click', () => {
    if (undoGeneration()) {
      undoBtn.disabled = true;
    }
  });

  const errorEl = document.createElement('div');
  errorEl.className = 'llm-error';

  actions.append(generateBtn, undoBtn);

  panel.append(header, controls, actions, errorEl);
  container.appendChild(panel);

  // Subscribe for loading state
  subscribe((state) => {
    generateBtn.disabled = state.llmLoading;
    generateBtn.textContent = state.llmLoading ? 'Generating...' : 'Generate Pattern';
    undoBtn.disabled = !hasUndo() || state.llmLoading;
  });
}

function createSlider(labelText, stateKey, min, max, initialValue) {
  const control = document.createElement('div');
  control.className = 'llm-control';

  const label = document.createElement('div');
  label.className = 'label';
  label.innerHTML = `${labelText} <span>${initialValue}</span>`;

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = min;
  slider.max = max;
  slider.value = initialValue;
  slider.addEventListener('input', () => {
    const val = parseInt(slider.value);
    setState({ [stateKey]: val });
    label.innerHTML = `${labelText} <span>${val}</span>`;
  });

  control.append(label, slider);
  return control;
}
