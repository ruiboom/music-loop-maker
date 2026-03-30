// Transport controls — Play/Stop, BPM, Swing

import { getState, setState, subscribe } from './state.js';
import { togglePlayback } from './sequencer.js';
import { toggleRackPanel } from './ui-effects-rack.js';

export function initTransport(container) {
  container.classList.add('section', 'transport');

  // Play/Stop button
  const playBtn = document.createElement('button');
  playBtn.className = 'transport-play';
  playBtn.innerHTML = '&#9654;'; // play triangle
  playBtn.addEventListener('click', togglePlayback);

  // BPM control
  const bpmGroup = document.createElement('div');
  bpmGroup.className = 'transport-group';

  const bpmLabel = document.createElement('div');
  bpmLabel.className = 'label';
  bpmLabel.textContent = 'BPM';

  const bpmRow = document.createElement('div');
  bpmRow.className = 'transport-bpm';

  const bpmDown = document.createElement('button');
  bpmDown.textContent = '−';
  bpmDown.addEventListener('click', () => {
    setState({ bpm: Math.max(60, getState().bpm - 1) });
  });

  const bpmInput = document.createElement('input');
  bpmInput.type = 'number';
  bpmInput.min = 60;
  bpmInput.max = 200;
  bpmInput.value = getState().bpm;
  bpmInput.addEventListener('change', () => {
    const val = Math.min(200, Math.max(60, parseInt(bpmInput.value) || 120));
    bpmInput.value = val;
    setState({ bpm: val });
  });
  bpmInput.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -1 : 1;
    const newVal = Math.min(200, Math.max(60, getState().bpm + delta));
    setState({ bpm: newVal });
  });

  const bpmUp = document.createElement('button');
  bpmUp.textContent = '+';
  bpmUp.addEventListener('click', () => {
    setState({ bpm: Math.min(200, getState().bpm + 1) });
  });

  bpmRow.append(bpmDown, bpmInput, bpmUp);
  bpmGroup.append(bpmLabel, bpmRow);

  // Swing slider
  const swingGroup = document.createElement('div');
  swingGroup.className = 'transport-group';

  const swingLabel = document.createElement('div');
  swingLabel.className = 'label';
  swingLabel.innerHTML = 'SWING <span>0%</span>';

  const swingSlider = document.createElement('input');
  swingSlider.type = 'range';
  swingSlider.min = 0;
  swingSlider.max = 75;
  swingSlider.value = getState().swing * 100;
  swingSlider.addEventListener('input', () => {
    setState({ swing: parseInt(swingSlider.value) / 100 });
  });

  swingGroup.append(swingLabel, swingSlider);

  // Master volume + FX group
  const masterGroup = document.createElement('div');
  masterGroup.className = 'transport-group transport-master';

  const masterLabel = document.createElement('div');
  masterLabel.className = 'label';
  masterLabel.innerHTML = 'MASTER <span></span>';

  const masterRow = document.createElement('div');
  masterRow.className = 'transport-master-row';

  const masterVolume = document.createElement('input');
  masterVolume.type = 'range';
  masterVolume.className = 'transport-master-volume';
  masterVolume.min = 0;
  masterVolume.max = 100;
  masterVolume.value = Math.round(getState().masterVolume * 100);
  masterVolume.addEventListener('input', () => {
    setState({ masterVolume: parseInt(masterVolume.value) / 100 });
  });

  const masterFxBtn = document.createElement('button');
  masterFxBtn.className = 'fx-btn transport-master-fx';
  masterFxBtn.textContent = 'FX';
  masterFxBtn.title = 'Master effects';
  masterFxBtn.addEventListener('click', () => {
    toggleRackPanel('master');
  });

  masterRow.append(masterVolume, masterFxBtn);
  masterGroup.append(masterLabel, masterRow);

  container.append(playBtn, bpmGroup, swingGroup, masterGroup);

  // Subscribe to state changes
  let lastBpm = null;
  let lastSwing = null;
  let lastMasterVolume = null;
  let lastIsPlaying = null;
  subscribe((state) => {
    if (state.bpm !== lastBpm) {
      bpmInput.value = state.bpm;
      lastBpm = state.bpm;
    }

    if (state.swing !== lastSwing) {
      const swingPct = Math.round(state.swing * 100);
      swingSlider.value = swingPct;
      swingLabel.innerHTML = `SWING <span>${swingPct}%</span>`;
      lastSwing = state.swing;
    }

    if (state.masterVolume !== lastMasterVolume) {
      const masterPct = Math.round(state.masterVolume * 100);
      masterVolume.value = masterPct;
      masterLabel.innerHTML = `MASTER <span>${masterPct}%</span>`;
      lastMasterVolume = state.masterVolume;
    }

    if (state.isPlaying !== lastIsPlaying) {
      if (state.isPlaying) {
        playBtn.classList.add('transport-play--playing');
        playBtn.innerHTML = '&#9632;'; // stop square
      } else {
        playBtn.classList.remove('transport-play--playing');
        playBtn.innerHTML = '&#9654;'; // play triangle
      }
      lastIsPlaying = state.isPlaying;
    }
  });
}
