(() => {
  function mousePosition(event, width, height) {
    const clamp = value => Math.min(1, Math.max(0, value));
    return [clamp(event.clientX / width), clamp(1 - event.clientY / height)];
  }

  function dateVector(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate(),
      date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000];
  }

  function simulationTimeStep(resolution, screen, simulation) {
    const shortSide = Math.min(screen.width, screen.height);
    const dx = screen.width / shortSide / resolution.width;
    const dy = screen.height / shortSide / resolution.height;
    return Math.min(simulation.timeStep, 0.65 / (simulation.waveSpeed * Math.hypot(1 / dx, 1 / dy)));
  }

  function composeShaderSource(common, source) {
    const marker = '// @background-common';
    const position = source.indexOf(marker);
    if (position < 0) throw new Error('Shader is missing the background common marker');
    const nextLine = source.slice(0, position).split('\n').length + 1;
    return source.replace(marker, `#line 1 1\n${common}\n#line ${nextLine} 0`);
  }

  function cappedResolution(width, height, maxDimension, maxPixels, scale = 1) {
    const factor = Math.min(scale, maxDimension / width, maxDimension / height, Math.sqrt(maxPixels / (width * height)));
    return { width: Math.max(1, Math.floor(width * factor)), height: Math.max(1, Math.floor(height * factor)) };
  }

  function selectQualityConfig(config, desktopPointer) {
    if (!desktopPointer || !config.desktop) return config;
    return {
      ...config, ...config.desktop,
      performance: { ...config.performance, ...config.desktop.performance },
      simulation: { ...config.simulation, ...config.desktop.simulation }
    };
  }

  // Nonblocking completion check: timer queries when available, fences otherwise.
  async function measureWork(gl, work, options, cancelled = () => false) {
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const query = timer ? gl.createQuery() : null;
    let fence;
    const start = performance.now();
    try {
      if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      work();
      if (query) gl.endQuery(timer.TIME_ELAPSED_EXT);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!fence) return null;
      gl.flush();
      while (!cancelled()) {
        if (performance.now() - start > options.timeoutMilliseconds) return null;
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.WAIT_FAILED) return null;
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
          if (!query) return { milliseconds: performance.now() - start, method: 'fence' };
          if (gl.getParameter(timer.GPU_DISJOINT_EXT)) return null;
          if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
            return { milliseconds: gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6, method: 'gpu' };
          }
        }
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      return null;
    } finally {
      if (fence) gl.deleteSync(fence);
      if (query) gl.deleteQuery(query);
    }
  }

  function acceptsPerformanceSamples(samples, options) {
    if (!samples.length || samples.some(sample => !['gpu', 'fence'].includes(sample.method) || sample.milliseconds < 0)) return false;
    const ratios = samples.map(sample => sample.milliseconds
      / (sample.method === 'gpu' ? options.maxGpuMilliseconds : options.maxWallMilliseconds)).sort((a, b) => a - b);
    return ratios.every(Number.isFinite) && ratios[Math.floor(ratios.length / 2)] <= 1;
  }

  if (typeof module === 'object' && module.exports) module.exports = {
    mousePosition, dateVector, simulationTimeStep, composeShaderSource, cappedResolution, selectQualityConfig, measureWork, acceptsPerformanceSamples
  };
  if (typeof document === 'undefined') return;

  const baseConfig = globalThis.BACKGROUND_SHADER_CONFIG;
  if (!baseConfig) {
    console.warn('Background shader configuration is missing; using the CSS background.');
    return;
  }
  const CONFIG = selectQualityConfig(baseConfig, window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  const SIM = CONFIG.simulation;
  const PERF = CONFIG.performance;

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // No context, allocations, or downloads when animation is not desired.
  if (motion.matches || navigator.connection?.saveData) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'site-background-shader';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true
  });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return;

  const programs = [];
  const targets = [];
  const listeners = new AbortController();
  let disposed = false;
  let frame = 0;
  let waterIndex = 0;
  let inkIndex = 0;
  let waterTargets;
  let inkTargets;
  let mouse = [0.5, 0.5];
  let mouseDown = false;
  const clicks = [];
  let colorIndex = 0;
  let fixedColorIndex = null;
  let pointerOverFooter = false;
  let inkColor;
  let dragDelta = [0, 0];
  let mouseVelocity = [0, 0];
  let previousTimestamp = null;
  let previousStateTimestamp = null;
  let previousRenderTimestamp = null;
  let slowFrames = 0;
  let accumulator = 0;
  const startedAt = performance.now();
  let stateResolution;

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    listeners.abort();
    motion.removeEventListener('change', motionChanged);
    document.body.classList.remove('background-shader-ready');
    canvas.remove();
    targets.forEach(target => {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    });
    programs.forEach(program => gl.deleteProgram(program.program));
  }

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message);
  }

  function program(source, url) {
    const vertex = compile(gl.VERTEX_SHADER, `#version 300 es
      void main() {
        vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
        gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
      }`);
    let fragment;
    const handle = gl.createProgram();
    try {
      try {
        fragment = compile(gl.FRAGMENT_SHADER, source);
      } catch (error) {
        throw new Error(`${url} (source 0), ${CONFIG.commonShaderUrl} (source 1): ${error.message}`);
      }
      gl.attachShader(handle, vertex);
      gl.attachShader(handle, fragment);
      gl.linkProgram(handle);
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(`${url}: ${gl.getProgramInfoLog(handle)}`);
    } catch (error) {
      gl.deleteProgram(handle);
      throw error;
    } finally {
      gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
    }
    const uniforms = Object.fromEntries([
      'u_resolution', 'u_stateResolution', 'u_time', 'u_date', 'u_mouse', 'u_mouseDown',
      'u_water', 'u_ink', 'u_dt', 'u_waveSpeed', 'u_damping', 'u_edgeDamping',
      'u_brushRadius', 'u_waveImpulse', 'u_dragStrength', 'u_hoverStrength',
      'u_inkAmount', 'u_inkRate', 'u_inkFade', 'u_inkCapacity', 'u_inkSpread',
      'u_pointerPressed', 'u_clickPosition', 'u_mouseVelocity', 'u_inkColor'
    ].map(name => [name, gl.getUniformLocation(handle, name)]));
    const result = { program: handle, uniforms };
    programs.push(result);
    return result;
  }

  function target() {
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    const result = { texture, framebuffer };
    targets.push(result);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const { width, height } = stateResolution;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('RGBA32F background framebuffer is incomplete');
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return result;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDevicePixelRatio);
    const { width, height } = cappedResolution(window.innerWidth, window.innerHeight,
      PERF.maxDisplayDimension, PERF.maxDisplayPixels, dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  let waterVelocityProgram;
  let waterHeightProgram;
  let inkAdvectionProgram;
  let inkOverflowProgram;
  let displayProgram;
  function pass(shader, output, time, date, dt, click) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, output?.framebuffer ?? null);
    gl.viewport(0, 0, output ? stateResolution.width : canvas.width,
      output ? stateResolution.height : canvas.height);
    gl.useProgram(shader.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, waterTargets[waterIndex].texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, inkTargets[inkIndex].texture);
    const u = shader.uniforms;
    gl.uniform1i(u.u_water, 0);
    gl.uniform1i(u.u_ink, 1);
    gl.uniform2f(u.u_resolution, canvas.width, canvas.height);
    gl.uniform2f(u.u_stateResolution, stateResolution.width, stateResolution.height);
    gl.uniform1f(u.u_time, time);
    gl.uniform4fv(u.u_date, date);
    gl.uniform2fv(u.u_mouse, mouse);
    // The footer is a reading UI area: never drip ink while the pointer is over it.
    gl.uniform1i(u.u_mouseDown, mouseDown && !pointerOverFooter);
    gl.uniform1f(u.u_dt, dt);
    gl.uniform1f(u.u_waveSpeed, SIM.waveSpeed);
    gl.uniform1f(u.u_damping, SIM.damping);
    gl.uniform1f(u.u_edgeDamping, SIM.edgeDamping);
    gl.uniform1f(u.u_brushRadius, SIM.brushRadius);
    gl.uniform1f(u.u_waveImpulse, SIM.waveImpulse);
    gl.uniform1f(u.u_dragStrength, SIM.dragStrength);
    gl.uniform1f(u.u_hoverStrength, SIM.hoverStrength);
    gl.uniform1f(u.u_inkAmount, SIM.inkAmount);
    gl.uniform1f(u.u_inkRate, SIM.inkRate);
    gl.uniform1f(u.u_inkFade, SIM.inkFade);
    gl.uniform1f(u.u_inkCapacity, SIM.inkCapacity);
    gl.uniform1f(u.u_inkSpread, SIM.inkSpread);
    gl.uniform1i(u.u_pointerPressed, Boolean(click));
    gl.uniform2fv(u.u_clickPosition, click?.position || mouse);
    gl.uniform2fv(u.u_mouseVelocity, mouseVelocity);
    gl.uniform3fv(u.u_inkColor, click?.color || inkColor);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function step(time, date, dt, click = null) {
    pass(waterVelocityProgram, waterTargets[1 - waterIndex], time, date, dt, click);
    waterIndex = 1 - waterIndex;
    // Read the updated face velocities to update height (symplectic Euler).
    pass(waterHeightProgram, waterTargets[1 - waterIndex], time, date, dt, null);
    waterIndex = 1 - waterIndex;
    pass(inkAdvectionProgram, inkTargets[1 - inkIndex], time, date, dt, click);
    inkIndex = 1 - inkIndex;
    if (dt > 0) {
      pass(inkOverflowProgram, inkTargets[1 - inkIndex], time, date, dt, null);
      inkIndex = 1 - inkIndex;
    }
  }

  function draw(timestamp) {
    frame = 0;
    if (disposed || document.hidden) return;
    const interval = 1000 / PERF.displayFps;
    if (previousRenderTimestamp !== null && timestamp - previousRenderTimestamp + 0.01 < interval) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const frameGap = previousTimestamp === null ? 0 : timestamp - previousTimestamp;
    slowFrames = frameGap > PERF.maxFrameGapMilliseconds ? slowFrames + 1 : 0;
    if (slowFrames >= PERF.maxSlowFrames) {
      dispose();
      return;
    }
    previousRenderTimestamp = timestamp;
    resize();
    const time = (timestamp - startedAt) / 1000;
    const date = dateVector(new Date());
    const elapsed = previousTimestamp === null ? 0 : Math.max(0, (timestamp - previousTimestamp) / 1000);
    previousTimestamp = timestamp;
    const dt = simulationTimeStep(stateResolution, canvas, SIM);
    accumulator = Math.min(accumulator + elapsed, dt * SIM.maxSubSteps);
    if (!motion.matches && (previousStateTimestamp === null
      || timestamp - previousStateTimestamp + 0.01 >= 1000 / PERF.stateFps)) {
      const stateElapsed = previousStateTimestamp === null ? 1 / PERF.stateFps
        : (timestamp - previousStateTimestamp) / 1000;
      const domain = [canvas.width / Math.min(canvas.width, canvas.height), canvas.height / Math.min(canvas.width, canvas.height)];
      mouseVelocity = dragDelta.map((delta, axis) => delta * domain[axis] / Math.max(stateElapsed, 1 / 240));
      const speed = Math.hypot(...mouseVelocity);
      if (speed > 0.6) mouseVelocity = mouseVelocity.map(value => value * 0.6 / speed);
      dragDelta = [0, 0];
      previousStateTimestamp = timestamp;
      // Queue short clicks until a scheduled state update; do not catch up forever.
      for (const click of clicks.splice(0)) step(time, date, 0, click);
      let count = 0;
      while (accumulator + 1e-9 >= dt && count < SIM.maxSubSteps) {
        step(time, date, dt);
        accumulator = Math.max(0, accumulator - dt);
        count++;
      }
    }
    pass(displayProgram, null, time, date, 0, null);
    document.body.classList.add('background-shader-ready');
    if (!motion.matches) frame = requestAnimationFrame(draw);
  }

  function start() {
    if (!disposed && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resetInput() {
    mouseDown = false;
    pointerOverFooter = false;
    clicks.length = 0;
    dragDelta = [0, 0];
    mouseVelocity = [0, 0];
    previousTimestamp = null;
    previousStateTimestamp = null;
    previousRenderTimestamp = null;
    slowFrames = 0;
    accumulator = 0;
  }

  function motionChanged() {
    if (motion.matches) {
      dispose();
    }
  }

  canvas.addEventListener('webglcontextlost', dispose, { once: true });
  const shaderUrls = [CONFIG.waterVelocityShaderUrl, CONFIG.waterHeightShaderUrl,
    CONFIG.inkAdvectionShaderUrl, CONFIG.inkOverflowShaderUrl, CONFIG.displayShaderUrl];
  Promise.all([CONFIG.commonShaderUrl, ...shaderUrls].map(async url => {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.text();
  })).then(async ([commonSource, ...sources]) => {
    if (disposed) return;
    const { width, height } = CONFIG.stateResolution;
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2
      || width > maxTextureSize || height > maxTextureSize
      || width > maxViewport[0] || height > maxViewport[1]) {
      throw new Error(`Invalid background state resolution: ${width}x${height}`);
    }
    for (const name of ['displayFps', 'stateFps', 'maxDisplayDimension', 'maxDisplayPixels',
      'maxStateDimension', 'maxStatePixels', 'maxFrameGapMilliseconds', 'maxSlowFrames']) {
      if (!Number.isFinite(PERF?.[name]) || PERF[name] <= 0) throw new Error(`Invalid performance ${name}`);
    }
    stateResolution = cappedResolution(width, height, PERF.maxStateDimension, PERF.maxStatePixels);
    if (stateResolution.width < 2 || stateResolution.height < 2) throw new Error('State resolution is too small');
    const probe = PERF.startupProbe;
    if (probe.enabled && (!Number.isInteger(probe.warmupFrames) || probe.warmupFrames < 0 || probe.warmupFrames > 20
      || !Number.isInteger(probe.sampleFrames) || probe.sampleFrames < 1 || probe.sampleFrames > 20
      || ['maxGpuMilliseconds', 'maxWallMilliseconds', 'timeoutMilliseconds']
        .some(name => !Number.isFinite(probe[name]) || probe[name] <= 0))) {
      throw new Error('Invalid startup performance probe');
    }
    for (const name of ['timeStep', 'waveSpeed', 'brushRadius', 'inkCapacity']) {
      if (!Number.isFinite(SIM?.[name]) || SIM[name] <= 0) throw new Error(`Invalid simulation ${name}`);
    }
    for (const name of ['damping', 'edgeDamping', 'waveImpulse', 'dragStrength', 'hoverStrength',
      'inkAmount', 'inkRate', 'inkFade', 'inkSpread']) {
      if (!Number.isFinite(SIM[name]) || SIM[name] < 0) throw new Error(`Invalid simulation ${name}`);
    }
    if (!Number.isInteger(SIM.maxSubSteps) || SIM.maxSubSteps < 1
      || !Array.isArray(SIM.colors) || !SIM.colors.length
      || SIM.colors.some(color => !Array.isArray(color) || color.length !== 3
        || color.some(value => !Number.isFinite(value) || value < 0 || value > 1))) {
      throw new Error('Invalid simulation substep count or ink palette');
    }
    inkColor = SIM.colors[0];
    [waterVelocityProgram, waterHeightProgram, inkAdvectionProgram, inkOverflowProgram, displayProgram] =
      sources.map((source, index) => program(composeShaderSource(commonSource, source), shaderUrls[index]));
    waterTargets = [target(), target()];
    inkTargets = [target(), target()];
    resize();
    if (PERF.startupProbe.enabled) {
      const samples = [];
      const options = PERF.startupProbe;
      for (let i = 0; i < options.warmupFrames + options.sampleFrames; i++) {
        const result = await measureWork(gl, () => {
          const dt = simulationTimeStep(stateResolution, canvas, SIM);
          for (let n = 0; n < SIM.maxSubSteps; n++) step(0, dateVector(new Date()), dt);
          pass(displayProgram, null, 0, dateVector(new Date()), 0, null);
        }, options, () => disposed || document.hidden || motion.matches);
        if (!result) { dispose(); return; }
        if (i >= options.warmupFrames) samples.push(result);
      }
      if (!acceptsPerformanceSamples(samples, options)) { dispose(); return; }
    }
    if (disposed || document.hidden || motion.matches) { dispose(); return; }
    resetInput();
    document.body.prepend(canvas);
    const options = { passive: true, signal: listeners.signal };
    function isFooterEvent(event) {
      return event.target instanceof Element && event.target.closest('.site-footer') !== null;
    }
    window.addEventListener('pointermove', event => {
      if (!event.isPrimary) return;
      pointerOverFooter = isFooterEvent(event);
      const next = mousePosition(event, window.innerWidth, window.innerHeight);
      dragDelta = dragDelta.map((delta, axis) => delta + next[axis] - mouse[axis]);
      mouse = next;
    }, options);
    window.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      mouse = mousePosition(event, window.innerWidth, window.innerHeight);
      pointerOverFooter = isFooterEvent(event);
      if (pointerOverFooter) return;
      mouseDown = true;
      if (!motion.matches) {
        inkColor = fixedColorIndex === null
          ? SIM.colors[colorIndex++ % SIM.colors.length]
          : SIM.colors[fixedColorIndex];
        clicks.push({ position: [...mouse], color: inkColor });
        if (clicks.length > 16) clicks.shift();
      }
    }, options);
    window.addEventListener('pointerup', event => {
      if (event.isPrimary && event.button === 0) mouseDown = false;
    }, options);
    // The Empty page footer palette fixes the ink color while an index is
    // selected; a null index releases the fix and resumes cycling.
    window.addEventListener('background-ink-color-fix', event => {
      const index = event.detail?.index;
      fixedColorIndex = Number.isInteger(index) && index >= 0 && index < SIM.colors.length ? index : null;
      if (fixedColorIndex !== null) inkColor = SIM.colors[fixedColorIndex];
    }, options);
    window.addEventListener('pointercancel', resetInput, options);
    window.addEventListener('blur', resetInput, options);
    window.addEventListener('resize', start, options);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        resetInput();
        cancelAnimationFrame(frame);
        frame = 0;
      } else start();
    }, options);
    window.addEventListener('pagehide', event => { if (!event.persisted) dispose(); }, options);
    motion.addEventListener('change', motionChanged);
    start();
  }).catch(error => {
    dispose();
    console.warn('Background shader could not be initialized; using the CSS background.', error);
  });
})();
