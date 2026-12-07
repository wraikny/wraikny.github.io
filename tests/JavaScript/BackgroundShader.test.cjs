const assert = require('node:assert/strict');
const test = require('node:test');
const { mousePosition, dateVector, simulationTimeStep } = require('../../js/background_shader.js');
const config = require('../../js/shader-config.js');

test('background mouse coordinates use viewport space, invert Y, and ignore device pixel ratio', () => {
  assert.deepEqual(mousePosition({ clientX: 0, clientY: 0 }, 800, 600), [0, 1]);
  assert.deepEqual(mousePosition({ clientX: 800, clientY: 600 }, 800, 600), [1, 0]);
  assert.deepEqual(mousePosition({ clientX: 200, clientY: 150 }, 800, 600), [0.25, 0.75]);
  assert.deepEqual(mousePosition({ clientX: -20, clientY: 700 }, 800, 600), [0, 0]);
});

test('background date is local calendar time, with one-based months and fractional seconds', () => {
  assert.deepEqual(dateVector(new Date(2026, 11, 7, 13, 2, 3, 500)), [2026, 12, 7, 46923.5]);
  assert.deepEqual(dateVector(new Date(2027, 0, 1, 0, 0, 0)), [2027, 1, 1, 0]);
});

test('water timestep respects both rectangular grid spacings and the requested time step', () => {
  for (const resolution of [{ width: 96, height: 48 }, { width: 1024, height: 1024 }, { width: 2048, height: 512 }]) {
    for (const screen of [{ width: 1600, height: 900 }, { width: 600, height: 1200 }]) {
      const dt = simulationTimeStep(resolution, screen, config.simulation);
      const shortSide = Math.min(screen.width, screen.height);
      const dx = screen.width / shortSide / resolution.width;
      const dy = screen.height / shortSide / resolution.height;
      assert.ok(dt > 0 && dt <= config.simulation.timeStep);
      assert.ok(config.simulation.waveSpeed * dt * Math.hypot(1 / dx, 1 / dy) <= 0.650001);
    }
  }
  assert.ok(simulationTimeStep({ width: 2048, height: 2048 }, { width: 800, height: 800 }, config.simulation)
    < simulationTimeStep({ width: 1024, height: 1024 }, { width: 800, height: 800 }, config.simulation));
});
