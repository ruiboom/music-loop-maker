// Song / Arrangement mode UI

import { getState, setState, subscribe } from './state.js';

export function initSong(container) {
  container.classList.add('section', 'song-section');
  buildSong(container);
}

function buildSong(container) {
  container.innerHTML = '';

  // ── SONG toggle ──
  const songToggle = document.createElement('button');
  songToggle.className = 'song-toggle';
  songToggle.textContent = 'SONG';
  songToggle.addEventListener('click', () => {
    const state = getState();
    const enabling = !state.song.enabled;
    const updates = { song: { ...state.song, enabled: enabling } };
    // Mutually exclusive: enabling song disables chain
    if (enabling && state.chainEnabled) {
      updates.chainEnabled = false;
    }
    setState(updates);
  });

  // ── Loop toggle ──
  const loopToggle = document.createElement('button');
  loopToggle.className = 'song-loop-toggle';
  loopToggle.textContent = 'LOOP';
  loopToggle.title = 'Toggle song loop (on = restart from beginning, off = stop at end)';
  loopToggle.addEventListener('click', () => {
    const state = getState();
    setState({ song: { ...state.song, loop: !state.song.loop } });
  });

  // ── Timeline (arrangement blocks) ──
  const timeline = document.createElement('div');
  timeline.className = 'song-timeline';

  // ── Add block button ──
  const addBtn = document.createElement('button');
  addBtn.className = 'song-add';
  addBtn.textContent = '+';
  addBtn.title = 'Add current pattern to arrangement';
  addBtn.addEventListener('click', () => {
    const state = getState();
    const newEntry = { patternIndex: state.currentPatternIndex, bars: 1 };
    setState({
      song: {
        ...state.song,
        arrangement: [...state.song.arrangement, newEntry],
      },
    });
  });

  // ── Remove last block button ──
  const removeBtn = document.createElement('button');
  removeBtn.className = 'song-remove';
  removeBtn.textContent = '−';
  removeBtn.title = 'Remove last block from arrangement';
  removeBtn.addEventListener('click', () => {
    const state = getState();
    if (state.song.arrangement.length === 0) return;
    setState({
      song: {
        ...state.song,
        arrangement: state.song.arrangement.slice(0, -1),
      },
    });
  });

  // ── Label ──
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = 'SONG';

  container.append(label, songToggle, loopToggle, timeline, addBtn, removeBtn);

  // ── Selected block index for editing ──
  let selectedBlock = -1;

  // ── Subscribe ──
  let lastSong = null;
  let lastIsPlaying = null;

  subscribe((state) => {
    const song = state.song;

    // Update toggle states
    songToggle.classList.toggle('song-toggle--active', song.enabled);
    loopToggle.classList.toggle('song-loop-toggle--active', song.loop);

    // Show/hide controls based on song mode
    const controlsVisible = song.enabled;
    loopToggle.style.display = controlsVisible ? '' : 'none';
    timeline.style.display = controlsVisible ? '' : 'none';
    addBtn.style.display = controlsVisible ? '' : 'none';
    removeBtn.style.display = controlsVisible ? '' : 'none';

    // Rebuild timeline blocks only when song data changes
    if (song !== lastSong || state.isPlaying !== lastIsPlaying) {
      renderTimeline(timeline, song, state.isPlaying, selectedBlock, (idx) => {
        selectedBlock = idx;
        // Force re-render
        lastSong = null;
        const s = getState();
        // Trigger subscriber by touching song reference
        setState({ song: { ...s.song } });
      });
      lastSong = song;
      lastIsPlaying = state.isPlaying;
    }
  });
}

function renderTimeline(timeline, song, isPlaying, selectedBlock, onSelect) {
  timeline.innerHTML = '';

  if (song.arrangement.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'song-empty';
    empty.textContent = 'No blocks — press + to add patterns';
    timeline.appendChild(empty);
    return;
  }

  for (let i = 0; i < song.arrangement.length; i++) {
    const entry = song.arrangement[i];
    const block = document.createElement('div');
    block.className = 'song-block';

    // Color based on pattern index
    const hue = (entry.patternIndex * 45) % 360;
    block.style.setProperty('--block-hue', hue);

    // Highlight current playback position
    if (song.enabled && isPlaying && i === song.position) {
      block.classList.add('song-block--playing');
    }

    // Selected state
    if (i === selectedBlock) {
      block.classList.add('song-block--selected');
    }

    // Pattern number
    const patLabel = document.createElement('div');
    patLabel.className = 'song-block-pat';
    patLabel.textContent = entry.patternIndex + 1;

    // Bar count
    const barLabel = document.createElement('div');
    barLabel.className = 'song-block-bars';
    barLabel.textContent = entry.bars + (entry.bars === 1 ? ' bar' : ' bars');

    block.append(patLabel, barLabel);

    // Click to select
    block.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect(i === selectedBlock ? -1 : i);
    });

    // Click pattern label to cycle pattern
    patLabel.addEventListener('click', (e) => {
      e.stopPropagation();
      const state = getState();
      const arr = [...state.song.arrangement];
      arr[i] = { ...arr[i], patternIndex: (arr[i].patternIndex + 1) % 8 };
      setState({ song: { ...state.song, arrangement: arr } });
    });

    // Bar count controls (show when selected)
    if (i === selectedBlock) {
      const barControls = document.createElement('div');
      barControls.className = 'song-block-bar-controls';

      const minusBar = document.createElement('button');
      minusBar.className = 'song-bar-btn';
      minusBar.textContent = '−';
      minusBar.addEventListener('click', (e) => {
        e.stopPropagation();
        const state = getState();
        const arr = [...state.song.arrangement];
        if (arr[i].bars > 1) {
          arr[i] = { ...arr[i], bars: arr[i].bars - 1 };
          setState({ song: { ...state.song, arrangement: arr } });
        }
      });

      const plusBar = document.createElement('button');
      plusBar.className = 'song-bar-btn';
      plusBar.textContent = '+';
      plusBar.addEventListener('click', (e) => {
        e.stopPropagation();
        const state = getState();
        const arr = [...state.song.arrangement];
        if (arr[i].bars < 16) {
          arr[i] = { ...arr[i], bars: arr[i].bars + 1 };
          setState({ song: { ...state.song, arrangement: arr } });
        }
      });

      const deleteBlock = document.createElement('button');
      deleteBlock.className = 'song-bar-btn song-bar-btn--delete';
      deleteBlock.textContent = '×';
      deleteBlock.title = 'Remove this block';
      deleteBlock.addEventListener('click', (e) => {
        e.stopPropagation();
        const state = getState();
        const arr = state.song.arrangement.filter((_, idx) => idx !== i);
        onSelect(-1);
        setState({ song: { ...state.song, arrangement: arr } });
      });

      barControls.append(minusBar, plusBar, deleteBlock);
      block.appendChild(barControls);
    }

    timeline.appendChild(block);
  }
}
