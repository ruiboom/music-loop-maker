import { describe, it, expect } from 'vitest';
import { shouldPlay, VELOCITY_GAIN } from '../public/js/audio-utils.js';

describe('shouldPlay', () => {
  const makeInst = (overrides = {}) => ({
    id: 'kick',
    muted: false,
    soloed: false,
    ...overrides,
  });

  it('returns true for unmuted instrument when none soloed', () => {
    const inst = makeInst();
    const all = [inst, makeInst({ id: 'snare' })];
    expect(shouldPlay(inst, all)).toBe(true);
  });

  it('returns false for muted instrument when none soloed', () => {
    const inst = makeInst({ muted: true });
    const all = [inst, makeInst({ id: 'snare' })];
    expect(shouldPlay(inst, all)).toBe(false);
  });

  it('returns true for soloed instrument when some are soloed', () => {
    const inst = makeInst({ soloed: true });
    const all = [inst, makeInst({ id: 'snare' })];
    expect(shouldPlay(inst, all)).toBe(true);
  });

  it('returns false for non-soloed instrument when some are soloed', () => {
    const inst = makeInst();
    const soloed = makeInst({ id: 'snare', soloed: true });
    const all = [inst, soloed];
    expect(shouldPlay(inst, all)).toBe(false);
  });

  it('returns false for soloed but muted instrument', () => {
    const inst = makeInst({ soloed: true, muted: true });
    const all = [inst, makeInst({ id: 'snare' })];
    expect(shouldPlay(inst, all)).toBe(false);
  });

  it('handles multiple soloed instruments', () => {
    const inst1 = makeInst({ soloed: true });
    const inst2 = makeInst({ id: 'snare', soloed: true });
    const inst3 = makeInst({ id: 'clap' });
    const all = [inst1, inst2, inst3];
    expect(shouldPlay(inst1, all)).toBe(true);
    expect(shouldPlay(inst2, all)).toBe(true);
    expect(shouldPlay(inst3, all)).toBe(false);
  });
});

describe('VELOCITY_GAIN values', () => {
  it('has 3 levels', () => {
    expect(VELOCITY_GAIN).toHaveLength(3);
  });

  it('soft = 0.33', () => {
    expect(VELOCITY_GAIN[0]).toBe(0.33);
  });

  it('medium = 0.66', () => {
    expect(VELOCITY_GAIN[1]).toBe(0.66);
  });

  it('hard = 1.0', () => {
    expect(VELOCITY_GAIN[2]).toBe(1.0);
  });

  it('values are monotonically increasing', () => {
    for (let i = 1; i < VELOCITY_GAIN.length; i++) {
      expect(VELOCITY_GAIN[i]).toBeGreaterThan(VELOCITY_GAIN[i - 1]);
    }
  });
});
