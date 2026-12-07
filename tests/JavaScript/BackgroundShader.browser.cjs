// Optional real WebGL smoke test: node tests/JavaScript/BackgroundShader.browser.cjs [chrome.exe]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const root = path.resolve(__dirname, '../..');
const chrome = process.argv[2] || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

function browserTest() {
  const checks = [];
  const check = (ok, name) => { if (!ok) throw new Error(name); checks.push(name); };
  const callbacks = new Map();
  let serial = 0;
  window.requestAnimationFrame = callback => { callbacks.set(++serial, callback); return serial; };
  window.cancelAnimationFrame = id => callbacks.delete(id);
  const motion = { matches: false, addEventListener: (_, f) => { motion.changed = f; }, removeEventListener() {} };
  window.matchMedia = () => motion;
  const allocations = [];
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    const gl = getContext.apply(this, args);
    if (gl && args[0] === 'webgl2' && !gl.backgroundTestInstrumented) {
      gl.backgroundTestInstrumented = true;
      const allocate = gl.texImage2D.bind(gl);
      gl.texImage2D = (...parameters) => {
        allocations.push([parameters[3], parameters[4]]);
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
      stateResolution: { width: 96, height: 48 }
    };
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
  const timer = setInterval(() => {
    try {
      if (location.search) {
        if (++tries < 30) return;
        check(!document.querySelector('canvas'), 'fallback leaves CSS background active');
      } else {
        if (!callbacks.size && ++tries < 100) return;
        check(callbacks.size > 0, 'shader initialization');
        const canvas = document.querySelector('canvas');
        const gl = canvas.getContext('webgl2');
        const now = performance.now();
        tick(now);
        check(allocations.length === 2 && allocations.every(([w, h]) => w === 96 && h === 48),
          'both state textures use the configured non-square resolution');
        check(document.body.classList.contains('background-shader-ready'), 'first frame activates canvas');
        const capture = () => {
          const rgba = new Uint8Array(canvas.width * canvas.height * 4);
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
          return rgba;
        };
        const baseline = capture();
        const records = [];
        const draw = gl.drawArrays.bind(gl);
        gl.drawArrays = (...args) => {
          draw(...args);
          if (gl.getParameter(gl.FRAMEBUFFER_BINDING)) {
            const viewport = gl.getParameter(gl.VIEWPORT);
            check(viewport[2] === 96 && viewport[3] === 48, 'state viewport matches configured resolution');
            const state = new Float32Array(8);
            gl.readPixels(0, 0, 2, 1, gl.RGBA, gl.FLOAT, state);
            records.push([...state]);
          }
        };
        // Both complete clicks occur before the next animation frame.
        pointer('pointerdown', innerWidth * 0.25, innerHeight * 0.25);
        pointer('pointerup', innerWidth * 0.25, innerHeight * 0.25);
        pointer('pointerdown', innerWidth * 0.5, innerHeight * 0.5);
        pointer('pointerup', innerWidth * 0.5, innerHeight * 0.5);
        tick(now + 10);
        const state = records.at(-1);
        check(state[0] === 0.5 && state[1] === 0.5 && state[3] === 1,
          'new click stored in floating point state');
        check(state[4] === 0.25 && state[5] === 0.75 && state[7] === 1,
          'earlier click retained with inverted Y');
        tick(now + 1010);
        const ripple = capture();
        const x = Math.floor(canvas.width / 2 + Math.min(canvas.width, canvas.height) * 0.45);
        const y = Math.floor(canvas.height / 2);
        const index = (y * canvas.width + x) * 4;
        check(ripple[index + 1] > baseline[index + 1] + 10, 'expanding circle reaches expected radius');
        tick(now + 5010);
        check(capture().every((value, index) => Math.abs(value - baseline[index]) <= 1), 'circles fade back to original background');
        motion.matches = true;
        motion.changed();
        tick(now + 5020);
        check(callbacks.size === 0, 'reduced motion stops continuous frames');
        check(capture().every((value, index) => Math.abs(value - baseline[index]) <= 1), 'reduced motion retains static background');
        check(gl.getError() === gl.NO_ERROR, 'no WebGL errors');
        canvas.dispatchEvent(new Event('webglcontextlost'));
        check(!document.querySelector('canvas') && !document.body.classList.contains('background-shader-ready'), 'context loss restores CSS');
      }
      clearInterval(timer);
      document.body.innerHTML = '<pre>PASS ' + checks.join('; ') + '</pre>';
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
    for (const query of ['', '?fallback']) {
      const { stdout } = await promisify(execFile)(chrome, [
        '--headless', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--no-first-run', '--no-default-browser-check', '--window-size=800,600',
        `--user-data-dir=${profile}`, '--virtual-time-budget=5000', '--dump-dom',
        `http://127.0.0.1:${server.address().port}/check${query}`
      ], { timeout: 60000, maxBuffer: 1024 * 1024, windowsHide: true });
      const result = stdout.match(/<pre>(.*?)<\/pre>/s)?.[1];
      assert.ok(result?.startsWith('PASS '), result || stdout);
      console.log(result);
    }
  } finally {
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
