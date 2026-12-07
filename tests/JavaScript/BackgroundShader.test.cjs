const assert = require('node:assert/strict');
const test = require('node:test');
const { mousePosition, dateVector } = require('../../js/background_shader.js');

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
