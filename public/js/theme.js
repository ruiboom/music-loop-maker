// Theme manager — dark (default), light, psychedelic

const THEMES = ['dark', 'light', 'psychedelic'];
const STORAGE_KEY = 'drum-machine-theme';

let psychedelicInterval = null;

export function initTheme(container) {
  const saved = localStorage.getItem(STORAGE_KEY) || 'dark';
  applyTheme(saved);

  const group = document.createElement('div');
  group.className = 'theme-switcher';

  for (const theme of THEMES) {
    const btn = document.createElement('button');
    btn.className = 'theme-btn';
    btn.dataset.theme = theme;
    btn.textContent = theme === 'dark' ? '\u263D' : theme === 'light' ? '\u2600' : '\u2738';
    btn.title = theme.charAt(0).toUpperCase() + theme.slice(1);
    btn.addEventListener('click', () => {
      applyTheme(theme);
      updateActiveButton(group, theme);
    });
    group.appendChild(btn);
  }

  updateActiveButton(group, saved);
  container.appendChild(group);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEY, theme);

  if (psychedelicInterval && theme !== 'psychedelic') {
    clearInterval(psychedelicInterval);
    psychedelicInterval = null;
    document.documentElement.style.removeProperty('--psyche-hue');
  }

  if (theme === 'psychedelic' && !psychedelicInterval) {
    let hue = 0;
    psychedelicInterval = setInterval(() => {
      hue = (hue + 3) % 360;
      document.documentElement.style.setProperty('--psyche-hue', `${hue}deg`);
    }, 50);
  }
}

function updateActiveButton(group, activeTheme) {
  group.querySelectorAll('.theme-btn').forEach(btn => {
    btn.classList.toggle('theme-btn--active', btn.dataset.theme === activeTheme);
  });
}
