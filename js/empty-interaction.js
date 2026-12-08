(() => {
  if (!document.documentElement.classList.contains('empty-page')) return;

  // CSS handles gesture ownership before pointer events; cancel touch defaults
  // as well for browsers that still reserve edge swipes or rubber-band scrolling.
  const interactive = 'a, button, input, textarea, select, [contenteditable], [role="button"], .navbar-burger';
  function preventSurfaceGesture(event) {
    if (event.cancelable && !event.target.closest(interactive)) event.preventDefault();
  }
  document.addEventListener('touchstart', preventSurfaceGesture, { passive: false });
  document.addEventListener('touchmove', preventSurfaceGesture, { passive: false });

  // Show the ink color palette in the footer (Empty page only; the layout
  // renders the container only for this page). Colors come from the shared
  // shader config so the palette always matches the simulation.
  const palette = document.getElementById('footer-color-palette');
  const config = globalThis.BACKGROUND_SHADER_CONFIG;
  if (palette && config && config.simulation && Array.isArray(config.simulation.colors)) {
    const names = Array.isArray(config.simulation.colorNames) ? config.simulation.colorNames : [];
    // Clicking a swatch fixes the ink color to that color; clicking the
    // fixed swatch again releases the fix and resumes cycling.
    let fixedIndex = null;
    config.simulation.colors.forEach((color, index) => {
      const channels = color.map((value) => Math.round(Math.min(1, Math.max(0, value)) * 255));
      const hex = '#' + channels.map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase();
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'footer-color-palette-item';
      item.setAttribute('aria-pressed', 'false');
      const swatch = document.createElement('span');
      swatch.className = 'footer-color-palette-swatch';
      swatch.style.backgroundColor = `rgb(${channels[0]}, ${channels[1]}, ${channels[2]})`;
      const label = document.createElement('span');
      label.className = 'footer-color-palette-label';
      label.textContent = names[index] ? `${names[index]} ${hex}` : hex;
      item.append(swatch, label);
      item.addEventListener('click', () => {
        fixedIndex = fixedIndex === index ? null : index;
        palette.querySelectorAll('.footer-color-palette-item').forEach((element, i) => {
          const active = fixedIndex === i;
          element.classList.toggle('is-fixed', active);
          element.setAttribute('aria-pressed', String(active));
        });
        window.dispatchEvent(new CustomEvent('background-ink-color-fix', { detail: { index: fixedIndex } }));
      });
      palette.append(item);
    });
  }
})();
