// Shared hi-hat choke coordination
// All sound set hi-hat functions use these instead of module-local state,
// so choking works even when closed/open hats use different sound sets.

let openHiHatGain = null;

export function registerOpenHiHat(gainNode) {
  openHiHatGain = gainNode;
}

export function chokeOpenHiHat(time) {
  if (openHiHatGain) {
    try {
      openHiHatGain.gain.cancelScheduledValues(time);
      openHiHatGain.gain.setValueAtTime(openHiHatGain.gain.value, time);
      openHiHatGain.gain.exponentialRampToValueAtTime(0.001, time + 0.01);
    } catch (_) { /* already stopped */ }
    openHiHatGain = null;
  }
}
