(() => {
  // State texture dimensions are independent of the screen and device pixel ratio.
  // Reload the page after editing this file to reinitialize the textures.
  const config = Object.freeze({
    stateResolution: Object.freeze({ width: 1024, height: 1024 }),
    maxDevicePixelRatio: 1.5,
    commonShaderUrl: '/js/shaders/background-common.glsl',
    waterVelocityShaderUrl: '/js/shaders/background-water-velocity.frag',
    waterHeightShaderUrl: '/js/shaders/background-water-height.frag',
    inkAdvectionShaderUrl: '/js/shaders/background-ink-advection.frag',
    inkOverflowShaderUrl: '/js/shaders/background-ink-overflow.frag',
    displayShaderUrl: '/js/shaders/background-display.frag',
    simulation: Object.freeze({
      timeStep: 1 / 120,
      maxSubSteps: 8,
      waveSpeed: 0.12,
      damping: 0.6,
      edgeDamping: 10,
      brushRadius: 0.035,
      waveImpulse: 0.025,
      dragStrength: 4,
      hoverStrength: 0.5,
      inkAmount: 2.0,
      inkRate: 3.0,
      inkFade: 0.02,
      inkCapacity: 1,
      inkSpread: 24,
      colors: Object.freeze([
        Object.freeze([0.18, 0.65, 0.68]),
        Object.freeze([0.52, 0.35, 0.7]),
        Object.freeze([0.8, 0.64, 0.32])
      ])
    })
  });

  if (typeof module === 'object' && module.exports) module.exports = config;
  else globalThis.BACKGROUND_SHADER_CONFIG = config;
})();
