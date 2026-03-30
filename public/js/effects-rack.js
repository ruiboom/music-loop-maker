// Effects rack — per-channel and master effect chain management
//
// Audio routing per channel:
//   instrumentGain → [effect chain] → effectSend → masterGain
// Master bus routing:
//   masterGain → [master FX chain] → masterSend → destination

import { getAudioContext, getInstrumentGain, getEffectSend, getMasterGain, getMasterSend } from './audio-engine.js';
import { INSTRUMENT_DEFS, setState, updateCurrentPattern } from './state.js';
import { getModuleByType } from './effects/fx-registry.js';

// instrumentId (or 'master') -> Array of effect module instances
const chains = {};

function hasGlobalEffectType(type, excludeInstrumentId = null) {
  for (const [instrumentId, chain] of Object.entries(chains)) {
    if (instrumentId === excludeInstrumentId) continue;
    if (chain.some(fx => fx.type === type)) return true;
  }
  return false;
}

export function initEffectsRack() {
  for (const def of INSTRUMENT_DEFS) {
    chains[def.id] = [];
  }
  chains['master'] = [];
}

export function getEffectChain(instrumentId) {
  return chains[instrumentId] || [];
}

// Rebuild per-channel Web Audio connections
function rebuildChannelChain(instrumentId) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const instrumentGain = getInstrumentGain(instrumentId);
  const effectSend = getEffectSend(instrumentId);
  const chain = chains[instrumentId] || [];

  instrumentGain.disconnect();

  if (chain.length === 0) {
    instrumentGain.connect(effectSend);
    return;
  }

  instrumentGain.connect(chain[0].input);
  for (let i = 0; i < chain.length - 1; i++) {
    chain[i].output.disconnect();
    chain[i].output.connect(chain[i + 1].input);
  }
  chain[chain.length - 1].output.disconnect();
  chain[chain.length - 1].output.connect(effectSend);
}

// Rebuild master bus Web Audio connections
function rebuildMasterChain() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const masterGain = getMasterGain();
  const masterSend = getMasterSend();
  const chain = chains['master'] || [];

  masterGain.disconnect();

  if (chain.length === 0) {
    masterGain.connect(masterSend);
    return;
  }

  masterGain.connect(chain[0].input);
  for (let i = 0; i < chain.length - 1; i++) {
    chain[i].output.disconnect();
    chain[i].output.connect(chain[i + 1].input);
  }
  chain[chain.length - 1].output.disconnect();
  chain[chain.length - 1].output.connect(masterSend);
}

// Route to the correct rebuild function
export function rebuildChain(instrumentId) {
  if (instrumentId === 'master') {
    rebuildMasterChain();
  } else {
    rebuildChannelChain(instrumentId);
  }
}

// Sync per-channel effects to pattern state
function syncChannelEffectsToState(instrumentId) {
  const chain = chains[instrumentId] || [];
  const effectsData = chain.map(fx => ({
    type: fx.type,
    params: fx.getParams(),
    bypassed: fx.bypassed,
  }));
  updateCurrentPattern(pattern => ({
    ...pattern,
    instruments: pattern.instruments.map(inst =>
      inst.id === instrumentId ? { ...inst, effects: effectsData } : inst
    ),
  }));
}

// Sync master effects to top-level state
function syncMasterEffectsToState() {
  const chain = chains['master'] || [];
  const effectsData = chain.map(fx => ({
    type: fx.type,
    params: fx.getParams(),
    bypassed: fx.bypassed,
  }));
  setState({ masterEffects: effectsData });
}

// Route to the correct sync function
function syncEffectsToState(instrumentId) {
  if (instrumentId === 'master') {
    syncMasterEffectsToState();
  } else {
    syncChannelEffectsToState(instrumentId);
  }
}

// Add an effect module to a channel or master
export function addEffect(instrumentId, moduleFactory, position = -1) {
  const chain = chains[instrumentId];
  if (!chain) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  const effect = moduleFactory(ctx);
  if (effect.type === 'bitcrusher' && hasGlobalEffectType('bitcrusher')) {
    if (effect.destroy) effect.destroy();
    return null;
  }

  if (position < 0 || position >= chain.length) {
    chain.push(effect);
  } else {
    chain.splice(position, 0, effect);
  }

  rebuildChain(instrumentId);
  syncEffectsToState(instrumentId);
  return effect;
}

// Remove an effect module from a channel or master
export function removeEffect(instrumentId, position) {
  const chain = chains[instrumentId];
  if (!chain || position < 0 || position >= chain.length) return;

  const [removed] = chain.splice(position, 1);
  if (removed.destroy) removed.destroy();

  rebuildChain(instrumentId);
  syncEffectsToState(instrumentId);
}

// Update params on an effect and sync to state
export function updateEffectParams(instrumentId, position, params) {
  const chain = chains[instrumentId];
  if (!chain || !chain[position]) return;

  chain[position].setParams(params);
  syncEffectsToState(instrumentId);
}

// Toggle bypass on an effect and sync to state
export function toggleEffectBypass(instrumentId, position) {
  const chain = chains[instrumentId];
  if (!chain || !chain[position]) return;

  chain[position].bypass(!chain[position].bypassed);
  syncEffectsToState(instrumentId);
}

// Restore effect chains from serialized state (used by file import)
export function restoreEffectsFromState(instrumentId, effectsArray) {
  const ctx = getAudioContext();
  if (!ctx) return;

  // Destroy existing chain
  const chain = chains[instrumentId];
  if (chain) {
    for (const fx of chain) {
      if (fx.destroy) fx.destroy();
    }
    chain.length = 0;
  }

  // Rebuild from serialized data
  for (const fxData of effectsArray) {
    const reg = getModuleByType(fxData.type);
    if (!reg) continue;
    if (fxData.type === 'bitcrusher' && hasGlobalEffectType('bitcrusher', instrumentId)) {
      continue;
    }

    const effect = reg.factory(ctx);
    if (fxData.params) effect.setParams(fxData.params);
    effect.bypass(!!fxData.bypassed);
    chains[instrumentId].push(effect);
  }

  rebuildChain(instrumentId);
}
