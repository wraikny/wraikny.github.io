#version 300 es
precision highp float;
precision highp sampler2D;
// @background-common

uniform sampler2D u_water;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_dt;
uniform float u_waveSpeed;
uniform float u_damping;
uniform float u_edgeDamping;
uniform vec2 u_mouse;
uniform bool u_mouseDown;
uniform vec2 u_mouseVelocity;
uniform float u_dragStrength;
uniform float u_hoverStrength;
uniform float u_brushRadius;
uniform bool u_pointerPressed;
uniform vec2 u_clickPosition;
uniform float u_waveImpulse;
out vec4 outColor;

// 隣接セルの高さの差から境界の流速を更新し、減衰とカーソルの力を加える。外周へ出る流速は0とし、押下時の水面変位とともにRGBAへ格納して返す。
vec4 updateWaterVelocity(ivec2 p, vec2 uv, vec2 domain, vec2 cell) {
    vec4 current = sampleClamped(u_water, p, u_stateResolution);
    float damping = waterDamping(uv, domain, u_damping, u_edgeDamping);
    vec2 gradient = vec2(sampleClamped(u_water, p + ivec2(1, 0), u_stateResolution).a - current.a,
        sampleClamped(u_water, p + ivec2(0, 1), u_stateResolution).a - current.a) / cell;
    vec2 flow = (current.rg - u_dt * u_waveSpeed * u_waveSpeed * gradient) * exp(-damping * u_dt);
    vec2 faceX = uv + vec2(0.5 / u_stateResolution.x, 0.0);
    vec2 faceY = uv + vec2(0.0, 0.5 / u_stateResolution.y);
    float strength = u_mouseDown ? u_dragStrength : u_hoverStrength;
    flow += u_mouseVelocity * strength * u_dt
        * vec2(brushWeight(faceX, u_mouse, domain, u_stateResolution, u_brushRadius),
            brushWeight(faceY, u_mouse, domain, u_stateResolution, u_brushRadius));
    if (p.x == int(u_stateResolution.x) - 1) flow.x = 0.0;
    if (p.y == int(u_stateResolution.y) - 1) flow.y = 0.0;
    float height = current.a;
    if (u_pointerPressed) height += u_waveImpulse * brushWeight(uv, u_clickPosition, domain, u_stateResolution, u_brushRadius);
    return vec4(flow, 0.0, height);
}

// 描画中の画素をstateの格子座標と正規化座標へ変換し、画面の縦横比から格子幅を求める。流速更新の結果を次の水面stateへ出力する。
void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec2 uv = gl_FragCoord.xy / u_stateResolution;
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    outColor = updateWaterVelocity(p, uv, domain, domain / u_stateResolution);
}
