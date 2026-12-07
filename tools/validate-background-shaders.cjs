// Validate the same assembled sources used by the browser. Requires glslangValidator.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const config = require('../js/shader-config.js');
const { composeShaderSource } = require('../js/background_shader.js');
const root = path.resolve(__dirname, '..');
const read = url => fs.readFileSync(path.join(root, url.replace(/^\//, '')), 'utf8');
const common = read(config.commonShaderUrl);
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'background-glsl-'));
try {
  for (const url of [config.waterVelocityShaderUrl, config.waterHeightShaderUrl,
    config.inkAdvectionShaderUrl, config.inkOverflowShaderUrl, config.displayShaderUrl]) {
    const file = path.join(directory, path.basename(url));
    fs.writeFileSync(file, composeShaderSource(common, read(url)));
    const result = spawnSync('glslangValidator', [file], { encoding: 'utf8', windowsHide: true });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`${url}:\n${result.stdout}${result.stderr}`);
    console.log(`PASS: ${url}`);
  }
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
