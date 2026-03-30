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
  { id: 'pad-synth', name: 'Pad' },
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
        def.id === 'pad-synth'
          ? { active: false, velocity: 1, note: 'C3', chord: 'maj', probability: 1.0, ratchet: 1 }
          : def.id === 'bass-synth'
            ? { active: false, velocity: 1, note: 'C2', probability: 1.0, ratchet: 1 }
            : { active: false, velocity: 1, probability: 1.0, ratchet: 1 }
      ),
      volume: 0.8,
      pan: 0,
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

  selectedTrack: 'kick',

  song: {
    enabled: false,
    arrangement: [],   // [{ patternIndex: 0, bars: 1 }, ...]
    position: 0,       // current arrangement index during playback
    loop: true,        // whether song loops or stops at end
  },
  tuning: {},     // instrumentId → semitones (int, -12 to +12, default 0)
  decayMod: {},   // instrumentId → float multiplier (0.25 to 4.0, default 1.0)
  masterVolume: 0.8,
  masterEffects: [],  // Array of { type: string, params: {}, bypassed: boolean }

  // Per-channel sound set selection (drum instruments 0-7 only)
  soundSets: {
    'kick': 'default',
    'snare': 'default',
    'hihat-c': 'default',
    'hihat-o': 'default',
    'clap': 'default',
    'tom-low': 'default',
    'tom-high': 'default',
    'ride': 'default',
  },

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

  padSynthParams: {
    preset: 'lush-strings',
    waveform: 'sawtooth',
    unisonVoices: 4,
    unisonSpread: 25,
    ampAttack: 0.15,
    ampDecay: 0.8,
    ampSustain: 0.6,
    ampRelease: 0.5,
    filterType: 'lowpass',
    filterCutoff: 4000,
    filterResonance: 4,
    filterEnvAmount: 2400,
    filterAttack: 0.1,
    filterDecay: 0.5,
    filterSustain: 0.4,
    filterRelease: 0.3,
    lfoRate: 2,
    lfoDepth: 0,
    lfoTarget: 'filter',
    arpEnabled: false,
    arpRate: '1/8',
    arpPattern: 'up',
    arpOctaves: 1,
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
