const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const { cappedResolution, selectQualityConfig, measureWork, acceptsPerformanceSamples } = require('../../js/background_shader.js');
const config = require('../../js/shader-config.js');

test('high DPI and large viewports stay within both display limits', () => {
  for (const [width, height] of [[390, 844], [430, 932], [1920, 1080], [7680, 4320]]) {
    const size = cappedResolution(width, height, config.performance.maxDisplayDimension,
      config.performance.maxDisplayPixels, Math.min(4, config.maxDevicePixelRatio));
    assert.ok(size.width <= width && size.height <= height, 'DPR 4 must not upscale the background');
    assert.ok(Math.max(size.width, size.height) <= config.performance.maxDisplayDimension);
    assert.ok(size.width * size.height <= config.performance.maxDisplayPixels);
    assert.ok(Math.abs(size.width / size.height - width / height) < 0.01);
  }
  assert.deepEqual(cappedResolution(1024, 1024, 256, 65536), { width: 256, height: 256 });
});

test('desktop profile preserves Full HD detail while mobile keeps its small budget', () => {
  const desktop = selectQualityConfig(config, true);
  const mobile = selectQualityConfig(config, false);
  assert.equal(mobile, config);
  assert.deepEqual(mobile.stateResolution, { width: 256, height: 256 });
  assert.deepEqual(desktop.stateResolution, { width: 1024, height: 1024 });
  assert.deepEqual(cappedResolution(1920, 1080, desktop.performance.maxDisplayDimension,
    desktop.performance.maxDisplayPixels, 1), { width: 1920, height: 1080 });
  const scaled = cappedResolution(3840, 2160, desktop.performance.maxDisplayDimension,
    desktop.performance.maxDisplayPixels, 1.5);
  assert.ok(scaled.width * scaled.height <= 2073600);
  assert.equal(desktop.performance.displayFps, 60);
  assert.equal(mobile.performance.displayFps, 30);
  assert.equal(desktop.simulation.maxSubSteps, 8);
  assert.equal(desktop.performance.startupProbe, mobile.performance.startupProbe);
  assert.equal(desktop.simulation.waveSpeed, mobile.simulation.waveSpeed);
  assert.equal(config.maxDevicePixelRatio, 1, 'selecting desktop does not mutate mobile settings');
});

test('startup gate compares GPU time and fence latency against separate budgets', () => {
  const options = { maxGpuMilliseconds: 8, maxWallMilliseconds: 20 };
  assert.equal(acceptsPerformanceSamples([], options), false);
  assert.equal(acceptsPerformanceSamples([{ method: 'gpu', milliseconds: 9 }], options), false);
  assert.equal(acceptsPerformanceSamples([{ method: 'fence', milliseconds: 9 }], options), true);
  assert.equal(acceptsPerformanceSamples([{ method: 'fence', milliseconds: 21 }], options), false);
  assert.equal(acceptsPerformanceSamples([1, 2, 2, 3, 100].map(milliseconds => ({ method: 'gpu', milliseconds })), options), true);
  assert.equal(acceptsPerformanceSamples([{ method: 'gpu', milliseconds: NaN }], options), false);
});

function mockGl({ timer = false, disjoint = false, failed = false } = {}) {
  const deleted = [];
  let polls = 0;
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, ALREADY_SIGNALED: 2, CONDITION_SATISFIED: 3, WAIT_FAILED: 4,
    QUERY_RESULT_AVAILABLE: 5, QUERY_RESULT: 6,
    getExtension: () => timer ? { TIME_ELAPSED_EXT: 7, GPU_DISJOINT_EXT: 8 } : null,
    createQuery: () => 'query', beginQuery() {}, endQuery() {},
    fenceSync: () => 'fence', flush() {},
    clientWaitSync: () => failed ? 4 : ++polls > 1 ? 3 : 0,
    getParameter: () => disjoint,
    getQueryParameter: (_, kind) => kind === 5 ? true : 1500000,
    deleteSync: value => deleted.push(value), deleteQuery: value => deleted.push(value)
  };
  return { gl, deleted };
}

test('startup measures completed GPU work and releases query and fence resources', async () => {
  const { gl, deleted } = mockGl({ timer: true });
  let draws = 0;
  assert.deepEqual(await measureWork(gl, () => draws++, { timeoutMilliseconds: 1000 }), { milliseconds: 1.5, method: 'gpu' });
  assert.equal(draws, 1);
  assert.deepEqual(deleted, ['fence', 'query']);
});

test('Safari-compatible fence path works without the optional timer query', async () => {
  const { gl, deleted } = mockGl();
  const result = await measureWork(gl, () => {}, { timeoutMilliseconds: 1000 });
  assert.equal(result.method, 'fence');
  assert.ok(result.milliseconds >= 0);
  assert.deepEqual(deleted, ['fence']);
});

test('disjoint samples, failed completion, cancellation and timeout fail closed', async () => {
  for (const settings of [{ timer: true, disjoint: true }, { failed: true }, { timer: true }]) {
    const { gl, deleted } = mockGl(settings);
    const cancelled = settings.timer && !settings.disjoint;
    assert.equal(await measureWork(gl, () => {}, { timeoutMilliseconds: 1000 }, () => cancelled), null);
    assert.ok(deleted.includes('fence'));
  }
  const { gl, deleted } = mockGl();
  gl.clientWaitSync = () => 0;
  assert.equal(await measureWork(gl, () => {}, { timeoutMilliseconds: 1 }), null);
  assert.ok(deleted.includes('fence'));
});

test('reduced motion and data saving skip context creation and shader downloads', () => {
  const source = fs.readFileSync(require.resolve('../../js/background_shader.js'), 'utf8');
  for (const [reduce, saveData] of [[true, false], [false, true]]) {
    vm.runInNewContext(source, {
      BACKGROUND_SHADER_CONFIG: config,
      document: { createElement() { throw new Error('unexpected canvas'); } },
      window: { matchMedia: () => ({ matches: reduce }) }, navigator: { connection: { saveData } },
      fetch() { throw new Error('unexpected download'); }
    });
  }
});

test('major-performance-caveat rejection does not download or allocate simulation state', () => {
  const source = fs.readFileSync(require.resolve('../../js/background_shader.js'), 'utf8');
  let attributes;
  vm.runInNewContext(source, {
    BACKGROUND_SHADER_CONFIG: config,
    document: { createElement: () => ({ setAttribute() {}, getContext: (_, options) => { attributes = options; return null; } }) },
    window: { matchMedia: () => ({ matches: false }) }, navigator: {},
    fetch() { throw new Error('unexpected download'); }
  });
  assert.equal(attributes.failIfMajorPerformanceCaveat, true);
});
