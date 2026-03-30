// Load, decode, and cache audio samples

import { VELOCITY_GAIN } from './audio-utils.js';

const bufferCache = new Map();

export async function loadSample(audioContext, url) {
  if (bufferCache.has(url)) return bufferCache.get(url);

  try {
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    bufferCache.set(url, audioBuffer);
    return audioBuffer;
  } catch (e) {
    console.error('Failed to load sample:', url, e);
    return null;
  }
}

export async function loadSampleFromFile(audioContext, file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    return audioBuffer;
  } catch (e) {
    console.error('Failed to decode sample file:', file.name, e);
    return null;
  }
}

export function playSample(audioContext, buffer, destination, time, velocity, tune = 0) {
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  if (tune !== 0) {
    source.playbackRate.setValueAtTime(Math.pow(2, tune / 12), time);
  }
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(VELOCITY_GAIN[velocity], time);
  source.connect(gain);
  gain.connect(destination);
  source.start(time);
  // Disconnect gain node when sample finishes to prevent node accumulation
  source.onended = () => {
    try { gain.disconnect(); } catch (_) { /* already disconnected */ }
  };
}
