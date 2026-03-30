// Track control surface — knobs for VOL/PAN/DECAY/TUNE + waveform display

import { getState, setState, subscribe, updateCurrentPattern, INSTRUMENT_DEFS } from './state.js';
import { getAudioContext, getAnalyserNode } from './audio-engine.js';
import { createKnob } from './ui-knob.js';

let surfaceEl = null;
let trackNameEl = null;
let trackSetEl = null;
let waveformCanvas = null;
let waveformCtx = null;
// eslint-disable-next-line no-unused-vars
let waveformRAF = null;
let waveformBuffer = null;

let volKnob = null;
let panKnob = null;
let decayKnob = null;
let tuneKnob = null;

export function initTrackSurface(container) {
  surfaceEl = document.createElement('div');
  surfaceEl.className = 'track-surface section';

  // Header: track name + sound set
  const header = document.createElement('div');
  header.className = 'ts-header';

  trackNameEl = document.createElement('span');
  trackNameEl.className = 'ts-track-name';

  trackSetEl = document.createElement('span');
  trackSetEl.className = 'ts-track-set';

  header.append(trackNameEl, trackSetEl);

  // Controls row
  const controlsRow = document.createElement('div');
  controlsRow.className = 'ts-controls';

  // VOL knob
  volKnob = createKnob({
    label: 'VOL',
    min: 0, max: 1, value: 0.8, step: 0.01,
    defaultValue: 0.8,
    onChange: (v) => {
      const id = getState().selectedTrack;
      updateCurrentPattern(pattern => {
        const instruments = pattern.instruments.map(inst => {
          if (inst.id !== id) return inst;
          return { ...inst, volume: v };
        });
        return { ...pattern, instruments };
      });
    },
    formatValue: (v) => Math.round(v * 100) + '%',
  });

  // PAN knob
  panKnob = createKnob({
    label: 'PAN',
    min: -1, max: 1, value: 0, step: 0.01,
    defaultValue: 0,
    centerDetent: true,
    onChange: (v) => {
      const id = getState().selectedTrack;
      updateCurrentPattern(pattern => {
        const instruments = pattern.instruments.map(inst => {
          if (inst.id !== id) return inst;
          return { ...inst, pan: v };
        });
        return { ...pattern, instruments };
      });
    },
    formatValue: (v) => {
      if (Math.abs(v) < 0.01) return 'C';
      return v < 0 ? `L${Math.round(Math.abs(v) * 100)}` : `R${Math.round(v * 100)}`;
    },
  });

  // DECAY knob
  decayKnob = createKnob({
    label: 'DECAY',
    min: 0.25, max: 4.0, value: 1.0, step: 0.05,
    defaultValue: 1.0,
    centerDetent: true,
    onChange: (v) => {
      const id = getState().selectedTrack;
      const decayMod = { ...getState().decayMod, [id]: v };
      setState({ decayMod });
    },
    formatValue: (v) => v.toFixed(2) + 'x',
  });

  // TUNE knob
  tuneKnob = createKnob({
    label: 'TUNE',
    min: -12, max: 12, value: 0, step: 1,
    defaultValue: 0,
    centerDetent: true,
    onChange: (v) => {
      const id = getState().selectedTrack;
      const tuning = { ...getState().tuning, [id]: v };
      setState({ tuning });
    },
    formatValue: (v) => {
      if (v === 0) return '0';
      return v > 0 ? `+${v}` : String(v);
    },
  });

  controlsRow.append(volKnob.element, panKnob.element, decayKnob.element, tuneKnob.element);

  // Waveform canvas
  const waveformWrapper = document.createElement('div');
  waveformWrapper.className = 'ts-waveform-wrapper';
  waveformCanvas = document.createElement('canvas');
  waveformCanvas.className = 'ts-waveform';
  waveformCanvas.width = 200;
  waveformCanvas.height = 60;
  waveformCtx = waveformCanvas.getContext('2d');
  waveformWrapper.appendChild(waveformCanvas);

  surfaceEl.append(header, controlsRow, waveformWrapper);
  container.appendChild(surfaceEl);

  // Subscribe to state changes
  let lastTrack = null;
  let lastPatternIdx = null;
  subscribe((state) => {
    const trackChanged = state.selectedTrack !== lastTrack;
    const patternChanged = state.currentPatternIndex !== lastPatternIdx;
    if (trackChanged || patternChanged) {
      lastTrack = state.selectedTrack;
      lastPatternIdx = state.currentPatternIndex;
      syncKnobs(state);
    }
  });

  // Also sync when volume/pan changes from mixer (not just track selection)
  const lastVolumes = {};
  const lastPans = {};
  subscribe((state) => {
    const id = state.selectedTrack;
    const pattern = state.patterns[state.currentPatternIndex];
    const inst = pattern.instruments.find(i => i.id === id);
    if (!inst) return;
    if (lastVolumes[id] !== inst.volume) {
      lastVolumes[id] = inst.volume;
      volKnob.setValue(inst.volume);
    }
    if (lastPans[id] !== inst.pan) {
      lastPans[id] = inst.pan || 0;
      panKnob.setValue(inst.pan || 0);
    }
  });

  // Start waveform animation
  startWaveformAnimation();

  // Initial sync
  syncKnobs(getState());
}

