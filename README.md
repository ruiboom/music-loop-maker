# DRUM MACHINE

A browser-based drum machine with 10 instruments, 16-step sequencing, per-channel effects, synthesizer editors, and song arrangement — built entirely with vanilla JavaScript and the Web Audio API.

## Quick Start

```bash
cd server && npm install && npm run dev
```

Open **http://localhost:3000**. Click anywhere on the page to initialize the audio engine.

## User Guide

### Transport Controls

| Control | Action |
|---------|--------|
| **PLAY / STOP** | Start or stop the sequencer (also **Spacebar**) |
| **BPM** | Tempo from 60 to 200 BPM |
| **SWING** | Swing amount from 0% to 75% (offbeat delay) |

### Step Grid

The main grid is 10 rows (instruments) by 16 columns (steps).

- **Click** a cell to toggle it on/off
- **Shift + Click** an active cell to cycle velocity (soft / medium / hard)
- **Right-click** an active cell to open the **Step Editor** popup:
  - **Velocity** selector (soft / medium / hard)
  - **Probability** slider (0-100%) — the step fires randomly at that chance
  - **Ratchet** buttons (1-4x) — subdivides the step into rapid retriggered hits
  - **Note** selector (bass synth and pad synth rows only)
  - **Chord** selector (pad synth row only)

Visual indicators:
- Brightness reflects velocity level
- Dashed border = probability below 100%
- Badge (2x / 3x / 4x) = ratchet active

### Instruments

| # | Name | Notes |
|---|------|-------|
| 0 | Kick | |
| 1 | Snare | |
| 2 | Closed Hi-Hat | Chokes open hi-hat |
| 3 | Open Hi-Hat | Choked by closed hi-hat |
| 4 | Clap | |
| 5 | Tom Low | |
| 6 | Tom High | |
| 7 | Ride | |
| 8 | Bass Synth | Melodic — per-step note (C2-B3) |
| 9 | Pad Synth | Polyphonic — per-step note + chord type |

### Mixer

Each instrument row has:
- **Volume fader** — per-pattern channel volume
- **Mute / Solo** buttons
- **Sound set** dropdown (instruments 0-7) — switch between Default, TR-909, TR-808, Lo-Fi, Acoustic, FM Synth
- **Sample** button — load a custom .wav/.mp3 sample to replace the synth
- **FX** button — open the per-channel effects rack

### Effects Rack

Click the **FX** button on any mixer row (or the master bus) to open its effects rack. Available modules:

| Effect | Parameters |
|--------|-----------|
| Reverb | Mix, Decay |
| Delay | Time, Feedback, Mix |
| Compressor | Threshold, Ratio |
| Distortion | Drive, Mix |
| Valve | Drive, Tone, Mix |
| Bitcrusher | Bit Depth, Sample Rate |
| Chorus | Rate, Depth, Mix |
| Flanger | Rate, Depth, Feedback, Mix |
| Phaser | Rate, Depth, Stages |
| Auto-Pan | Rate, Depth |
| Pitch Shift | Semitones |

Each effect card has:
- Parameter sliders
- **Bypass** toggle (dry/wet crossfade, no graph rebuild)
- **Remove** button

### Bass Synth Editor

Click the instrument label for the Bass Synth row to open the full synth editor:
- **Waveform**: Saw, Square, Triangle, Sine
- **Amp ADSR**: Attack, Decay, Sustain, Release
- **Filter**: Low-pass / High-pass / Band-pass with cutoff, resonance, and filter ADSR
- **LFO**: Rate, depth, destination routing
- **Unison / Detune** and **Glide** (portamento)
- **8 factory presets**: Saw Bass, Sub Bass, Acid, Reese, Pluck, Wobble, Sine Lead, Thick Square

### Pad Synth Editor

Click the instrument label for the Pad Synth row:
- Same subtractive synth controls as the bass editor
- **Per-step chord types**: none, maj, min, maj7, min7, dom7, sus2, sus4, dim, aug
- **Arpeggiator**: subdivision (1/4, 1/8, 1/16, 1/8T), pattern (up / down / up-down / random), octave range (1-3)
- **8 factory presets**: Lush Strings, Warm Pad, Crystal, Ambient, Brass Stab, Choir, Glass Keys, Space Wash

### Patterns

- **8 pattern slots** — click a number to switch patterns
- **Copy** the current pattern to another slot
- **Clear** the current pattern
- **Chain mode** — sequence up to 32 pattern slots for longer loops

### Song / Arrangement Mode

A higher-level sequencer that plays patterns in order:
- **SONG** toggle enables arrangement mode (disables chain mode)
- **LOOP** toggle — loop the arrangement or stop at the end
- **Add blocks** with the **+** button — each block is a pattern (1-8) repeated for 1-16 bars
- Click a block to select it, then adjust bar count or delete
- Click the pattern number on a block to cycle through patterns
- Current block highlights during playback

