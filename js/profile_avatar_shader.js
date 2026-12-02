(() => {
  // Edit these values to tune the shader area and hover response.
  const PROFILE_AVATAR_SHADER_CONFIG = Object.freeze({
    fragmentShaderUrl: '/js/shaders/profile-avatar.frag',
    canvasScale: 2,
    maxAmplitude: 1,
    fadeInMilliseconds: 600,
    fadeOutDelayMilliseconds: 3000,
    fadeOutMilliseconds: 500,
    maxDevicePixelRatio: 2
  });

  const clamp01 = value => Math.min(1, Math.max(0, value));

  function fadeOutDelayForHover(hoverDuration, config = PROFILE_AVATAR_SHADER_CONFIG) {
    return hoverDuration >= config.fadeInMilliseconds ? config.fadeOutDelayMilliseconds : 0;
  }

  function fullAnimationAmplitude(elapsed, config = PROFILE_AVATAR_SHADER_CONFIG) {
    if (elapsed <= 0) return 0;
    if (elapsed < config.fadeInMilliseconds) {
      return config.maxAmplitude * elapsed / config.fadeInMilliseconds;
    }
    const fadeOutStart = config.fadeInMilliseconds + config.fadeOutDelayMilliseconds;
    if (elapsed < fadeOutStart) return config.maxAmplitude;
    const fadeOutProgress = clamp01((elapsed - fadeOutStart) / config.fadeOutMilliseconds);
    return config.maxAmplitude * (1 - fadeOutProgress);
  }

  const fullAnimationDuration = config =>
    config.fadeInMilliseconds + config.fadeOutDelayMilliseconds + config.fadeOutMilliseconds;

  function amplitudeAt(state, now, config = PROFILE_AVATAR_SHADER_CONFIG) {
    if (Number.isFinite(state.manualStartedAt)) {
      return fullAnimationAmplitude(now - state.manualStartedAt, config);
    }
    if (state.hovering) {
      const progress = clamp01((now - state.transitionStartedAt) / config.fadeInMilliseconds);
      return state.transitionStartAmplitude
        + (config.maxAmplitude - state.transitionStartAmplitude) * progress;
    }
    if (now < state.fadeOutStartedAt) return state.transitionStartAmplitude;
    const progress = clamp01((now - state.fadeOutStartedAt) / config.fadeOutMilliseconds);
    return state.transitionStartAmplitude * (1 - progress);
  }

  function isAnimationActive(state, now, config = PROFILE_AVATAR_SHADER_CONFIG) {
    if (state.hovering) return true;
    if (Number.isFinite(state.manualStartedAt)
        && now - state.manualStartedAt < fullAnimationDuration(config)) return true;
    return amplitudeAt(state, now, config) > 0;
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {
      PROFILE_AVATAR_SHADER_CONFIG,
      amplitudeAt,
      fadeOutDelayForHover,
      fullAnimationAmplitude,
      fullAnimationDuration,
      isAnimationActive
    };
  }
  if (typeof document === 'undefined') return;

  const interactionQuery = window.matchMedia?.('(hover: hover) and (pointer: fine)');
  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if (reducedMotionQuery?.matches) return;
  const supportsHover = interactionQuery?.matches ?? true;

  const links = [...document.querySelectorAll('.profile-avatar-link')];
  if (!links.length) return;

  const vertexShaderSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;

    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    const message = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(message);
  }

  function createProgram(gl, fragmentShaderSource) {
    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    const message = gl.getProgramInfoLog(program) || 'Unknown shader link error';
    gl.deleteProgram(program);
    throw new Error(message);
  }

  function initialize(link, fragmentShaderSource) {
    const stage = link.closest('.profile-avatar-stage');
    if (!stage) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'profile-avatar-shader';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) return;

    let program;
    try {
      program = createProgram(gl, fragmentShaderSource);
    } catch (error) {
      console.warn('Profile avatar shader could not be initialized.', error);
      return;
    }

    const positionLocation = gl.getAttribLocation(program, 'a_position');
    const timeLocation = gl.getUniformLocation(program, 'u_time');
    const amplitudeLocation = gl.getUniformLocation(program, 'u_amplitude');
    if (positionLocation < 0 || timeLocation === null || amplitudeLocation === null) {
      console.warn('Profile avatar shader must expose a_position, u_time, and u_amplitude.');
      gl.deleteProgram(program);
      return;
    }

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 1, -1, -1, 1,
      -1, 1, 1, -1, 1, 1
    ]), gl.STATIC_DRAW);

    const state = {
      hovering: false,
      hoverStartedAt: 0,
      manualStartedAt: Number.NaN,
      amplitude: 0,
      transitionStartAmplitude: 0,
      transitionStartedAt: 0,
      fadeOutStartedAt: Number.NEGATIVE_INFINITY,
      animationFrame: 0
    };
    let disposed = false;
    let resizeObserver = null;
    let resizeFallback = null;

    const resize = () => {
      const rect = link.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, PROFILE_AVATAR_SHADER_CONFIG.maxDevicePixelRatio);
      canvas.width = Math.max(1, Math.round(rect.width * PROFILE_AVATAR_SHADER_CONFIG.canvasScale * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * PROFILE_AVATAR_SHADER_CONFIG.canvasScale * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const draw = timestamp => {
      if (disposed) return;
      state.animationFrame = 0;
      const manualElapsed = timestamp - state.manualStartedAt;
      const manualActive = Number.isFinite(state.manualStartedAt)
        && manualElapsed < fullAnimationDuration(PROFILE_AVATAR_SHADER_CONFIG);
      if (Number.isFinite(state.manualStartedAt) && !manualActive) {
        state.manualStartedAt = Number.NaN;
        state.amplitude = 0;
        state.fadeOutStartedAt = Number.NEGATIVE_INFINITY;
      } else {
        state.amplitude = amplitudeAt(state, timestamp);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.enableVertexAttribArray(positionLocation);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
      if (timeLocation !== null) gl.uniform1f(timeLocation, timestamp / 1000);
      gl.uniform1f(amplitudeLocation, state.amplitude);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      const waitingToFade = !state.hovering && state.amplitude > 0 && timestamp < state.fadeOutStartedAt;
      if (manualActive || state.hovering || waitingToFade || state.amplitude > 0) {
        state.animationFrame = requestAnimationFrame(draw);
      }
    };

    const startDrawing = () => {
      if (!state.animationFrame) state.animationFrame = requestAnimationFrame(draw);
    };

    const beginHover = () => {
      if (disposed || Number.isFinite(state.manualStartedAt)) return;
      const now = performance.now();
      state.amplitude = amplitudeAt(state, now);
      state.hovering = true;
      state.hoverStartedAt = now;
      state.transitionStartAmplitude = state.amplitude;
      state.transitionStartedAt = now;
      startDrawing();
    };

    const endHover = () => {
      if (disposed || Number.isFinite(state.manualStartedAt)) return;
      const now = performance.now();
      state.amplitude = amplitudeAt(state, now);
      state.hovering = false;
      state.transitionStartAmplitude = state.amplitude;
      const hoverDuration = now - state.hoverStartedAt;
      state.fadeOutStartedAt = now + fadeOutDelayForHover(hoverDuration);
      startDrawing();
    };

    const playFullAnimation = () => {
      if (disposed) return;
      const now = performance.now();
      if (isAnimationActive(state, now)) return;
      state.hovering = false;
      state.amplitude = 0;
      state.manualStartedAt = now;
      state.fadeOutStartedAt = Number.POSITIVE_INFINITY;
      startDrawing();
    };

    canvas.addEventListener('webglcontextlost', () => {
      disposed = true;
      if (state.animationFrame) cancelAnimationFrame(state.animationFrame);
      if (supportsHover) {
        link.removeEventListener('pointerenter', beginHover);
        link.removeEventListener('pointerleave', endHover);
      }
      link.removeEventListener('click', playFullAnimation);
      resizeObserver?.disconnect();
      if (resizeFallback) window.removeEventListener('resize', resizeFallback);
      link.classList.remove('profile-avatar-shader-ready');
      canvas.remove();
    }, { once: true });
    if (supportsHover) {
      link.addEventListener('pointerenter', beginHover);
      link.addEventListener('pointerleave', endHover);
    }
    if (link.tagName === 'BUTTON') link.addEventListener('click', playFullAnimation);
    stage.prepend(canvas);
    resize();
    link.classList.add('profile-avatar-shader-ready');
    draw(performance.now());
    if (supportsHover && link.matches(':hover')) beginHover();

    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        resize();
        startDrawing();
      });
      resizeObserver.observe(link);
    } else {
      resizeFallback = () => {
        resize();
        startDrawing();
      };
      window.addEventListener('resize', resizeFallback, { passive: true });
    }
  }

  fetch(PROFILE_AVATAR_SHADER_CONFIG.fragmentShaderUrl, { credentials: 'same-origin' })
    .then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    })
    .then(source => links.forEach(link => initialize(link, source)))
    .catch(error => console.warn('Profile avatar shader template could not be loaded; using the CSS fallback.', error));
})();
