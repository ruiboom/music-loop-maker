// App bootstrap — wires all modules together

import { getState } from './state.js';
import { initAudioEngine } from './audio-engine.js';
import { initSequencer } from './sequencer.js';
import { initEffectsRack } from './effects-rack.js';
import { initGrid } from './ui-grid.js';
import { initTransport } from './ui-transport.js';
import { initMixer } from './ui-mixer.js';
import { initEffectsRackUI } from './ui-effects-rack.js';
import { initPatterns } from './ui-patterns.js';
import { initLLMPanel } from './ui-llm-panel.js';
import { initFileIO } from './file-io.js';
import { initSynthEditor } from './ui-synth-editor.js';

let audioInitialized = false;

function ensureAudio() {
  if (audioInitialized) return;
  audioInitialized = true;
  initAudioEngine();
  initEffectsRack();
  initSequencer();
}

document.addEventListener('DOMContentLoaded', () => {
  // Audio requires user gesture — init on first click
  document.addEventListener('click', ensureAudio, { once: true });

  // Initialize UI modules
  initGrid(document.getElementById('grid-container'));
  initTransport(document.getElementById('transport-container'));
  const mixerEl = document.getElementById('mixer-container');
  initMixer(mixerEl);
  initEffectsRackUI(mixerEl);
  initPatterns(document.getElementById('patterns-container'));
  initLLMPanel(document.getElementById('llm-panel-container'));
  initFileIO(document.getElementById('file-io-container'));
  initSynthEditor();
});
