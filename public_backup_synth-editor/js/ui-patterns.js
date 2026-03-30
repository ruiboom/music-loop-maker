// Pattern bank (8 slots), copy/clear, chain editor

import { getState, setState, subscribe, createDefaultPattern } from './state.js';

export function initPatterns(container) {
  container.classList.add('patterns');
  buildPatterns(container);
}

function buildPatterns(container) {
  container.innerHTML = '';

  // ── Pattern bank buttons ──
  const bankLabel = document.createElement('div');
  bankLabel.className = 'label';
  bankLabel.textContent = 'PATTERNS';

  const bank = document.createElement('div');
  bank.className = 'patterns-bank';

  for (let i = 0; i < 8; i++) {
    const btn = document.createElement('button');
    btn.className = 'pattern-btn';
    btn.textContent = i + 1;
    btn.dataset.index = i;
    btn.addEventListener('click', () => {
      setState({ currentPatternIndex: i });
    });
    bank.appendChild(btn);
  }

  // ── Actions: Copy, Clear ──
  const actions = document.createElement('div');
  actions.className = 'patterns-actions';

  const copyBtn = document.createElement('button');
  copyBtn.className = 'btn';
  copyBtn.textContent = 'Copy';
  copyBtn.addEventListener('click', () => {
    const state = getState();
    const source = state.patterns[state.currentPatternIndex];
    // Find first empty-ish slot (or next slot)
    const targetIndex = (state.currentPatternIndex + 1) % 8;
    const patterns = [...state.patterns];
    patterns[targetIndex] = JSON.parse(JSON.stringify(source));
    patterns[targetIndex].id = targetIndex;
    patterns[targetIndex].name = `Pattern ${targetIndex + 1}`;
    setState({ patterns, currentPatternIndex: targetIndex });
  });

  const clearBtn = document.createElement('button');
  clearBtn.className = 'btn';
  clearBtn.textContent = 'Clear';
  clearBtn.addEventListener('click', () => {
    const state = getState();
    const patterns = [...state.patterns];
    patterns[state.currentPatternIndex] = createDefaultPattern(state.currentPatternIndex);
    setState({ patterns });
  });

  actions.append(copyBtn, clearBtn);

  // ── Divider ──
  const divider = document.createElement('div');
  divider.className = 'patterns-divider';

  // ── Chain section ──
  const chainSection = document.createElement('div');
  chainSection.className = 'chain-section';

  const chainToggle = document.createElement('button');
  chainToggle.className = 'chain-toggle';
  chainToggle.textContent = 'CHAIN';
  chainToggle.addEventListener('click', () => {
    setState({ chainEnabled: !getState().chainEnabled });
  });

  const chainSlots = document.createElement('div');
  chainSlots.className = 'chain-slots';

  const chainAdd = document.createElement('button');
  chainAdd.className = 'chain-add';
  chainAdd.textContent = '+';
  chainAdd.addEventListener('click', () => {
    const state = getState();
    if (state.chain.length >= 32) return;
    setState({ chain: [...state.chain, state.currentPatternIndex] });
  });

  const chainRemove = document.createElement('button');
  chainRemove.className = 'chain-remove';
  chainRemove.textContent = '−';
  chainRemove.addEventListener('click', () => {
    const state = getState();
    if (state.chain.length <= 1) return;
    setState({ chain: state.chain.slice(0, -1) });
  });

  chainSection.append(chainToggle, chainSlots, chainAdd, chainRemove);

  container.append(bankLabel, bank, actions, divider, chainSection);

  // ── Subscribe ──
  subscribe((state) => {
    // Update pattern bank active state
    const buttons = bank.querySelectorAll('.pattern-btn');
    buttons.forEach((btn, i) => {
      btn.classList.toggle('pattern-btn--active', i === state.currentPatternIndex);
    });

    // Update chain toggle
    chainToggle.classList.toggle('chain-toggle--active', state.chainEnabled);

    // Rebuild chain slots
    chainSlots.innerHTML = '';
    for (let i = 0; i < state.chain.length; i++) {
      const slot = document.createElement('button');
      slot.className = 'chain-slot';
      slot.textContent = state.chain[i] + 1;
      if (state.chainEnabled && state.isPlaying && i === state.chainPosition) {
        slot.classList.add('chain-slot--playing');
      }
      // Click to change this slot's pattern
      slot.addEventListener('click', () => {
        const nextPattern = (state.chain[i] + 1) % 8;
        const newChain = [...state.chain];
        newChain[i] = nextPattern;
        setState({ chain: newChain });
      });
      chainSlots.appendChild(slot);
    }
  });
}
