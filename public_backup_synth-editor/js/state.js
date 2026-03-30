// Central state store with pub/sub

const INSTRUMENT_DEFS = [
  { id: 'kick', name: 'Kick' },
  { id: 'snare', name: 'Snare' },
  { id: 'hihat-c', name: 'Closed HH' },
  { id: 'hihat-o', name: 'Open HH' },
  { id: 'clap', name: 'Clap' },
  { id: 'tom-low', name: 'Tom Low' },
  { id: 'tom-high', name: 'Tom High' },
  { id: 'ride', name: 'Ride' },
  { id: 'bass-synth', name: 'Bass' },
];

function createDefaultPattern(id) {
  return {
    id,
    name: `Pattern ${id + 1}`,
    instruments: INSTRUMENT_DEFS.map(def => ({
      id: def.id,
      name: def.name,
      type: 'synth',
      sampleUrl: null,
      steps: Array.from({ length: 16 }, () =>
        def.id === 'bass-synth'
          ? { active: false, velocity: 1, note: 'C2' }
          : { active: false, velocity: 1 }
      ),
      volume: 0.8,
      muted: false,
      soloed: false,
      effects: [],  // Array of { type: string, params: {} }
    })),
  };
}

let state = {
  isPlaying: false,
  bpm: 120,
  swing: 0,

  patterns: Array.from({ length: 8 }, (_, i) => createDefaultPattern(i)),
  currentPatternIndex: 0,
  currentStep: -1,

  chain: [0],
  chainEnabled: false,
  chainPosition: 0,

  llmDensity: 50,
  llmComplexity: 50,
  llmSwing: 50,
  llmGenre: 'electronic',
  llmCustomPrompt: '',
  llmLoading: false,

  masterVolume: 0.8,
  masterEffects: [],  // Array of { type: string, params: {}, bypassed: boolean }

  synthParams: {
    preset: 'saw-bass',
    waveform: 'sawtooth',
    unisonVoices: 1,
    unisonSpread: 10,
    ampAttack: 0.005,
    ampDecay: 0.30,
    ampSustain: 0.0,
    ampRelease: 0.05,
    filterType: 'lowpass',
    filterCutoff: 2000,
    filterResonance: 8,
    filterEnvAmount: 4800,
    filterAttack: 0.001,
    filterDecay: 0.15,
    filterSustain: 0.0,
    filterRelease: 0.05,
    lfoRate: 4,
    lfoDepth: 0,
    lfoTarget: 'filter',
    glideTime: 0,
  },
};

const listeners = new Set();

export function getState() {
  return state;
}

export function setState(partial) {
  state = { ...state, ...partial };
  listeners.forEach(fn => fn(state));
}

export function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function getCurrentPattern() {
  return state.patterns[state.currentPatternIndex];
}

export function updateCurrentPattern(updater) {
  const patterns = [...state.patterns];
  patterns[state.currentPatternIndex] = updater(patterns[state.currentPatternIndex]);
  setState({ patterns });
}

export { INSTRUMENT_DEFS, createDefaultPattern };
