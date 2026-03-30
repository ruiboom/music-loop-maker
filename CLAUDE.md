# Drum Machine Project

## Overview
A 10-instrument, 16-step browser-based drum machine with a per-channel effects rack.

## Tech Stack
- **Frontend:** Vanilla HTML/JS/CSS (ES modules, no bundler)
- **Backend:** Node.js/Express static file server
- **Audio:** Web Audio API (synthesized drums + optional sample loading)

## Architecture
- `server/` — Express server serving static files (port 3000)
- `public/` — All frontend code (HTML, CSS, JS modules)
- `public/js/` — ES modules with single-responsibility (state, audio, UI)
- `public/css/` — Separate CSS files by concern (grid, controls, effects-rack, animations)

## Key Conventions
- **State management:** Custom pub/sub store in `state.js` — all modules read/write through `getState()`/`setState()`/`subscribe()`
- **Audio scheduling:** Lookahead scheduler pattern (setTimeout + AudioContext.currentTime) — never accumulate deltas, compute from absolute start time
- **UI modules:** Each exports `init(containerElement)` — creates DOM, attaches listeners, subscribes to state
- **No frameworks/libraries** on the frontend — vanilla JS only
- **ES modules** (`import`/`export`) — loaded via `<script type="module">`

## Instruments (indices 0-9)
0: Kick, 1: Snare, 2: Closed HH, 3: Open HH, 4: Clap, 5: Tom Low, 6: Tom High, 7: Ride, 8: Bass Synth, 9: Pad Synth

## Bass Synth
- Melodic channel with per-step `note` field (C2-B3, 24 notes)
- Two modes: SAW (filtered sawtooth) and SUB (sine sub bass), togglable in mixer
- Click inactive step = activate at C2; click active step = open note selector dropdown
- Right-click / shift+click = cycle note chromatically
- Step data: `{ active, velocity, note: 'C2', probability: 1.0, ratchet: 1 }`

## Velocity
3 levels: 0 = soft (0.33 gain), 1 = medium (0.66 gain), 2 = hard (1.0 gain)

## Step Probability + Ratchets
- Each step has `probability` (float 0.0-1.0, default 1.0) and `ratchet` (int 1-4, default 1)
- Probability: random gate — step fires only if `Math.random() < probability`
- Ratchet: subdivides the step duration into N evenly-spaced triggers (e.g. 3× = triplet retrigger)
- Both applied in `scheduleStep()` (audio-engine.js) and offline export (audio-export.js)
- UI: right-click active step → unified step editor popup with velocity, probability slider, ratchet buttons
- Visual: dashed border on reduced-probability steps, "2×"/"3×"/"4×" badge on ratcheted steps

## Performance Pads
- MPC-style trigger pads for all 10 instruments, rendered below the grid section
- Click = medium velocity, Shift+click = hard, Ctrl/Cmd+click = soft
- Right-click pad = select as active track (`state.selectedTrack`)
- Keyboard mapping: Z-X-C-V-B-N-M-<->-/ for pads 0-9 (bottom keyboard row)
- **REC mode:** When armed + playing, pad hits are quantized to nearest step and written into the sequencer grid
- Quantization uses `getPatternStartTime()` from audio-engine.js to compute elapsed time within pattern cycle
- Pads flash with velocity-dependent brightness on trigger; also flash on sequencer playback hits
- Bass pad uses green accent, Pad synth uses amber accent (matches grid step colors)
- Selected pad highlighted with accent border + glow
- `state.selectedTrack` (string, instrument id) unifies track selection across mixer, pads, and keyboard-grid

