(() => {
  // State texture dimensions are independent of the screen and device pixel ratio.
  // Reload the page after editing this file to reinitialize the textures.
  const config = Object.freeze({
    stateResolution: Object.freeze({ width: 256, height: 256 }),
    maxDevicePixelRatio: 1,
    // Fine pointers with hover use a sharper desktop profile, subject to the same startup gate.
    desktop: Object.freeze({
      stateResolution: Object.freeze({ width: 1024, height: 1024 }),
      maxDevicePixelRatio: 1.5,
      performance: Object.freeze({
        displayFps: 60,
        stateFps: 30,
        maxDisplayDimension: 2560,
        maxDisplayPixels: 2073600,
        maxStateDimension: 1024,
        maxStatePixels: 1048576
      }),
      simulation: Object.freeze({ maxSubSteps: 8 })
    }),
    performance: Object.freeze({
      displayFps: 30,
      stateFps: 30,
      maxDisplayDimension: 1536,
      maxDisplayPixels: 1048576,
      maxStateDimension: 256,
      maxStatePixels: 65536,
      maxFrameGapMilliseconds: 100,
      maxSlowFrames: 8,
      startupProbe: Object.freeze({
        enabled: true,
        warmupFrames: 2,
        sampleFrames: 5,
        maxGpuMilliseconds: 8,
        maxWallMilliseconds: 20,
        timeoutMilliseconds: 150
      })
    }),
    commonShaderUrl: '/js/shaders/background-common.glsl',
    waterVelocityShaderUrl: '/js/shaders/background-water-velocity.frag',
    waterHeightShaderUrl: '/js/shaders/background-water-height.frag',
    inkAdvectionShaderUrl: '/js/shaders/background-ink-advection.frag',
    inkOverflowShaderUrl: '/js/shaders/background-ink-overflow.frag',
    displayShaderUrl: '/js/shaders/background-display.frag',
    simulation: Object.freeze({
      timeStep: 1 / 30,
      maxSubSteps: 2,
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
      // Ink colors sampled from the owner's Holbein transparent watercolor
      // palette (8 tubes bought on 2026-12-02). Values are approximations
      // of each pigment's swatch color, in palette order.
      colors: Object.freeze([
        Object.freeze([0.95, 0.88, 0.24]), // Lemon Yellow
        Object.freeze([0.97, 0.79, 0.28]), // Permanent Yellow Light
        Object.freeze([0.8, 0.6, 0.25]), // Yellow Ochre
        Object.freeze([0.62, 0.33, 0.15]), // Burnt Sienna
        Object.freeze([0.68, 0.16, 0.37]), // Quinacridone Magenta
        Object.freeze([0.16, 0.2, 0.48]), // Ultramarine Deep
        Object.freeze([0.0, 0.39, 0.48]), // Phthalo Blue (Yellow Shade)
        Object.freeze([0.34, 0.49, 0.17]) // Sap Green
      ]),
      // Display names for the ink colors above, in the same order. The
      // simulation ignores them; the Empty page footer palette uses them.
      colorNames: Object.freeze([
        'Lemon Yellow',
        'Permanent Yellow Light',
        'Yellow Ochre',
        'Burnt Sienna',
        'Quinacridone Magenta',
        'Ultramarine Deep',
        'Phthalo Blue (Yellow Shade)',
        'Sap Green'
      ])
    })
  });

  if (typeof module === 'object' && module.exports) module.exports = config;
  else globalThis.BACKGROUND_SHADER_CONFIG = config;
})();
