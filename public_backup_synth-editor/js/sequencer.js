// Sequencer — thin orchestration layer wiring audio engine to state

import { getState, subscribe } from './state.js';
import { startPlayback, stopPlayback, getAudioContext } from './audio-engine.js';

export function play() {
  const ctx = getAudioContext();
  if (!ctx) return;
  startPlayback();
}

export function stop() {
  stopPlayback();
}

export function togglePlayback() {
  if (getState().isPlaying) {
    stop();
  } else {
    play();
  }
}

export function initSequencer() {
  // Handle keyboard shortcut: Space to toggle playback
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault();
      togglePlayback();
    }
  });
}
