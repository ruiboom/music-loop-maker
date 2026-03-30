import { describe, it, expect, beforeEach } from 'vitest';
import { getState, setState, subscribe, getCurrentPattern, updateCurrentPattern, createDefaultPattern, INSTRUMENT_DEFS } from '../public/js/state.js';

describe('state', () => {
  beforeEach(() => {
    // Reset to a known state before each test
    setState({
      isPlaying: false,
      bpm: 120,
      swing: 0,
      currentPatternIndex: 0,
      currentStep: -1,
      masterVolume: 0.8,
    });
  });

  describe('INSTRUMENT_DEFS', () => {
    it('has 10 instruments', () => {
      expect(INSTRUMENT_DEFS).toHaveLength(10);
    });

    it('includes expected instrument ids', () => {
      const ids = INSTRUMENT_DEFS.map(d => d.id);
      expect(ids).toContain('kick');
      expect(ids).toContain('snare');
      expect(ids).toContain('bass-synth');
      expect(ids).toContain('pad-synth');
    });
  });

  describe('getState', () => {
    it('returns the current state object', () => {
      const state = getState();
      expect(state).toBeDefined();
      expect(state.bpm).toBe(120);
      expect(state.isPlaying).toBe(false);
    });

    it('contains all expected top-level keys', () => {
      const state = getState();
      const keys = Object.keys(state);
      expect(keys).toContain('isPlaying');
      expect(keys).toContain('bpm');
      expect(keys).toContain('swing');
      expect(keys).toContain('patterns');
      expect(keys).toContain('currentPatternIndex');
      expect(keys).toContain('currentStep');
      expect(keys).toContain('chain');
      expect(keys).toContain('chainEnabled');
      expect(keys).toContain('masterVolume');
      expect(keys).toContain('masterEffects');
      expect(keys).toContain('soundSets');
      expect(keys).toContain('synthParams');
      expect(keys).toContain('padSynthParams');
    });

    it('has 8 patterns by default', () => {
      expect(getState().patterns).toHaveLength(8);
    });
  });

  describe('setState', () => {
    it('merges partial updates', () => {
      setState({ bpm: 140 });
      expect(getState().bpm).toBe(140);
      // Other fields are preserved
      expect(getState().swing).toBe(0);
    });

    it('notifies all subscribers', () => {
      let callCount = 0;
      subscribe(() => { callCount++; });
      setState({ bpm: 100 });
      expect(callCount).toBe(1);
    });

    it('passes the new state to subscribers', () => {
      let receivedState = null;
      subscribe((s) => { receivedState = s; });
      setState({ bpm: 99 });
      expect(receivedState.bpm).toBe(99);
    });
  });

  describe('subscribe', () => {
    it('returns an unsubscribe function', () => {
      let callCount = 0;
      const unsub = subscribe(() => { callCount++; });
      setState({ bpm: 110 });
      expect(callCount).toBe(1);

      unsub();
      setState({ bpm: 115 });
      expect(callCount).toBe(1); // Not called again
    });

    it('supports multiple subscribers', () => {
      let a = 0, b = 0;
      subscribe(() => { a++; });
      subscribe(() => { b++; });
      setState({ bpm: 130 });
      expect(a).toBe(1);
      expect(b).toBe(1);
    });
  });

  describe('getCurrentPattern', () => {
    it('returns the pattern at currentPatternIndex', () => {
      const pattern = getCurrentPattern();
      expect(pattern).toBe(getState().patterns[0]);
    });

    it('reflects changes to currentPatternIndex', () => {
      setState({ currentPatternIndex: 3 });
      const pattern = getCurrentPattern();
      expect(pattern.id).toBe(3);
    });
  });

  describe('updateCurrentPattern', () => {
    it('immutably updates the current pattern', () => {
      const before = getState().patterns[0];
      updateCurrentPattern(p => ({ ...p, name: 'Modified' }));
      const after = getState().patterns[0];

      expect(after.name).toBe('Modified');
      expect(before).not.toBe(after); // Different reference
    });

    it('does not affect other patterns', () => {
      const before = getState().patterns[1];
      updateCurrentPattern(p => ({ ...p, name: 'Changed' }));
      const after = getState().patterns[1];
      expect(after).toBe(before); // Same reference
    });
  });

  describe('createDefaultPattern', () => {
    it('creates a pattern with the given id', () => {
      const p = createDefaultPattern(5);
      expect(p.id).toBe(5);
      expect(p.name).toBe('Pattern 6');
    });

    it('has 10 instruments with 16 steps each', () => {
      const p = createDefaultPattern(0);
      expect(p.instruments).toHaveLength(10);
      for (const inst of p.instruments) {
        expect(inst.steps).toHaveLength(16);
      }
    });

    it('bass-synth steps have note field', () => {
      const p = createDefaultPattern(0);
      const bass = p.instruments.find(i => i.id === 'bass-synth');
      expect(bass).toBeDefined();
      for (const step of bass.steps) {
        expect(step.note).toBe('C2');
        expect(step.active).toBe(false);
        expect(step.velocity).toBe(1);
      }
    });

    it('pad-synth steps have note and chord fields', () => {
      const p = createDefaultPattern(0);
      const pad = p.instruments.find(i => i.id === 'pad-synth');
      expect(pad).toBeDefined();
      for (const step of pad.steps) {
        expect(step.note).toBe('C3');
        expect(step.chord).toBe('maj');
        expect(step.active).toBe(false);
      }
    });

    it('drum steps have no note field', () => {
      const p = createDefaultPattern(0);
      const kick = p.instruments.find(i => i.id === 'kick');
      for (const step of kick.steps) {
        expect(step).not.toHaveProperty('note');
      }
    });

    it('all instruments start with volume 0.8, not muted/soloed, empty effects', () => {
      const p = createDefaultPattern(0);
      for (const inst of p.instruments) {
        expect(inst.volume).toBe(0.8);
        expect(inst.muted).toBe(false);
        expect(inst.soloed).toBe(false);
        expect(inst.effects).toEqual([]);
      }
    });
  });
});
