import { describe, it, expect } from 'vitest';
import { noteToFreq, BASS_NOTES, PAD_NOTES, CHORD_INTERVALS } from '../public/js/synth-drums.js';

describe('noteToFreq', () => {
  it('returns A4 = 440 Hz', () => {
    expect(noteToFreq('A4')).toBeCloseTo(440, 1);
  });

  it('returns C2 ≈ 65.41 Hz', () => {
    expect(noteToFreq('C2')).toBeCloseTo(65.41, 1);
  });

  it('returns C4 ≈ 261.63 Hz (middle C)', () => {
    expect(noteToFreq('C4')).toBeCloseTo(261.63, 1);
  });

  it('returns E2 ≈ 82.41 Hz', () => {
    expect(noteToFreq('E2')).toBeCloseTo(82.41, 1);
  });

  it('handles sharp notes', () => {
    // F#2 = MIDI 42, freq ≈ 92.50
    expect(noteToFreq('F#2')).toBeCloseTo(92.50, 0);
  });

  it('handles flat aliases (Bb)', () => {
    // Bb2 = A#2 = MIDI 46, freq ≈ 116.54
    expect(noteToFreq('Bb2')).toBeCloseTo(116.54, 0);
  });

  it('handles Eb alias', () => {
    // Eb3 = D#3
    expect(noteToFreq('Eb3')).toBeCloseTo(noteToFreq('D#3'), 2);
  });

  it('returns default C2 freq for null', () => {
    expect(noteToFreq(null)).toBeCloseTo(65.41, 1);
  });

  it('returns default C2 freq for undefined', () => {
    expect(noteToFreq(undefined)).toBeCloseTo(65.41, 1);
  });

  it('returns default C2 freq for invalid note name', () => {
    expect(noteToFreq('X9')).toBeCloseTo(65.41, 1);
  });

  it('returns consistent values for enharmonic equivalents', () => {
    expect(noteToFreq('C#3')).toBeCloseTo(noteToFreq('Db3'), 2);
    expect(noteToFreq('G#3')).toBeCloseTo(noteToFreq('Ab3'), 2);
  });
});

describe('BASS_NOTES', () => {
  it('has 24 entries (C2 through B3)', () => {
    expect(BASS_NOTES).toHaveLength(24);
  });

  it('starts with C2', () => {
    expect(BASS_NOTES[0]).toBe('C2');
  });

  it('ends with B3', () => {
    expect(BASS_NOTES[BASS_NOTES.length - 1]).toBe('B3');
  });
});

describe('PAD_NOTES', () => {
  it('has 36 entries (C3 through B5)', () => {
    expect(PAD_NOTES).toHaveLength(36);
  });

  it('starts with C3', () => {
    expect(PAD_NOTES[0]).toBe('C3');
  });

  it('ends with B5', () => {
    expect(PAD_NOTES[PAD_NOTES.length - 1]).toBe('B5');
  });
});

describe('CHORD_INTERVALS', () => {
  it('has expected chord types', () => {
    const types = Object.keys(CHORD_INTERVALS);
    expect(types).toContain('none');
    expect(types).toContain('maj');
    expect(types).toContain('min');
    expect(types).toContain('maj7');
    expect(types).toContain('min7');
    expect(types).toContain('dom7');
    expect(types).toContain('sus2');
    expect(types).toContain('sus4');
    expect(types).toContain('dim');
    expect(types).toContain('aug');
  });

  it('none is just root [0]', () => {
    expect(CHORD_INTERVALS.none).toEqual([0]);
  });

  it('major is [0, 4, 7]', () => {
    expect(CHORD_INTERVALS.maj).toEqual([0, 4, 7]);
  });

  it('minor is [0, 3, 7]', () => {
    expect(CHORD_INTERVALS.min).toEqual([0, 3, 7]);
  });

  it('all intervals are arrays of numbers', () => {
    for (const [_key, intervals] of Object.entries(CHORD_INTERVALS)) {
      expect(Array.isArray(intervals)).toBe(true);
      for (const n of intervals) {
        expect(typeof n).toBe('number');
      }
    }
  });
});
