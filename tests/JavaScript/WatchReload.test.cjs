const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

const layout = fs.readFileSync(require.resolve('../../generators/layout.fsx'), 'utf8');
const script = layout.match(/let websocketScript\s*=\s*"""\s*<script[^>]*>([\s\S]*?)<\/script>/)[1];

test('watch reload connects to the viewed host and port, including LAN and HTTPS', () => {
  for (const [page, expected] of [
    ['http://192.168.0.18:8080/empty/', 'ws://192.168.0.18:8080/websocket'],
    ['http://localhost:8081/about/', 'ws://localhost:8081/websocket'],
    ['https://preview.example/empty/', 'wss://preview.example/websocket']
  ]) {
    let socket;
    let reloads = 0;
    const location = new URL(page);
    location.reload = () => reloads++;
    vm.runInNewContext(script, {
      URL,
      window: { location, addEventListener: (name, handler) => handler() },
      WebSocket: class { constructor(url) { this.url = url; socket = this; } }
    });
    assert.equal(socket.url, expected);
    socket.onclose();
    assert.equal(reloads, 0, 'initial connection failure must not cause a reload loop');
    socket.onopen();
    socket.onclose();
    assert.equal(reloads, 1, 'an established watch connection still reloads on server changes');
  }
});
