precision mediump float;

// JavaScript updates these uniforms while the pointer interaction is active.
uniform float u_time;
uniform float u_amplitude;
varying vec2 v_uv;

const float PI = 3.1415926535897932384626433832795;
const float TAU = PI * 2.0;

// 色相・彩度・明度で指定されたHSV色をRGBへ変換する。色相を周期的に折り返し、虹色の枠に使う各色成分を生成する。
// https://gist.github.com/983/e170a24ae8eba2cd174f
vec3 hsv2rgb(vec3 c)
{
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

// HSVAの色成分をRGBへ変換し、入力のアルファ値をそのまま組み合わせてRGBAを返す。枠の各波形の色と透明度をまとめて扱う。
vec4 hsva2rgba(vec4 c)
{
  return vec4(hsv2rgb(c.xyz), c.w);
}

// 画像中央と枠外の画素を除き、角度に応じた虹色と時間変化する複数の波形を重ねる。操作に応じた振幅で枠を描き、有効な色が残る画素だけを出力する。
void main() {
  if (u_time < 0.0) discard;
  vec2 point = (v_uv - 0.5) * 2.0;
  if (length(point) < 0.4) discard;

  float amp = clamp(u_amplitude, 0.0, 1.0);
  if (amp < 0.0001) discard;

  amp = amp * amp * 1.2; // Smooth the amplitude curve.

  float radius = 0.5 + amp * 0.05;

  float maxRadius = 0.5 + amp * 0.2;
  if (length(point) > maxRadius) discard;

  float angle = atan(point.y, point.x);

  vec4 col = vec4(0.0);

  float grad = angle / TAU;

  float radiusOffset = radius + 0.01 * amp;
  float angleOffset = TAU / 3.0;
  float heatBeat = (0.02 * amp * pow(sin(u_time * TAU / 2.0 * (80.0 / 60.0)), 4.0));
  float len = length(point) - heatBeat;

  #define WAVE(N, AMP, FREQ, SPEED) (radiusOffset + (AMP) * amp * sin(angle*(FREQ) - u_time * (SPEED) + angleOffset * (N)))

  if (len < WAVE(0.0, 0.03, 2.0, 2.07)) {
    col += hsva2rgba(vec4(grad, 0.8, 0.8, 0.8));
  }

  if (len < WAVE(1.0, 0.035, 2.0, 2.07)) {
    col += hsva2rgba(vec4(fract(grad + 0.2), 0.8, 0.8, 0.8));
  }

  if (len < WAVE(2.0, 0.04, 2.0, -2.53)) {
    col += hsva2rgba(vec4(fract(grad + 0.4), 0.8, 0.8, 0.8));
  }

  if (len < WAVE(0.0, 0.01, 3.0, 5.51)) {
    col += hsva2rgba(vec4(fract(grad + 0.8), 0.2, 0.2, 0.8));
  }

  col.a = clamp(col.a, 0.0, 1.0);
  if (col.a <= 0.0) discard;

  gl_FragColor = col;
}
