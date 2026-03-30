// Load, decode, and cache audio samples

const bufferCache = new Map();

export async function loadSample(audioContext, url) {
  if (bufferCache.has(url)) return bufferCache.get(url);

  const response = await fetch(url);
  const arrayBuffer = await response.arrayBuffer();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
  bufferCache.set(url, audioBuffer);
  return audioBuffer;
}

export async function loadSampleFromFile(audioContext, file) {
  const arrayBuffer = await file.arrayBuffer();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
  return audioBuffer;
}

export function playSample(audioContext, buffer, destination, time, velocity) {
  const VELOCITY_GAIN = [0.33, 0.66, 1.0];
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(VELOCITY_GAIN[velocity], time);
  source.connect(gain);
  gain.connect(destination);
  source.start(time);
}
