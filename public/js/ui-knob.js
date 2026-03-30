// Reusable rotary knob component
// CSS rotation-based knob with mouse-drag and wheel interaction

/**
 * @param {object} config
 * @param {string} config.label - Knob label text
 * @param {number} config.min - Minimum value
 * @param {number} config.max - Maximum value
 * @param {number} config.value - Current value
 * @param {number} config.step - Step size
 * @param {number} [config.defaultValue] - Double-click reset value
 * @param {boolean} [config.centerDetent=false] - Snap to center value
 * @param {function} config.onChange - Callback(value)
 * @param {function} [config.formatValue] - Custom value display formatter
 * @returns {{ element: HTMLElement, setValue: function }}
 */
export function createKnob(config) {
  const {
    label, min, max, value, step,
    defaultValue, centerDetent = false,
    onChange, formatValue,
  } = config;

  const range = max - min;
  const centerValue = defaultValue ?? ((min + max) / 2);

  const wrapper = document.createElement('div');
  wrapper.className = 'knob-wrapper';

  const valueDisplay = document.createElement('div');
  valueDisplay.className = 'knob-value';

  const knobOuter = document.createElement('div');
  knobOuter.className = 'knob-outer';

  const knobInner = document.createElement('div');
  knobInner.className = 'knob-inner';

  const indicator = document.createElement('div');
  indicator.className = 'knob-indicator';

  knobInner.appendChild(indicator);
  knobOuter.appendChild(knobInner);

  const labelEl = document.createElement('div');
  labelEl.className = 'knob-label';
  labelEl.textContent = label;

  wrapper.append(valueDisplay, knobOuter, labelEl);

  let currentValue = value;

  function valueToAngle(v) {
    const normalized = (v - min) / range;
    return -135 + normalized * 270; // -135° to +135°
  }

  function updateDisplay() {
    const angle = valueToAngle(currentValue);
    knobInner.style.transform = `rotate(${angle}deg)`;
    if (formatValue) {
      valueDisplay.textContent = formatValue(currentValue);
    } else {
      valueDisplay.textContent = Number.isInteger(step) ? String(currentValue) : currentValue.toFixed(2);
    }
  }

  function clampAndSnap(v) {
    v = Math.max(min, Math.min(max, v));
    // Snap to step
    v = Math.round(v / step) * step;
    // Center detent — snap when close
    if (centerDetent) {
      const detentRange = range * 0.03;
      if (Math.abs(v - centerValue) < detentRange) {
        v = centerValue;
      }
    }
    return v;
  }

  function setValue(v) {
    currentValue = clampAndSnap(v);
    updateDisplay();
  }

  // Mouse drag interaction
  let isDragging = false;
  let dragStartY = 0;
  let dragStartValue = 0;

  knobOuter.addEventListener('mousedown', (e) => {
    e.preventDefault();
    isDragging = true;
    dragStartY = e.clientY;
    dragStartValue = currentValue;
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);
    knobOuter.classList.add('knob-outer--active');
  });

  function onDragMove(e) {
    if (!isDragging) return;
    const dy = dragStartY - e.clientY; // Up = increase
    const sensitivity = e.shiftKey ? range / 600 : range / 200;
    const newValue = clampAndSnap(dragStartValue + dy * sensitivity);
    if (newValue !== currentValue) {
      currentValue = newValue;
      updateDisplay();
      onChange(currentValue);
    }
  }

  function onDragEnd() {
    isDragging = false;
    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup', onDragEnd);
    knobOuter.classList.remove('knob-outer--active');
  }

  // Wheel interaction
  knobOuter.addEventListener('wheel', (e) => {
    e.preventDefault();
    const direction = e.deltaY < 0 ? 1 : -1;
    const newValue = clampAndSnap(currentValue + direction * step);
    if (newValue !== currentValue) {
      currentValue = newValue;
      updateDisplay();
      onChange(currentValue);
    }
  }, { passive: false });

  // Double-click to reset
  knobOuter.addEventListener('dblclick', (e) => {
    e.preventDefault();
    currentValue = clampAndSnap(centerValue);
    updateDisplay();
    onChange(currentValue);
  });

  updateDisplay();

  return {
    element: wrapper,
    setValue,
  };
}
