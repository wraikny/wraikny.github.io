(() => {
  // State texture dimensions are independent of the screen and device pixel ratio.
  // Reload the page after editing this file to reinitialize the textures.
  const config = Object.freeze({
    stateResolution: Object.freeze({ width: 1024, height: 1024 }),
    maxDevicePixelRatio: 1.5,
    stateShaderUrl: '/js/shaders/background-state.frag',
    displayShaderUrl: '/js/shaders/background-display.frag'
  });

  if (typeof module === 'object' && module.exports) module.exports = config;
  else globalThis.BACKGROUND_SHADER_CONFIG = config;
})();
