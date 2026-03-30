// Shared music utilities — note names, MIDI conversion, frequency calculation

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTE_ALIASES = { 'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#' };

export function noteToMidi(noteName, defaultMidi = 60) {
  if (!noteName) return defaultMidi;
  let name = noteName.replace(/\d+$/, '');
  const octave = parseInt(noteName.match(/\d+$/)?.[0] ?? '3');
  if (NOTE_ALIASES[name]) name = NOTE_ALIASES[name];
  const semitone = NOTE_NAMES.indexOf(name);
  if (semitone === -1) return defaultMidi;
  return (octave + 1) * 12 + semitone;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function noteToFreq(noteName) {
  if (!noteName) return 65.41; // default C2
  const midi = noteToMidi(noteName, -1);
  if (midi === -1) return 65.41;
  return midiToFreq(midi);
}
