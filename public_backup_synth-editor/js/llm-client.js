// LLM client — calls /api/generate, applies pattern to grid

import { getState, setState, INSTRUMENT_DEFS } from './state.js';

let previousPattern = null;

// Map from LLM response instrument IDs to our internal IDs (by index position)
const INSTRUMENT_ID_MAP = [
  'kick', 'snare', 'hihat-c', 'hihat-o', 'clap', 'tom-low', 'tom-high', 'ride', 'bass-synth',
];

export async function generatePattern() {
  const state = getState();

  // Save current pattern for undo
  previousPattern = JSON.parse(JSON.stringify(state.patterns[state.currentPatternIndex]));

  setState({ llmLoading: true });

  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        density: state.llmDensity,
        complexity: state.llmComplexity,
        swing: state.llmSwing,
        genre: state.llmGenre,
        customPrompt: state.llmCustomPrompt,
      }),
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'API request failed');
    }

    const data = await response.json();

    // Map response to our pattern format (by index position)
    const currentPattern = state.patterns[state.currentPatternIndex];
    const updatedInstruments = currentPattern.instruments.map((inst, idx) => {
      const generated = data.instruments[idx];
      if (!generated || !generated.steps || generated.steps.length !== 16) {
        return inst; // keep existing if response is bad for this instrument
      }
      const isBass = inst.id === 'bass-synth';
      return {
        ...inst,
        steps: generated.steps.map(s => {
          const step = {
            active: Boolean(s.active),
            velocity: [0, 1, 2].includes(s.velocity) ? s.velocity : 1,
          };
          if (isBass) {
            step.note = typeof s.note === 'string' ? s.note : 'C2';
          }
          return step;
        }),
      };
    });

    const patterns = [...state.patterns];
    patterns[state.currentPatternIndex] = {
      ...currentPattern,
      instruments: updatedInstruments,
    };

    setState({ patterns, llmLoading: false });
    return data;
  } catch (error) {
    setState({ llmLoading: false });
    throw error;
  }
}

export function undoGeneration() {
  if (!previousPattern) return false;
  const state = getState();
  const patterns = [...state.patterns];
  patterns[state.currentPatternIndex] = previousPattern;
  setState({ patterns });
  previousPattern = null;
  return true;
}

export function hasUndo() {
  return previousPattern !== null;
}
