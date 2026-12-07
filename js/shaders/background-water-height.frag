#version 300 es
precision highp float;
precision highp sampler2D;
// @background-common

uniform sampler2D u_water;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_dt;
uniform float u_damping;
uniform float u_edgeDamping;
out vec4 outColor;

// 更新済みの境界流速からセルへの流入・流出の差を求め、水面の高さを進めて減衰させる。左端と下端の外側の流速は0とし、流速自体はそのまま返す。
vec4 updateWaterHeight(ivec2 p, vec2 uv, vec2 domain, vec2 cell) {
    vec4 current = sampleClamped(u_water, p, u_stateResolution);
    float damping = waterDamping(uv, domain, u_damping, u_edgeDamping);
    float left = p.x > 0 ? sampleClamped(u_water, p - ivec2(1, 0), u_stateResolution).r : 0.0;
    float below = p.y > 0 ? sampleClamped(u_water, p - ivec2(0, 1), u_stateResolution).g : 0.0;
    float divergence = (current.r - left) / cell.x + (current.g - below) / cell.y;
    return vec4(current.rg, 0.0, (current.a - u_dt * divergence) * exp(-damping * u_dt));
}

// state上の画素位置と画面の縦横比から計算領域を定め、高さ更新を実行する。流速更新後の水面を読み、次の水面stateへRGBAを出力する。
void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec2 uv = gl_FragCoord.xy / u_stateResolution;
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    outColor = updateWaterHeight(p, uv, domain, domain / u_stateResolution);
}
