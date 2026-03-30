// Shared audio utilities — canonical source for VELOCITY_GAIN, shouldPlay, noise buffer

export const VELOCITY_GAIN = [0.33, 0.66, 1.0];

// Shared white noise buffer (lazy singleton)
let noiseBuffer = null;

export function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const length = ctx.sampleRate * 2;
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

export function shouldPlay(instrument, allInstruments) {
  const anySoloed = allInstruments.some(i => i.soloed);
  if (anySoloed) return instrument.soloed && !instrument.muted;
  return !instrument.muted;
}

/**
 * Schedule disconnection of audio nodes after a source node finishes playing.
 * Prevents Web Audio node accumulation that causes sound degradation over time.
 *
 * @param {AudioScheduledSourceNode} sourceNode — the source whose `onended` triggers cleanup
 * @param  {...AudioNode} nodesToDisconnect — all intermediate nodes to disconnect
 */
export function scheduleDisconnect(sourceNode, ...nodesToDisconnect) {
  sourceNode.onended = () => {
    for (const node of nodesToDisconnect) {
      try { node.disconnect(); } catch (_) { /* already disconnected */ }
    }
  };
}