function syncKnobs(state) {
  const id = state.selectedTrack;
  const def = INSTRUMENT_DEFS.find(d => d.id === id);
  const pattern = state.patterns[state.currentPatternIndex];
  const inst = pattern.instruments.find(i => i.id === id);

  // Header
  trackNameEl.textContent = def ? def.name : id;
  const setId = state.soundSets?.[id] || '';
  trackSetEl.textContent = setId && setId !== 'default' ? setId.toUpperCase() : '';

  // Knob values
  if (inst) {
    volKnob.setValue(inst.volume);
    panKnob.setValue(inst.pan || 0);
  }
  decayKnob.setValue(state.decayMod[id] || 1.0);
  tuneKnob.setValue(state.tuning[id] || 0);
}

function startWaveformAnimation() {
  function drawWaveform() {
    const audioCtx = getAudioContext();
    const id = getState().selectedTrack;
    const analyser = audioCtx ? getAnalyserNode(id) : null;

    if (!analyser || !waveformCtx) {
      waveformCtx.clearRect(0, 0, waveformCanvas.width, waveformCanvas.height);
      waveformRAF = requestAnimationFrame(drawWaveform);
      return;
    }

    const bufferLength = analyser.frequencyBinCount;
    if (!waveformBuffer || waveformBuffer.length !== bufferLength) {
      waveformBuffer = new Uint8Array(bufferLength);
    }
    analyser.getByteTimeDomainData(waveformBuffer);

    const w = waveformCanvas.width;
    const h = waveformCanvas.height;

    waveformCtx.clearRect(0, 0, w, h);

    // Draw center line
    waveformCtx.strokeStyle = 'rgba(99, 102, 241, 0.15)';
    waveformCtx.lineWidth = 1;
    waveformCtx.beginPath();
    waveformCtx.moveTo(0, h / 2);
    waveformCtx.lineTo(w, h / 2);
    waveformCtx.stroke();

    // Draw waveform
    waveformCtx.strokeStyle = 'rgba(99, 102, 241, 0.8)';
    waveformCtx.lineWidth = 1.5;
    waveformCtx.beginPath();

    const sliceWidth = w / bufferLength;
    let x = 0;
    for (let i = 0; i < bufferLength; i++) {
      const v = waveformBuffer[i] / 128.0;
      const y = (v * h) / 2;
      if (i === 0) {
        waveformCtx.moveTo(x, y);
      } else {
        waveformCtx.lineTo(x, y);
      }
      x += sliceWidth;
    }
    waveformCtx.stroke();

    waveformRAF = requestAnimationFrame(drawWaveform);
  }

  waveformRAF = requestAnimationFrame(drawWaveform);
}
