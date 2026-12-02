const assert = require('node:assert/strict');
const test = require('node:test');

const {
  PROFILE_AVATAR_SHADER_CONFIG: config,
  amplitudeAt,
  fadeOutDelayForActiveDuration,
  isInteractionActive,
  updateInteractionState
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

test('fade-out delay applies only after interaction is active for the fade-in duration', () => {
  assert.equal(fadeOutDelayForActiveDuration(config.fadeInMilliseconds - 1), 0);
  assert.equal(fadeOutDelayForActiveDuration(config.fadeInMilliseconds), config.fadeOutDelayMilliseconds);
  assert.equal(fadeOutDelayForActiveDuration(config.fadeInMilliseconds + 1), config.fadeOutDelayMilliseconds);
});

test('interaction remains active while hover or toggle is on', () => {
  assert.equal(isInteractionActive({ hovering: false, toggleOn: false }), false);
  assert.equal(isInteractionActive({ hovering: true, toggleOn: false }), true);
  assert.equal(isInteractionActive({ hovering: false, toggleOn: true }), true);
  assert.equal(isInteractionActive({ hovering: true, toggleOn: true }), true);
});

test('toggle off while hovered keeps the active transition unchanged', () => {
  const state = {
    hovering: true,
    toggleOn: true,
    activeStartedAt: 1000,
    amplitude: config.maxAmplitude,
    transitionStartAmplitude: 0,
    transitionStartedAt: 1000,
    fadeOutStartedAt: Number.NEGATIVE_INFINITY
  };

  updateInteractionState(state, { toggleOn: false }, 1000 + config.fadeInMilliseconds + 100);

  assert.equal(isInteractionActive(state), true);
  assert.equal(state.transitionStartedAt, 1000);
  assert.equal(state.fadeOutStartedAt, Number.NEGATIVE_INFINITY);
  assert.equal(amplitudeAt(state, 1000 + config.fadeInMilliseconds + 100), config.maxAmplitude);
});

test('fade-out starts only after both hover and toggle are off', () => {
  const state = {
    hovering: true,
    toggleOn: true,
    activeStartedAt: 1000,
    amplitude: config.maxAmplitude,
    transitionStartAmplitude: 0,
    transitionStartedAt: 1000,
    fadeOutStartedAt: Number.NEGATIVE_INFINITY
  };
  const toggleOffAt = 1000 + config.fadeInMilliseconds + 100;
  updateInteractionState(state, { toggleOn: false }, toggleOffAt);
  updateInteractionState(state, { hovering: false }, toggleOffAt + 100);

  assert.equal(isInteractionActive(state), false);
  assert.equal(
    state.fadeOutStartedAt,
    toggleOffAt + 100 + config.fadeOutDelayMilliseconds
  );
  assert.equal(amplitudeAt(state, state.fadeOutStartedAt - 1), config.maxAmplitude);
});

test('toggle on reaches max amplitude and holds it', () => {
  const toggled = {
    hovering: false,
    toggleOn: true,
    transitionStartAmplitude: 0,
    transitionStartedAt: 1000,
    fadeOutStartedAt: Number.NEGATIVE_INFINITY
  };
  assert.equal(amplitudeAt(toggled, 1000), 0);
  assert.equal(amplitudeAt(toggled, 1000 + config.fadeInMilliseconds / 2), config.maxAmplitude / 2);
  assert.equal(amplitudeAt(toggled, 1000 + config.fadeInMilliseconds), config.maxAmplitude);
  assert.equal(amplitudeAt(toggled, 1000 + config.fadeInMilliseconds + 10000), config.maxAmplitude);
});

test('toggle on during hover continues from the current amplitude', () => {
  const state = {
    hovering: true,
    toggleOn: false,
    activeStartedAt: 2000,
    amplitude: 0,
    transitionStartAmplitude: 0,
    transitionStartedAt: 2000,
    fadeOutStartedAt: Number.NEGATIVE_INFINITY
  };
  const toggleOnAt = 2000 + config.fadeInMilliseconds * 0.4;

  updateInteractionState(state, { toggleOn: true }, toggleOnAt);

  assert.equal(state.transitionStartedAt, 2000);
  assert.equal(state.amplitude, config.maxAmplitude * 0.4);
  assert.equal(amplitudeAt(state, 2000 + config.fadeInMilliseconds), config.maxAmplitude);
});

test('hover fade-out reaches and remains at exactly zero', () => {
  const fadeOut = {
    hovering: false,
    toggleOn: false,
    transitionStartAmplitude: config.maxAmplitude,
    transitionStartedAt: 0,
    fadeOutStartedAt: 2000
  };
  const end = 2000 + config.fadeOutMilliseconds;
  assert.equal(amplitudeAt(fadeOut, end), 0);
  assert.equal(amplitudeAt(fadeOut, end + 1000), 0);
});

test('shader canvas defaults to twice the profile icon dimensions', () => {
  assert.equal(config.canvasScale, 2);
  assert.equal(config.maxAmplitude, 1);
});
