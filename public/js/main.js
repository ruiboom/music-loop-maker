// App bootstrap — wires all modules together

import { initAudioEngine } from './audio-engine.js';
import { initSequencer } from './sequencer.js';
import { initEffectsRack } from './effects-rack.js';
import { initGrid } from './ui-grid.js';
import { initTransport } from './ui-transport.js';
import { initMixer } from './ui-mixer.js';
import { initEffectsRackUI } from './ui-effects-rack.js';
import { initPatterns } from './ui-patterns.js';
import { initFileIO } from './file-io.js';
import { initSynthEditor } from './ui-synth-editor.js';
import { initPadEditor } from './ui-pad-editor.js';
import { initTheme } from './theme.js';
import { initKeyboardGrid, toggleKeyOverlay } from './keyboard-grid.js';
import { initPerformancePads } from './performance-pads.js';
import { initTrackSurface } from './ui-track-surface.js';
import { initSong } from './ui-song.js';

// Sound set registrations (self-register on import)
import './synths/synth-909.js';
import './synths/synth-808.js';
import './synths/synth-lofi.js';
import './synths/synth-acoustic.js';
import './synths/synth-fm.js';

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

  // Theme switcher
  initTheme(document.querySelector('.app-header'));

  // Initialize UI modules
  initGrid(document.getElementById('grid-container'));
  initTransport(document.getElementById('transport-container'));
  const mixerEl = document.getElementById('mixer-container');
  initMixer(mixerEl);
  initEffectsRackUI(mixerEl);
  initPatterns(document.getElementById('patterns-container'));
  initSong(document.getElementById('song-container'));
  initFileIO(document.getElementById('file-io-container'));
  initSynthEditor();
  initPadEditor();
  initPerformancePads(document.getElementById('pads-container'));
  initTrackSurface(document.getElementById('track-surface-container'));

  // Keyboard grid control
  initKeyboardGrid();
  const kbdBtn = document.createElement('button');
  kbdBtn.className = 'btn kbd-toggle-btn';
  kbdBtn.textContent = 'KBD';
  kbdBtn.title = 'Toggle keyboard shortcut overlay (1-9 = track, QWERTY = steps)';
  kbdBtn.addEventListener('click', () => {
    const isOn = toggleKeyOverlay();
    kbdBtn.classList.toggle('btn--primary', isOn);
  });
  document.querySelector('.app-header').insertBefore(
    kbdBtn,
    document.getElementById('file-io-container')
  );
});