### Performance Pads

MPC-style trigger pads below the grid:
- **Click** = medium velocity, **Shift + Click** = hard, **Ctrl/Cmd + Click** = soft
- **Right-click** a pad to select it as the active track
- **Keyboard**: `Z X C V B N M , . /` maps to pads 0-9
- **REC mode**: arm recording, start playback, then hit pads — notes are quantized to the nearest step and written into the grid

### Track Control Surface

Displayed below the pads for the currently selected track:
- **VOL** knob — channel volume (0 to 1)
- **PAN** knob — stereo pan (-1 left to +1 right, center detent)
- **DECAY** knob — envelope time multiplier (0.25x to 4x, center = 1x)
- **TUNE** knob — pitch offset (-12 to +12 semitones, center = 0)
- **Waveform display** — real-time oscilloscope via AnalyserNode

Knob interaction: drag vertically, scroll wheel, double-click to reset, Shift + drag for fine control.

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| **Space** | Play / Stop |
| **1-9** | Select track 1-9 (when KBD mode is on) |
| **Q W E R T Y U I / A S D F G H J K** | Toggle steps 1-16 for active track |
| **Z X C V B N M , . /** | Trigger performance pads 0-9 |

Toggle the **KBD** button in the header to enable keyboard grid control.

### Themes

Three visual themes accessible from the header:
- **Dark** (default)
- **Light**
- **Psychedelic** — cycling hue animation across all accent colors

### File I/O

- **Export** — save the entire project as a JSON file (all patterns, effects, synth params, song arrangement, sound sets, tuning, pan, decay)
- **Import** — load a previously exported JSON file (backward compatible with older format versions)
- **Audio Export** — render the current pattern/chain/song to a downloadable WAV or MP3

---

## Application Architecture

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Vanilla HTML / CSS / JavaScript (ES modules, no bundler) |
| Backend | Node.js + Express (static file server only) |
| Audio | Web Audio API (synthesized drums + optional sample loading) |
| Testing | Vitest (unit tests), ESLint v9 (linting) |

### High-Level Architecture

```
Browser
├── index.html
├── CSS modules (main, grid, controls, effects-rack, synth-editor, ...)
└── JS modules (ES import/export via <script type="module">)
    ├── State layer      → state.js (pub/sub store)
    ├── Audio layer      → audio-engine.js, instruments.js, synth-*.js, effects-rack.js
    ├── UI layer         → ui-grid.js, ui-mixer.js, ui-transport.js, ...
    └── I/O layer        → file-io.js, audio-export.js, sample-loader.js

Server (Express)
└── Serves public/ as static files on port 3000
```

### State Management

All application state lives in a centralized pub/sub store (`state.js`):

- **`getState()`** — read current state
- **`setState(patch)`** — merge a partial update and notify subscribers
- **`subscribe(listener)`** — register a callback for state changes

Every module reads and writes through this store. UI modules subscribe to state changes and re-render only when relevant data changes (change-detection guards prevent unnecessary work).

### Audio Engine

The audio engine (`audio-engine.js`) uses a **lookahead scheduler** pattern:

1. A `setTimeout` loop runs every ~25ms
2. It looks ahead ~100ms into the future using `AudioContext.currentTime`
3. Steps that fall within the lookahead window are scheduled with precise Web Audio timing
4. Step times are computed from an **absolute start time** (never accumulated deltas)

This ensures sample-accurate timing regardless of JavaScript timer jitter.

### Audio Signal Flow

```
Per Channel:
  [Synth/Sample] → instrumentGain → [Effect Chain] → effectSend → panNode → masterGain

Master Bus:
  masterGain → [Master Effect Chain] → masterSend → AudioContext.destination

Parallel Taps:
  instrumentGain → analyserNode (waveform visualization, does not affect signal)
```

### Effect Chain Architecture

Each channel (and the master bus) has an independent, ordered effect chain managed by `effects-rack.js`:

```
instrumentGain → [module1.input → module1.output] → [module2.input → module2.output] → effectSend
```

When modules are added or removed, `rebuildChain()` reconnects the Web Audio graph. Each module follows a uniform factory interface:

```js
factory(audioContext) => {
  type,        // string identifier
  input,       // AudioNode — connect sources here
  output,      // AudioNode — connects to next module or effectSend
  bypassed,    // boolean
  bypass(),    // toggle dry/wet crossfade
  getParams(), // read current parameters
  setParams(), // update parameters
  paramDefs,   // parameter metadata for UI generation
  destroy()    // cleanup (disconnect nodes, stop oscillators)
}
```

### Module Map

```
public/js/
├── main.js                  App bootstrap — wires all modules
├── state.js                 Pub/sub store, state shape, INSTRUMENT_DEFS
│
├── audio-engine.js          AudioContext, gain graph, lookahead scheduler
├── sequencer.js             Play/stop/togglePlayback, spacebar binding
├── instruments.js            Unified trigger() dispatch, sample/synth registry
├── sample-loader.js         Fetch/decode/cache audio samples + playSample()
├── audio-export.js          Offline rendering to WAV/MP3
├── audio-utils.js           Shared audio utility functions
│
├── synth-drums.js           8 default drum synth generator functions
├── synth-bass-engine.js     Subtractive bass synth engine
├── synth-pad-engine.js      Polyphonic pad synth engine + arpeggiator
├── synth-voice.js           Shared voice graph builder (bass + pad)
├── synth-presets.js         Bass synth factory presets
├── pad-presets.js           Pad synth factory presets
├── hihat-choke.js           Shared hi-hat choke group logic
├── sound-sets.js            Sound set registry (Default/909/808/Lo-Fi/Acoustic/FM)
├── music-utils.js           Note/frequency/MIDI conversion utilities
│
├── effects-rack.js          Per-channel effect chain management + state sync
├── effects/
│   ├── fx-registry.js       Module type → factory registry
│   ├── fx-reverb.js         Convolver reverb
│   ├── fx-delay.js          Feedback delay
│   ├── fx-compressor.js     Dynamics compressor
│   ├── fx-distortion.js     Waveshaper distortion
│   ├── fx-valve.js          Tube-style valve saturation
│   ├── fx-bitcrusher.js     Bit depth + sample rate reduction
│   ├── fx-chorus.js         Modulated delay chorus
│   ├── fx-flanger.js        Short modulated delay flanger
│   ├── fx-phaser.js         Multi-stage allpass phaser
│   ├── fx-autopan.js        LFO-driven auto-panner
│   ├── fx-pitch.js          Pitch shifter
│   ├── fx-pan.js            Static pan
│   └── fx-utils.js          Shared FX utilities
│
├── synths/
│   ├── synth-909.js         TR-909 drum variants
│   ├── synth-808.js         TR-808 drum variants
│   ├── synth-lofi.js        Lo-Fi drum variants
│   ├── synth-acoustic.js    Acoustic drum variants
│   └── synth-fm.js          FM synthesis drum variants
│
├── ui-grid.js               Step grid UI
├── ui-mixer.js              Mixer channel strips
├── ui-effects-rack.js       Effects rack panel UI
├── ui-transport.js          Transport bar (play, BPM, swing)
├── ui-patterns.js           Pattern bank + chain editor
├── ui-song.js               Song / arrangement mode UI
├── ui-synth-editor.js       Bass synth editor modal
├── ui-pad-editor.js         Pad synth editor modal
├── ui-synth-shared.js       Shared synth editor UI utilities
├── ui-track-surface.js      Track control surface (knobs + waveform)
├── ui-knob.js               Reusable rotary knob component
├── performance-pads.js      MPC-style performance pads + REC mode
├── keyboard-grid.js         Keyboard step control (QWERTY layout)
├── theme.js                 Dark/Light/Psychedelic theme switcher
├── file-io.js               JSON project export/import
└── resample.js              Audio resampling utility
```

### Initialization Flow

```
DOMContentLoaded
├── addEventListener('click', ensureAudio, { once: true })
├── initGrid(#grid-container)
├── initTransport(#transport-container)
├── initMixer(#mixer-container)
├── initEffectsRackUI(#mixer-container)
├── initPatterns(#patterns-container)
├── initSong(#song-container)
├── initFileIO(#file-io-container)
├── initPerformancePads(#pads-container)
└── initTrackSurface(#track-surface-container)

First user click → ensureAudio():
├── initAudioEngine()     ← AudioContext + gain graph + pan/analyser nodes
├── initEffectsRack()     ← empty chains per instrument
└── initSequencer()       ← spacebar handler
```

Audio is deferred to the first click because browsers require a user gesture to create an `AudioContext`.

### Data Format

Project files use JSON (currently format version 6). The schema includes:

- `version` — format version for backward compatibility
- `bpm`, `swing` — transport settings
- `patterns[]` — array of 8 patterns, each with per-instrument step data
- `currentPattern`, `chain` — pattern selection and chain sequence
- `song` — arrangement mode data (blocks of pattern + bar count)
- `effects{}` — per-channel effect configuration
- `masterEffects[]` — master bus effect configuration
- `synthParams` — bass synth editor parameters
- `padSynthParams` — pad synth editor parameters
- `soundSets{}` — per-instrument sound set selection
- `tuning{}`, `decayMod{}` — per-instrument global modifiers

Import is backward compatible with versions 1-5 (missing fields receive sensible defaults).

### Development

```bash
# Run dev server
npm run dev

# Run unit tests
npm test

# Run tests in watch mode
npm run test:watch

# Lint
npm run lint

# Lint with auto-fix
npm run lint:fix
```

## License

Private project.
