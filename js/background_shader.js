(() => {
  function mousePosition(event, width, height) {
    const clamp = value => Math.min(1, Math.max(0, value));
    return [clamp(event.clientX / width), clamp(1 - event.clientY / height)];
  }

  function dateVector(date) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate(),
      date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000];
  }

  if (typeof module === 'object' && module.exports) module.exports = { mousePosition, dateVector };
  if (typeof document === 'undefined') return;

  const CONFIG = globalThis.BACKGROUND_SHADER_CONFIG;
  if (!CONFIG) {
    console.warn('Background shader configuration is missing; using the CSS background.');
    return;
  }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'site-background-shader';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return;

  const programs = [];
  const targets = [];
  const listeners = new AbortController();
  let disposed = false;
  let frame = 0;
  let readIndex = 0;
  let mouse = [0.5, 0.5];
  let mouseDown = false;
  const clicks = [];
  const startedAt = performance.now();

  function dispose() {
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

  function program(source) {
    const vertex = compile(gl.VERTEX_SHADER, `#version 300 es
      void main() {
        vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
        gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
      }`);
    let fragment;
    const handle = gl.createProgram();
    try {
      fragment = compile(gl.FRAGMENT_SHADER, source);
      gl.attachShader(handle, vertex);
      gl.attachShader(handle, fragment);
      gl.linkProgram(handle);
      if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
    } catch (error) {
      gl.deleteProgram(handle);
      throw error;
    } finally {
      gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
    }
    const uniforms = Object.fromEntries([
      'u_resolution', 'u_stateResolution', 'u_time', 'u_date', 'u_mouse', 'u_mouseDown',
      'u_state', 'u_pointerPressed', 'u_clickPosition'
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
    const { width, height } = CONFIG.stateResolution;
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
    const width = Math.max(1, Math.round(window.innerWidth * dpr));
    const height = Math.max(1, Math.round(window.innerHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  let stateProgram;
  let displayProgram;
  function pass(shader, input, output, time, date, click) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, output?.framebuffer ?? null);
    gl.viewport(0, 0, output ? CONFIG.stateResolution.width : canvas.width,
      output ? CONFIG.stateResolution.height : canvas.height);
    gl.useProgram(shader.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, input.texture);
    const u = shader.uniforms;
    gl.uniform1i(u.u_state, 0);
    gl.uniform2f(u.u_resolution, canvas.width, canvas.height);
    gl.uniform2f(u.u_stateResolution, CONFIG.stateResolution.width, CONFIG.stateResolution.height);
    gl.uniform1f(u.u_time, time);
    gl.uniform4fv(u.u_date, date);
    gl.uniform2fv(u.u_mouse, mouse);
    gl.uniform1i(u.u_mouseDown, mouseDown);
    gl.uniform1i(u.u_pointerPressed, Boolean(click));
    gl.uniform2fv(u.u_clickPosition, click || mouse);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw(timestamp) {
    frame = 0;
    if (disposed || document.hidden) return;
    resize();
    const time = (timestamp - startedAt) / 1000;
    const date = dateVector(new Date());
    // Preserve even a press/release that happens entirely between two frames.
    const pending = motion.matches ? [] : clicks.splice(0);
    if (motion.matches) clicks.length = 0;
    for (const click of pending.length ? pending : [null]) {
      const writeIndex = 1 - readIndex;
      pass(stateProgram, targets[readIndex], targets[writeIndex], time, date, click);
      readIndex = writeIndex;
    }
    pass(displayProgram, targets[readIndex], null, time, date, null);
    document.body.classList.add('background-shader-ready');
    if (!motion.matches) frame = requestAnimationFrame(draw);
  }

  function start() {
    if (!disposed && !frame && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function resetInput() {
    mouseDown = false;
    clicks.length = 0;
  }

  function motionChanged() {
    resetInput();
    if (motion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      // Clear existing circles when motion is disabled.
      for (const target of targets) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
    start();
  }

  canvas.addEventListener('webglcontextlost', dispose, { once: true });
  Promise.all([CONFIG.stateShaderUrl, CONFIG.displayShaderUrl].map(async url => {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.text();
  })).then(([stateSource, displaySource]) => {
    if (disposed) return;
    const { width, height } = CONFIG.stateResolution;
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    // The current click-history shader uses the first 16 texels of row zero.
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 16 || height < 1
      || width > maxTextureSize || height > maxTextureSize
      || width > maxViewport[0] || height > maxViewport[1]) {
      throw new Error(`Invalid background state resolution: ${width}x${height}`);
    }
    stateProgram = program(stateSource);
    displayProgram = program(displaySource);
    target();
    target();
    document.body.prepend(canvas);
    const options = { passive: true, signal: listeners.signal };
    window.addEventListener('pointermove', event => {
      if (event.isPrimary) mouse = mousePosition(event, window.innerWidth, window.innerHeight);
    }, options);
    window.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      mouse = mousePosition(event, window.innerWidth, window.innerHeight);
      mouseDown = true;
      if (!motion.matches) {
        clicks.push([...mouse]);
        if (clicks.length > 16) clicks.shift();
      }
    }, options);
    window.addEventListener('pointerup', event => {
      if (event.isPrimary && event.button === 0) mouseDown = false;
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
