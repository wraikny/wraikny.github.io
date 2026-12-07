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
})();
