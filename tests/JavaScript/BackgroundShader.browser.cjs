// Optional real WebGL smoke test: node tests/JavaScript/BackgroundShader.browser.cjs [chrome.exe]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const root = path.resolve(__dirname, '../..');
const chrome = process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

// Real clocks are required for GPU admission and wall-time benchmarks.
async function liveBrowser(args, url, profile) {
  const portFile = path.join(profile, 'DevToolsActivePort');
  fs.rmSync(portFile, { force: true });
  const child = spawn(chrome, [...args, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let socket;
  const deadline = Date.now() + 60000;
  try {
    while (!fs.existsSync(portFile)) {
      if (Date.now() > deadline || child.exitCode !== null) throw new Error('Chrome debugger did not start');
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const pages = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/json/list`, response => {
        let data = '';
        response.on('data', chunk => { data += chunk; });
        response.on('end', () => { try { resolve(JSON.parse(data)); } catch (error) { reject(error); } });
      }).on('error', reject);
    });
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    const pending = new Map();
    let id = 0;
    socket.addEventListener('message', event => {
      const result = JSON.parse(event.data);
      if (pending.has(result.id)) { pending.get(result.id)(result); pending.delete(result.id); }
    });
    const command = (method, params = {}) => new Promise(resolve => {
      const call = ++id;
      pending.set(call, resolve);
      socket.send(JSON.stringify({ id: call, method, params }));
    });
    await command('Page.enable');
    await command('Page.navigate', { url });
    while (Date.now() < deadline) {
      const result = await command('Runtime.evaluate', {
        expression: 'document.querySelector("pre") ? document.documentElement.outerHTML : null', returnByValue: true
      });
      if (typeof result.result?.result?.value === 'string') return result.result.result.value;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Live browser test timed out');
  } finally {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 999999, method: 'Browser.close' }));
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), new Promise(resolve => setTimeout(resolve, 2000))]);
    if (child.exitCode === null) child.kill();
    socket?.close();
  }
}

function browserTest() {
  const checks = [];
  const check = (ok, name) => { if (!ok) throw new Error(name); checks.push(name); };
  const callbacks = new Map();
  const nativeRequest = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  const liveProbe = ['?probe', '?reject'].includes(location.search);
  const rateTest = ['?rate60', '?rate30', '?catchup'].includes(location.search);
  let testGl;
  let serial = 0;
  window.requestAnimationFrame = callback => {
    if (liveProbe) return nativeRequest(callback);
    callbacks.set(++serial, callback); return serial;
  };
  window.cancelAnimationFrame = id => liveProbe ? nativeCancel(id) : callbacks.delete(id);
  const motion = { matches: false, addEventListener: (_, f) => { motion.changed = f; }, removeEventListener() {} };
  window.matchMedia = query => query.includes('prefers-reduced-motion') ? motion : { matches: location.search === '?desktop' };
  const allocations = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    // SwiftShader is intentional in this functional test, not the production gate.
    const gl = getContext.apply(this, [args[0], { ...args[1], failIfMajorPerformanceCaveat: false }]);
    if (gl && args[0] === 'webgl2' && !gl.backgroundTestInstrumented) {
      testGl = gl;
      gl.backgroundTestInstrumented = true;
      gl.backgroundTestPhases = new Map();
      gl.backgroundTestDrawCounts = [0, 0, 0, 0, 0];
      gl.backgroundTestDeletedPrograms = 0;
      gl.backgroundTestFences = 0;
      const drawArrays = gl.drawArrays.bind(gl);
      gl.drawArrays = (...parameters) => {
        const phase = gl.backgroundTestPhases.get(gl.getParameter(gl.CURRENT_PROGRAM)) ?? 4;
        gl.backgroundTestDrawCounts[phase]++;
        drawArrays(...parameters);
      };
      const deleteProgram = gl.deleteProgram.bind(gl);
      gl.deleteProgram = program => { gl.backgroundTestDeletedPrograms++; deleteProgram(program); };
      const fenceSync = gl.fenceSync.bind(gl);
      gl.fenceSync = (...parameters) => { gl.backgroundTestFences++; return fenceSync(...parameters); };
      const sources = new Map();
      const shaderSource = gl.shaderSource.bind(gl);
      gl.shaderSource = (shader, source) => {
        sources.set(shader, source);
        shaderSource(shader, source);
      };
      const attachShader = gl.attachShader.bind(gl);
      gl.attachShader = (program, shader) => {
        const source = sources.get(shader) || '';
        ['updateWaterVelocity', 'updateWaterHeight', 'advectAndInjectInk', 'redistributeInkOverflow']
          .forEach((name, phase) => {
            if (source.includes(`vec4 ${name}(`)) gl.backgroundTestPhases.set(program, phase);
          });
        attachShader(program, shader);
      };
      const allocate = gl.texImage2D.bind(gl);
      gl.texImage2D = (...parameters) => {
        allocations.push({ width: parameters[3], height: parameters[4], texture: gl.getParameter(gl.TEXTURE_BINDING_2D) });
        return allocate(...parameters);
      };
    }
    return gl;
  };
  if (location.search === '?fallback') {
    HTMLCanvasElement.prototype.getContext = () => null;
  }
  const script = document.createElement('script');
  script.src = '/js/background_shader.js';
  const configScript = document.createElement('script');
  configScript.src = '/js/shader-config.js';
  configScript.onload = () => {
    window.BACKGROUND_SHADER_CONFIG = {
      ...window.BACKGROUND_SHADER_CONFIG,
      maxDevicePixelRatio: location.search === '?default' || rateTest ? 1 : 0.3,
      performance: {
        ...window.BACKGROUND_SHADER_CONFIG.performance,
        displayFps: rateTest ? 60 : 120,
        stateFps: rateTest ? (location.search === '?rate60' ? 60 : 30) : 120,
        maxDisplayPixels: rateTest ? 65536 : window.BACKGROUND_SHADER_CONFIG.performance.maxDisplayPixels,
        startupProbe: {
          ...window.BACKGROUND_SHADER_CONFIG.performance.startupProbe,
          enabled: liveProbe,
          maxGpuMilliseconds: location.search === '?reject' ? 0.00000001 : 1000,
          maxWallMilliseconds: location.search === '?reject' ? 0.00000001 : 1000,
          timeoutMilliseconds: 2000
        }
      },
      simulation: location.search === '?spill'
        ? { ...window.BACKGROUND_SHADER_CONFIG.simulation, timeStep: 1 / 120, maxSubSteps: 8, waveImpulse: 0, inkFade: 0 }
        : { ...window.BACKGROUND_SHADER_CONFIG.simulation, timeStep: rateTest ? 1 / 60 : 1 / 120,
          maxSubSteps: rateTest && location.search !== '?catchup' ? 1 : 8 },
      stateResolution: rateTest ? { width: 1024, height: 1024 }
        : location.search === '?default' ? window.BACKGROUND_SHADER_CONFIG.stateResolution : { width: 96, height: 48 }
    };
    if (location.search === '?desktop') {
      window.BACKGROUND_SHADER_CONFIG.desktop = {
        ...window.BACKGROUND_SHADER_CONFIG.desktop,
        performance: { ...window.BACKGROUND_SHADER_CONFIG.desktop.performance,
          startupProbe: { ...window.BACKGROUND_SHADER_CONFIG.performance.startupProbe, enabled: false } }
      };
    }
    if (rateTest) Object.defineProperty(window, 'devicePixelRatio', { value: 4 });
    document.body.append(script);
  };
  document.body.append(configScript);
  const tick = time => {
    const work = [...callbacks.values()];
    callbacks.clear();
    work.forEach(callback => callback(time));
  };
  const pointer = (name, x, y) => window.dispatchEvent(new PointerEvent(name, {
    clientX: x, clientY: y, isPrimary: true, button: 0, pointerId: 1
  }));
  let tries = 0;
  let preview = '';
  const timer = setInterval(() => {
    try {
      if (location.search === '?fallback') {
        if (++tries < 30) return;
        check(!document.querySelector('canvas'), 'fallback leaves CSS background active');
      } else if (liveProbe) {
        if (location.search === '?reject') {
          if ((!testGl || testGl.backgroundTestDeletedPrograms < 5) && ++tries < 200) return;
          check(testGl?.backgroundTestFences > 0, 'startup draws were measured before deciding');
          check(testGl.backgroundTestDeletedPrograms === 5, 'slow startup releases every shader program');
          check(!document.querySelector('canvas') && !document.body.classList.contains('background-shader-ready'), 'slow startup retains the CSS background');
        } else {
          if (!document.body.classList.contains('background-shader-ready') && ++tries < 200) return;
          check(document.body.classList.contains('background-shader-ready'), 'measured startup enables a suitable workload');
          check(testGl.backgroundTestFences >= 7, 'startup warmup and sample draws complete on the GPU');
          document.querySelector('canvas').dispatchEvent(new Event('webglcontextlost'));
          check(testGl.backgroundTestDeletedPrograms === 5 && !document.querySelector('canvas'), 'context loss releases the running simulation');
        }
      } else if (rateTest) {
        if (!callbacks.size && ++tries < 100) return;
        check(callbacks.size > 0, 'rate comparison initializes');
        const gl = testGl;
        const canvas = document.querySelector('canvas');
        const now = performance.now();
        tick(now);
        check(allocations.every(item => item.width === 256 && item.height === 256), 'oversized state request is capped at 256 square');
        check(canvas.width * canvas.height <= 65536 && Math.max(canvas.width, canvas.height) <= 1024,
          'DPR 4 respects the display pixel and dimension caps');
        pointer('pointerdown', innerWidth * 0.5, innerHeight * 0.5);
        pointer('pointerup', innerWidth * 0.5, innerHeight * 0.5);
        tick(now + 1000 / 30);
        const before = gl.backgroundTestDrawCounts.slice();
        gl.finish(); // Benchmark-only completion; never used by the production renderer.
        const start = performance.now();
        for (let i = 1; i <= 120; i++) tick(now + 1000 / 30 + i * 1000 / 60);
        gl.finish();
        const elapsed = performance.now() - start;
        const counts = gl.backgroundTestDrawCounts.map((value, index) => value - before[index]);
        check(gl.getError() === gl.NO_ERROR, 'benchmark draws complete without WebGL errors');
        const expectedSteps = location.search === '?rate30' ? 60 : 120;
        check(counts.slice(0, 4).every(value => value === expectedSteps), 'state update count matches the selected catch-up policy');
        check(counts[4] === 120, 'display count stays fixed for the comparison');
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        checks.push(JSON.stringify({ variant: location.search, seconds: 2, stateSteps: counts[0], draws: counts.reduce((a, b) => a + b, 0),
          elapsedMilliseconds: elapsed, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unavailable' }));
        for (let i = 1; i <= 8; i++) tick(now + 1000 / 30 + 2000 + i * 200);
        check(!canvas.isConnected, 'sustained slow frames stop the simulation');
      } else if (location.search === '?spill') {
        if (!callbacks.size && ++tries < 100) return;
        check(callbacks.size > 0, 'overflow simulation initializes');
        const gl = document.querySelector('canvas').getContext('webgl2');
        const now = performance.now();
        tick(now);
        const seeded = new Float32Array(96 * 48 * 4);
        const center = (24 * 96 + 48) * 4;
        seeded.set([1.6, 4.8, 5.6, 8], center);
        seeded.set([2.8, 0.8, 0.4, 4], center + 4);
        for (const target of allocations.slice(2)) {
          gl.bindTexture(gl.TEXTURE_2D, target.texture);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 96, 48, gl.RGBA, gl.FLOAT, seeded);
        }
        let inkTarget;
        const draw = gl.drawArrays.bind(gl);
        gl.drawArrays = (...args) => {
          draw(...args);
          const framebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
          if (framebuffer) {
            const program = gl.getParameter(gl.CURRENT_PROGRAM);
            if (gl.backgroundTestPhases.get(program) === 3) inkTarget = framebuffer;
          }
        };
        const readInk = () => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, inkTarget);
          const ink = new Float32Array(seeded.length);
          gl.readPixels(0, 0, 96, 48, gl.RGBA, gl.FLOAT, ink);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          return ink;
        };
        const totals = data => {
          const sums = [0, 0, 0, 0];
          data.forEach((value, i) => { sums[i % 4] += value; });
          return sums;
        };
        const area = data => data.filter((value, i) => i % 4 === 3 && value > 0.05).length;
        for (let i = 1; i <= 60; i++) tick(now + i * 1000 / 60);
        const spread = readInk();
        const before = totals(seeded);
        const after = totals(spread);
        check(after.every((value, i) => Math.abs(value - before[i]) < 0.0001), 'overflow conserves every premultiplied color channel and ink amount');
        check(area(spread) > area(seeded) * 3, 'capacity overflow spreads into neighboring pixels');
        check(spread[center + 3] < seeded[center + 3] && spread.every(value => value >= -0.000001), 'overflow reduces excess without negative concentrations');
        pointer('pointerdown', innerWidth * 0.5, innerHeight * 0.5);
        tick(now + 1020);
        const pressed = readInk();
        for (let i = 1; i <= 120; i++) tick(now + 1020 + i * 1000 / 60);
        const held = readInk();
        check(totals(held)[3] > totals(pressed)[3] + 1, 'stationary long press continuously supplies ink');
        check(area(held) > area(pressed), 'repeated supply expands the ink footprint');
        pointer('pointerup', innerWidth * 0.5, innerHeight * 0.5);
        const releasedTotal = totals(held)[3];
        for (let i = 1; i <= 30; i++) tick(now + 3020 + i * 1000 / 60);
        check(Math.abs(totals(readInk())[3] - releasedTotal) < 0.001, 'release stops the ink supply');
        check(gl.getError() === gl.NO_ERROR, 'overflow and long press have no WebGL errors');
      } else if (location.search === '?lighting') {
        if (!callbacks.size && ++tries < 100) return;
        check(callbacks.size > 0, 'lighting test initializes');
        const canvas = document.querySelector('canvas');
        const gl = testGl;
        const now = performance.now();
        tick(now);
        const sample = () => {
          const pixel = new Uint8Array(4);
          gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return pixel;
        };
        const baseline = sample();
        const water = new Float32Array(96 * 48 * 4);
        for (let y = 0; y < 48; y++) for (let x = 0; x < 96; x++) {
          water[(y * 96 + x) * 4 + 3] = 2 * (x / 96 + y / 48);
        }
        for (const target of allocations.slice(0, 2)) {
          gl.bindTexture(gl.TEXTURE_2D, target.texture);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 96, 48, gl.RGBA, gl.FLOAT, water);
        }
        tick(now + 10);
        const shaded = sample();
        check(shaded.slice(0, 3).every((value, channel) => value >= baseline[channel] * 0.55),
          'steep water slopes retain background color instead of clipping to black');
        check(shaded.slice(0, 3).some((value, channel) => value !== baseline[channel]), 'slopes still receive directional shading');
        check(gl.getError() === gl.NO_ERROR, 'water lighting has no WebGL errors');
      } else if (location.search === '?default' || location.search === '?desktop') {
        if (!callbacks.size && ++tries < 100) return;
        check(callbacks.size > 0, 'default-resolution shader initialization');
        const canvas = document.querySelector('canvas');
        const gl = canvas.getContext('webgl2');
        const now = performance.now();
        tick(now);
        const resolution = location.search === '?desktop'
          ? window.BACKGROUND_SHADER_CONFIG.desktop.stateResolution : window.BACKGROUND_SHADER_CONFIG.stateResolution;
        check(allocations.length === 4 && allocations.every(item => item.width === resolution.width && item.height === resolution.height),
          'default water and ink textures use configured dimensions');
        if (location.search === '?desktop') {
          check(resolution.width === 1024 && resolution.height === 1024, 'fine pointer selects the sharper desktop state');
          check(canvas.width === innerWidth && canvas.height === innerHeight, 'desktop preserves native viewport detail at DPR 1');
        }
        const sample = () => {
          const pixel = new Uint8Array(4);
          gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return pixel;
        };
        const baseline = sample();
        pointer('pointerdown', innerWidth * 0.5, innerHeight * 0.5);
        pointer('pointerup', innerWidth * 0.5, innerHeight * 0.5);
        for (let i = 1; i <= 12; i++) tick(now + i * 1000 / 60);
        const water = sample();
        check(water[1] > baseline[1] + 10, 'default-resolution click visibly injects ink');
        check(gl.getError() === gl.NO_ERROR, 'default-resolution simulation has no WebGL errors');
        preview = canvas.toDataURL('image/png');
      } else {
        if (!callbacks.size && ++tries < 100) return;
        check(callbacks.size > 0, 'shader initialization');
        const canvas = document.querySelector('canvas');
        const gl = canvas.getContext('webgl2');
        const now = performance.now();
        tick(now);
        check(allocations.length === 4 && allocations.every(item => item.width === 96 && item.height === 48),
          'water and ink ping-pong textures use the configured non-square resolution');
        check(gl.backgroundTestPhases.size === 4, 'four passes compile as separate shader programs');
        check(document.body.classList.contains('background-shader-ready'), 'first frame activates canvas');
        const capture = () => {
          const rgba = new Uint8Array(canvas.width * canvas.height * 4);
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
          return rgba;
        };
        const baseline = capture();
        const stateTargets = new Map();
        const draw = gl.drawArrays.bind(gl);
        gl.drawArrays = (...args) => {
          draw(...args);
          const framebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
          if (framebuffer) {
            const viewport = gl.getParameter(gl.VIEWPORT);
            if (viewport[2] !== 96 || viewport[3] !== 48) throw new Error('state viewport resolution');
            const program = gl.getParameter(gl.CURRENT_PROGRAM);
            stateTargets.set(gl.backgroundTestPhases.get(program), framebuffer);
          }
        };
        const readState = phase => {
          const data = new Float32Array(96 * 48 * 4);
          gl.bindFramebuffer(gl.FRAMEBUFFER, stateTargets.get(phase));
          gl.readPixels(0, 0, 96, 48, gl.RGBA, gl.FLOAT, data);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          return data;
        };
        const at = (data, x, y, channel) => data[(Math.floor(y * 48) * 96 + Math.floor(x * 96)) * 4 + channel];
        const domain = [canvas.width / Math.min(canvas.width, canvas.height), canvas.height / Math.min(canvas.width, canvas.height)];
        // Both complete clicks occur before the next animation frame.
        pointer('pointerdown', innerWidth * 0.25, innerHeight * 0.25);
        pointer('pointerup', innerWidth * 0.25, innerHeight * 0.25);
        pointer('pointerdown', innerWidth * 0.5, innerHeight * 0.5);
        pointer('pointerup', innerWidth * 0.5, innerHeight * 0.5);
        tick(now + 10);
        const initialWater = readState(1);
        const initialInk = readState(2);
        check(at(initialWater, 0.5, 0.5, 3) > 0.005 && at(initialWater, 0.25, 0.75, 3) > 0.005,
          'both short clicks inject water height at their own coordinates');
        check(at(initialInk, 0.5, 0.5, 3) > 0.1 && at(initialInk, 0.25, 0.75, 3) > 0.1,
          'ink density is separate from water displacement');
        check(at(initialInk, 0.25, 0.75, 1) > at(initialInk, 0.25, 0.75, 0)
          && at(initialInk, 0.5, 0.5, 0) > at(initialInk, 0.5, 0.5, 1), 'clicks retain their own palette color');
        check(capture().some((value, index) => Math.abs(value - baseline[index]) > 8), 'water and ink change the displayed background');
        for (let i = 1; i <= 60; i++) tick(now + 10 + i * 1000 / 60);
        const propagated = readState(1);
        let wave = 0;
        for (let y = 0; y < 48; y++) for (let x = 0; x < 96; x++) {
          const distance = Math.hypot(((x + 0.5) / 96 - 0.5) * domain[0], ((y + 0.5) / 48 - 0.5) * domain[1]);
          if (distance > 0.08 && distance < 0.16) wave = Math.max(wave, Math.abs(propagated[(y * 96 + x) * 4 + 3]));
        }
        check(wave > 0.0001, 'neighbor updates propagate the wave beyond the injected brush');

        // Controlled uniform flow isolates transport from the input brush.
        const seedWater = new Float32Array(96 * 48 * 4);
        const seedInk = new Float32Array(seedWater.length);
        for (let y = 0; y < 48; y++) for (let x = 0; x < 96; x++) {
          const index = (y * 96 + x) * 4;
          seedWater[index] = 0.08;
          const density = Math.exp(-(((x + 0.5) / 96 - 0.5) ** 2 + ((y + 0.5) / 48 - 0.5) ** 2) * 3000);
          seedInk[index] = density * 0.2;
          seedInk[index + 1] = density * 0.6;
          seedInk[index + 2] = density * 0.7;
          seedInk[index + 3] = density;
        }
        for (let i = 0; i < allocations.length; i++) {
          gl.bindTexture(gl.TEXTURE_2D, allocations[i].texture);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 96, 48, gl.RGBA, gl.FLOAT, i < 2 ? seedWater : seedInk);
        }
        const centroid = data => {
          let weight = 0;
          let position = 0;
          for (let i = 3; i < data.length; i += 4) {
            weight += data[i];
            position += data[i] * ((Math.floor(i / 4) % 96 + 0.5) / 96);
          }
          return position / weight;
        };
        for (let i = 1; i <= 60; i++) tick(now + 1010 + i * 1000 / 60);
        check(centroid(readState(2)) > centroid(seedInk) + 0.025, 'ink is advected by the water velocity');
        const beforeHover = readState(1);
        pointer('pointermove', innerWidth * 0.55, innerHeight * 0.5);
        tick(now + 2030);
        const hovered = readState(1);
        check(at(hovered, 0.55, 0.5, 0) > at(beforeHover, 0.55, 0.5, 0) + 0.0005,
          'cursor movement without pressing weakly disturbs the water');
        pointer('pointerdown', innerWidth * 0.5, innerHeight * 0.5);
        pointer('pointermove', innerWidth * 0.6, innerHeight * 0.5);
        tick(now + 2050);
        pointer('pointerup', innerWidth * 0.6, innerHeight * 0.5);
        const dragged = readState(1);
        check(at(dragged, 0.6, 0.5, 0) > 0.045, 'dragging applies horizontal momentum');
        for (let i = 1; i <= 180; i++) tick(now + 2050 + i * 1000 / 60);
        const finalWater = readState(1);
        const finalInk = readState(2);
        check(finalWater.every(value => Number.isFinite(value) && Math.abs(value) < 2), 'water remains finite and bounded over repeated updates');
        check(finalInk.every(value => Number.isFinite(value) && value >= 0 && value <= 4.001), 'ink remains finite and bounded');
        for (let i = 0; i < finalInk.length; i += 4) {
          if (finalInk[i] > finalInk[i + 3] + 0.00001 || finalInk[i + 1] > finalInk[i + 3] + 0.00001
            || finalInk[i + 2] > finalInk[i + 3] + 0.00001) throw new Error('ink premultiplication');
        }
        motion.matches = true;
        motion.changed();
        tick(now + 5060);
        check(callbacks.size === 0, 'reduced motion stops continuous frames');
        check(!canvas.isConnected && !document.body.classList.contains('background-shader-ready'), 'reduced motion restores the CSS background');
        check(gl.getError() === gl.NO_ERROR, 'no WebGL errors');
        canvas.dispatchEvent(new Event('webglcontextlost'));
        check(!document.querySelector('canvas') && !document.body.classList.contains('background-shader-ready'), 'context loss restores CSS');
      }
      clearInterval(timer);
      document.body.innerHTML = '<pre>PASS ' + checks.join('; ') + '</pre>'
        + (preview ? '<img id="preview" src="' + preview + '">' : '');
    } catch (error) {
      clearInterval(timer);
      document.body.innerHTML = '<pre>FAIL ' + error.message + '</pre>';
    }
  }, 20);
}

const server = http.createServer((request, response) => {
  if (request.url.startsWith('/check')) {
    response.setHeader('Content-Type', 'text/html');
    response.end(`<body><script>(${browserTest.toString()})()</script></body>`);
    return;
  }
  // Exercise the real development server's MIME handling when requested.
  if (process.env.BACKGROUND_SHADER_ORIGIN && request.url.startsWith('/js/')) {
    http.get(new URL(request.url, process.env.BACKGROUND_SHADER_ORIGIN), upstream => {
      response.writeHead(upstream.statusCode, upstream.headers);
      upstream.pipe(response);
    }).on('error', error => response.writeHead(502).end(error.message));
    return;
  }
  const file = path.resolve(root, '.' + request.url);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
    response.writeHead(404).end();
    return;
  }
  response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'text/plain');
  response.end(fs.readFileSync(file));
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'background-shader-'));
  try {
    for (const query of process.env.BACKGROUND_SHADER_TEST_CASES?.split(',') || ['', '?spill', '?lighting', '?default', '?fallback']) {
      const args = [
        '--headless', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--no-first-run', '--no-default-browser-check', '--window-size=800,600',
        `--user-data-dir=${profile}`
      ];
      const url = `http://127.0.0.1:${server.address().port}/check${query}`;
      const stdout = ['?rate60', '?rate30', '?catchup', '?probe', '?reject'].includes(query)
        ? await liveBrowser(args, url, profile)
        : (await promisify(execFile)(chrome, [...args, '--virtual-time-budget=5000', '--dump-dom', url],
          { timeout: 60000, maxBuffer: 1024 * 1024, windowsHide: true })).stdout;
      const result = stdout.match(/<pre>(.*?)<\/pre>/s)?.[1];
      assert.ok(result?.startsWith('PASS '), result || stdout);
      console.log(result);
      if (query === '?default' && process.env.BACKGROUND_SHADER_PREVIEW) {
        const encoded = stdout.match(/id="preview" src="data:image\/png;base64,([^"]+)"/)?.[1];
        assert.ok(encoded, 'preview PNG');
        fs.writeFileSync(process.env.BACKGROUND_SHADER_PREVIEW, Buffer.from(encoded, 'base64'));
      }
    }
  } finally {
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