## Track Control Surface
- Below pads section. Shows rotary knobs for selected track (`state.selectedTrack`).
- **VOL knob** — reads/writes `instrument.volume` (per-pattern, 0-1)
- **PAN knob** — reads/writes `instrument.pan` (per-pattern, -1 to +1, center detent at 0)
- **DECAY knob** — reads/writes `state.decayMod[id]` (global, 0.25x to 4x, center detent at 1x)
- **TUNE knob** — reads/writes `state.tuning[id]` (global, -12 to +12 semitones, center detent at 0)
- **Waveform display** — small canvas using per-instrument `AnalyserNode`, animates with `requestAnimationFrame`
- Knob interaction: mouse drag (vertical), wheel, double-click to reset, shift+drag for fine control
- Reusable `createKnob()` in `ui-knob.js` with CSS rotation indicator
- Tune: samples use `playbackRate`, default drums use freq multiplication, bass/pad use detune/MIDI offset
- Decay: multiplies all envelope time offsets in default drum synths
- Pan: `StereoPannerNode` per instrument between effectSend and masterGain
- AnalyserNode tapped off instrumentGain (parallel, doesn't affect signal chain)
- Sound set variants (909/808/etc.) accept but currently ignore tune/decayMod (graceful fallback)

## Song / Arrangement Mode
- Advanced pattern sequencing mode that supersedes chain mode
- **State:** `state.song` with `enabled`, `arrangement` (array of `{ patternIndex, bars }`), `position`, `loop`
- **Mutually exclusive with chain mode** — enabling song disables chain and vice versa
- **Arrangement blocks:** Each block specifies a pattern (1-8) and a bar count (1-16)
- **Playback:** Engine tracks bars within current arrangement entry, advances to next block when bars complete
- **Loop toggle:** When on, song restarts from beginning; when off, playback stops at end
- **UI:** SONG toggle + LOOP toggle + horizontal timeline of colored blocks + add/remove buttons
- Click block to select → shows bar count +/- controls and delete button
- Click pattern number to cycle through patterns 1-8
- During playback, current block highlights with amber border
- When song mode is on, the chain section in patterns UI is hidden
- **Audio export:** Expands arrangement into flat pattern list (each entry repeated `bars` times)
- **File I/O:** `song` saved/loaded in JSON export (backward compat: defaults to disabled empty arrangement)

## Audio Routing
### Per channel
```
[synth/sample] → instrumentGains[id] → [effect chain] → effectSends[id] → panNodes[id] → masterGain
                                       ↓ (parallel)
                                  analyserNodes[id]
```
- `instrumentGains[id]` — per-channel GainNode controlled by mixer volume fader
- `effectSends[id]` — post-FX passthrough GainNode (gain=1.0)
- `panNodes[id]` — StereoPannerNode (pan controlled by `instrument.pan` per-pattern)
- `analyserNodes[id]` — AnalyserNode tapped off instrumentGain for waveform visualization
- When FX chain is empty, instrumentGain connects directly to effectSend (no-op passthrough)
- When FX modules are present, they splice between instrumentGain and effectSend

### Master bus
```
masterGain → [master FX chain] → masterSend → destination
```
- `masterGain` — master volume fader (controlled by `state.masterVolume`)
- `masterSend` — post-master-FX GainNode (gain=1.0), always connected to destination
- Master FX chain uses the same module factories as per-channel chains
- Master effects are global (top-level `state.masterEffects`), not per-pattern
- Pass `'master'` as instrumentId to all effects-rack API functions

### Audio Engine Exports (`audio-engine.js`)
- `getAudioContext()` — the shared AudioContext
- `getInstrumentGain(id)` — pre-FX gain node for a channel
- `getEffectSend(id)` — post-FX gain node for a channel
- `getMasterGain()` — master output gain node
- `getMasterSend()` — post-master-FX gain node (→ destination)
- `getPatternStartTime()` — timestamp of pattern start (for recording quantization)
- `getPanNode(id)` — StereoPannerNode for a channel
- `getAnalyserNode(id)` — AnalyserNode for a channel (waveform visualization)

## Effects Rack

### Architecture
Each channel has an independent effect chain managed by `effects-rack.js`. The chain is an ordered array of effect module instances. When modules are added/removed, `rebuildChain(instrumentId)` reconnects the Web Audio graph:

```
instrumentGain → [module1.input → module1.output] → [module2.input → ...] → effectSend
```

### Effect Module Interface
A module factory function receives `(audioContext)` and must return:
```js
{
  type: string,       // e.g. 'delay', 'reverb', 'distortion'
  input: AudioNode,   // entry point (connect sources here)
  output: AudioNode,  // exit point (connects to next module or effectSend)
  destroy: Function,  // cleanup (disconnect nodes, stop oscillators, etc.)
}
```

### Effects Rack API (`effects-rack.js`)
- `initEffectsRack()` — initializes empty chains for all instruments
- `getEffectChain(instrumentId)` — returns the array of active effect module instances
- `addEffect(instrumentId, moduleFactory, position?)` — creates and inserts a module
- `removeEffect(instrumentId, position)` — removes and destroys a module
- `rebuildChain(instrumentId)` — reconnects the Web Audio node graph for a channel

### State
Each instrument has an `effects: []` array in state (Array of `{ type: string, params: {} }`). This persists effect configuration across patterns for future serialization.

### Available Effect Modules (`public/js/effects/`)
All modules follow the same factory interface: `(audioContext) => { type, input, output, bypassed, bypass(), getParams(), setParams(), paramDefs, destroy() }`

- **Reverb** (`fx-reverb.js`) — ConvolverNode with synthesized impulse response. Params: mix (0-100%), decay (0.1-5.0s)
- **Delay** (`fx-delay.js`) — Feedback delay line. Params: time (10-1000ms), feedback (0-95%), mix (0-100%)
- **Compressor** (`fx-compressor.js`) — Native DynamicsCompressorNode wrapper. Params: threshold (-60 to 0dB), ratio (1-20:1)
- **Registry** (`fx-registry.js`) — Maps type strings to factories via `FX_MODULES` array and `getModuleByType()`

### Bypass Architecture
Each module uses dry/wet crossfade GainNodes. Bypass sets dry=1/wet=0 without triggering `rebuildChain`. Input/output are stable references.

### Effects Rack API (`effects-rack.js`)
- `initEffectsRack()` — initializes empty chains for all instruments
- `getEffectChain(instrumentId)` — returns the array of active effect module instances
- `addEffect(instrumentId, moduleFactory, position?)` — creates and inserts a module, syncs to state
- `removeEffect(instrumentId, position)` — removes and destroys a module, syncs to state
- `rebuildChain(instrumentId)` — reconnects the Web Audio node graph for a channel
- `updateEffectParams(instrumentId, position, params)` — updates module params + syncs state
- `toggleEffectBypass(instrumentId, position)` — toggles bypass + syncs state
- `restoreEffectsFromState(instrumentId, effectsArray)` — rebuilds chain from serialized data (used by import)

### UI (`ui-effects-rack.js`)
- FX button on each mixer row toggles an expandable rack panel below the row
- Only one rack panel open at a time (clicking another closes the current)
- Panel shows effect cards with param sliders, bypass toggle, remove button
- "+" button opens a picker dropdown to add Reverb, Delay, or Compressor
- `fx-btn--has-effects` class applied when channel has loaded effects

### CSS (`effects-rack.css`)
- `.fx-btn` — mixer row button, `.fx-btn--open` when panel is active, `.fx-btn--has-effects` when modules loaded
- `.effects-rack-panel` — expandable panel below mixer row (flex-wrap, position relative)
- `.fx-card` / `.fx-card-header` / `.fx-card-label` / `.fx-card-bypass` / `.fx-card-remove` — effect module card
- `.fx-card-params` / `.fx-param-group` / `.fx-param-slider` / `.fx-param-value` — parameter controls
- `.fx-picker-dropdown` / `.fx-picker-option` — module picker menu

## File Map
| File | Purpose |
|------|---------|
| `public/js/main.js` | App bootstrap — wires all modules |
| `public/js/state.js` | Pub/sub store, state shape, INSTRUMENT_DEFS |
| `public/js/audio-engine.js` | AudioContext, gain graph, lookahead scheduler |
| `public/js/instruments.js` | Unified trigger() dispatch, sample/synth registry |
| `public/js/synth-drums.js` | All 9 synth generator functions |
| `public/js/sample-loader.js` | Fetch/decode/cache + playSample() |
| `public/js/effects-rack.js` | Per-channel effect chain management + state sync |
| `public/js/effects/fx-reverb.js` | Reverb module factory (ConvolverNode) |
| `public/js/effects/fx-delay.js` | Digital delay module factory (feedback delay) |
| `public/js/effects/fx-compressor.js` | Compressor module factory (DynamicsCompressorNode) |
| `public/js/effects/fx-registry.js` | Module type → factory registry |
| `public/js/sequencer.js` | Play/stop/togglePlayback + spacebar |
| `public/js/ui-grid.js` | Step grid UI |
| `public/js/ui-mixer.js` | Mixer channel strips (volume, mute, solo, sample, FX) |
| `public/js/ui-effects-rack.js` | Effects rack panel UI |
| `public/js/ui-transport.js` | Transport bar (play, BPM, swing) |
| `public/js/ui-patterns.js` | Pattern bank + chain editor |
| `public/js/ui-song.js` | Song / arrangement mode UI |
| `public/js/performance-pads.js` | MPC-style performance pads with REC mode |
| `public/js/ui-track-surface.js` | Track control surface (knobs + waveform) |
| `public/js/ui-knob.js` | Reusable rotary knob component |
| `public/js/file-io.js` | JSON export/import |
| `public/css/main.css` | Design tokens, global styles |
| `public/css/grid.css` | Step grid styles |
| `public/css/controls.css` | Transport, mixer, patterns, chain |
| `public/css/effects-rack.css` | FX button + rack panel styles |
| `public/css/performance-pads.css` | Performance pads styles |
| `public/css/song.css` | Song / arrangement mode styles |
| `public/css/animations.css` | Keyframe animations |

## Init Flow
```
DOMContentLoaded
  ├─ addEventListener('click', ensureAudio, { once: true })
  ├─ initGrid(#grid-container)
  ├─ initTransport(#transport-container)
  ├─ initMixer(#mixer-container)
  ├─ initEffectsRackUI(#mixer-container)
  ├─ initPatterns(#patterns-container)
  ├─ initSong(#song-container)
  ├─ initFileIO(#file-io-container)
  ├─ initPerformancePads(#pads-container)
  └─ initTrackSurface(#track-surface-container)

First user click → ensureAudio():
  ├─ initAudioEngine()    ← AudioContext + gain graph + effectSend nodes
  ├─ initEffectsRack()    ← empty chains per instrument
  └─ initSequencer()      ← spacebar handler
```

## Running the App
```bash
cd server && npm install && npm run dev
# Opens at http://localhost:3000
```

## Environment
- `server/.env` can optionally set `PORT` (defaults to 3000)
