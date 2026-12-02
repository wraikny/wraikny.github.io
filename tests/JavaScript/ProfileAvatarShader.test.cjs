const assert = require('node:assert/strict');
const test = require('node:test');

const {
  PROFILE_AVATAR_SHADER_CONFIG: config,
  amplitudeAt,
  fadeOutDelayForHover,
  fullAnimationAmplitude,
  fullAnimationDuration,
  isAnimationActive
} = require('../../js/profile_avatar_shader.js');

const hovering = {
  hovering: true,
  transitionStartAmplitude: 0,
  transitionStartedAt: 1000,
  fadeOutStartedAt: Number.POSITIVE_INFINITY
};

test('amplitude reaches max over the configured hover fade', () => {
  assert.ok(config.fadeInMilliseconds > 0);
  assert.equal(amplitudeAt(hovering, 1000), 0);
  assert.equal(amplitudeAt(hovering, 1000 + config.fadeInMilliseconds / 2), config.maxAmplitude / 2);
  assert.equal(amplitudeAt(hovering, 1000 + config.fadeInMilliseconds), config.maxAmplitude);
});

test('amplitude waits, then fades to zero over the configured duration', () => {
  assert.ok(config.fadeOutDelayMilliseconds >= 0);
  assert.ok(config.fadeOutMilliseconds > 0);
  const leaving = {
    hovering: false,
    transitionStartAmplitude: 1,
    transitionStartedAt: 0,
    fadeOutStartedAt: 2000
  };
  assert.equal(amplitudeAt(leaving, 1999), 1);
  assert.equal(amplitudeAt(leaving, 2000), 1);
  assert.equal(amplitudeAt(leaving, 2000 + config.fadeOutMilliseconds / 2), 0.5);
  assert.equal(amplitudeAt(leaving, 2000 + config.fadeOutMilliseconds), 0);
});

test('hover delay applies only after hovering for at least the fade-in duration', () => {
  assert.equal(fadeOutDelayForHover(config.fadeInMilliseconds - 1), 0);
  assert.equal(fadeOutDelayForHover(config.fadeInMilliseconds), config.fadeOutDelayMilliseconds);
  assert.equal(fadeOutDelayForHover(config.fadeInMilliseconds + 1), config.fadeOutDelayMilliseconds);
});

test('manual playback always runs fade-in, delay, and fade-out in full', () => {
  const fadeInEnd = config.fadeInMilliseconds;
  const fadeOutStart = fadeInEnd + config.fadeOutDelayMilliseconds;
  assert.equal(fullAnimationAmplitude(0), 0);
  assert.equal(fullAnimationAmplitude(fadeInEnd / 2), config.maxAmplitude / 2);
  assert.equal(fullAnimationAmplitude(fadeInEnd), config.maxAmplitude);
  assert.equal(fullAnimationAmplitude(fadeOutStart), config.maxAmplitude);
  assert.equal(fullAnimationAmplitude(fadeOutStart + config.fadeOutMilliseconds / 2), config.maxAmplitude / 2);
  assert.equal(fullAnimationAmplitude(fullAnimationDuration(config)), 0);
  assert.equal(fullAnimationAmplitude(fullAnimationDuration(config) + 1000), 0);
});

test('click playback can start only when no hover or manual animation is active', () => {
  const settled = {
    hovering: false,
    manualStartedAt: Number.NaN,
    transitionStartAmplitude: 0,
    transitionStartedAt: 0,
    fadeOutStartedAt: Number.NEGATIVE_INFINITY
  };
  assert.equal(isAnimationActive(settled, 1000), false);
  assert.equal(isAnimationActive({ ...settled, hovering: true }, 1000), true);

  const manual = { ...settled, manualStartedAt: 1000 };
  assert.equal(isAnimationActive(manual, 1000 + fullAnimationDuration(config) - 1), true);
  assert.equal(isAnimationActive(manual, 1000 + fullAnimationDuration(config)), false);
});

test('hover fade-out reaches and remains at exactly zero', () => {
  const fadeOut = {
    hovering: false,
    manualStartedAt: Number.NaN,
    transitionStartAmplitude: config.maxAmplitude,
    transitionStartedAt: 0,
    fadeOutStartedAt: 2000
  };
  const end = 2000 + config.fadeOutMilliseconds;
  assert.equal(amplitudeAt(fadeOut, end), 0);
  assert.equal(amplitudeAt(fadeOut, end + 1000), 0);
  assert.equal(isAnimationActive(fadeOut, end), false);
});

test('shader canvas defaults to twice the profile icon dimensions', () => {
  assert.equal(config.canvasScale, 2);
  assert.equal(config.maxAmplitude, 1);
});
