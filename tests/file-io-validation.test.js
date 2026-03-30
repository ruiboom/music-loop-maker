import { describe, it, expect } from 'vitest';
import { validateImport } from '../public/js/file-io.js';

function makeValidPattern(instrumentCount = 10) {
  return {
    id: 0,
    name: 'Test',
    instruments: Array.from({ length: instrumentCount }, (_, i) => ({
      id: `inst-${i}`,
      name: `Instrument ${i}`,
      steps: Array.from({ length: 16 }, () => ({
        active: false,
        velocity: 1,
      })),
    })),
  };
}

function makeValidData(version = 5, patternCount = 1, instrumentCount = 10) {
  return {
    version,
    patterns: Array.from({ length: patternCount }, () => makeValidPattern(instrumentCount)),
  };
}

describe('validateImport', () => {
  describe('rejects invalid data', () => {
    it('rejects null', () => {
      expect(validateImport(null)).toBe(false);
    });

    it('rejects undefined', () => {
      expect(validateImport(undefined)).toBe(false);
    });

    it('rejects empty object', () => {
      expect(validateImport({})).toBe(false);
    });

    it('rejects version 0', () => {
      expect(validateImport({ ...makeValidData(), version: 0 })).toBe(false);
    });

    it('rejects version 7', () => {
      expect(validateImport({ ...makeValidData(), version: 7 })).toBe(false);
    });

    it('rejects string version', () => {
      expect(validateImport({ ...makeValidData(), version: '1' })).toBe(false);
    });

    it('rejects missing patterns array', () => {
      expect(validateImport({ version: 5 })).toBe(false);
    });

    it('rejects non-array patterns', () => {
      expect(validateImport({ version: 5, patterns: 'not-array' })).toBe(false);
    });

    it('rejects patterns with wrong instrument count (8)', () => {
      expect(validateImport(makeValidData(5, 1, 8))).toBe(false);
    });

    it('rejects patterns with wrong instrument count (11)', () => {
      expect(validateImport(makeValidData(5, 1, 11))).toBe(false);
    });

    it('rejects instruments with wrong step count', () => {
      const data = makeValidData();
      data.patterns[0].instruments[0].steps = data.patterns[0].instruments[0].steps.slice(0, 8);
      expect(validateImport(data)).toBe(false);
    });

    it('rejects steps with non-boolean active', () => {
      const data = makeValidData();
      data.patterns[0].instruments[0].steps[0].active = 1;
      expect(validateImport(data)).toBe(false);
    });

    it('rejects steps with invalid velocity (3)', () => {
      const data = makeValidData();
      data.patterns[0].instruments[0].steps[0].velocity = 3;
      expect(validateImport(data)).toBe(false);
    });

    it('rejects steps with negative velocity', () => {
      const data = makeValidData();
      data.patterns[0].instruments[0].steps[0].velocity = -1;
      expect(validateImport(data)).toBe(false);
    });
  });

  describe('accepts valid data', () => {
    it('accepts version 1', () => {
      expect(validateImport(makeValidData(1, 1, 9))).toBe(true);
    });

    it('accepts version 2', () => {
      expect(validateImport(makeValidData(2, 1, 9))).toBe(true);
    });

    it('accepts version 3', () => {
      expect(validateImport(makeValidData(3, 1, 9))).toBe(true);
    });

    it('accepts version 4', () => {
      expect(validateImport(makeValidData(4))).toBe(true);
    });

    it('accepts version 5', () => {
      expect(validateImport(makeValidData(5))).toBe(true);
    });

    it('accepts 9 instruments (backward compat)', () => {
      expect(validateImport(makeValidData(3, 1, 9))).toBe(true);
    });

    it('accepts 10 instruments', () => {
      expect(validateImport(makeValidData(5, 1, 10))).toBe(true);
    });

    it('accepts multiple patterns', () => {
      expect(validateImport(makeValidData(5, 8, 10))).toBe(true);
    });

    it('accepts all velocity values (0, 1, 2)', () => {
      const data = makeValidData();
      data.patterns[0].instruments[0].steps[0].velocity = 0;
      data.patterns[0].instruments[0].steps[1].velocity = 1;
      data.patterns[0].instruments[0].steps[2].velocity = 2;
      expect(validateImport(data)).toBe(true);
    });

    it('accepts steps with active true', () => {
      const data = makeValidData();
      data.patterns[0].instruments[0].steps[0].active = true;
      expect(validateImport(data)).toBe(true);
    });
  });
});
