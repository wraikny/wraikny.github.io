#version 300 es
precision highp float;
precision highp sampler2D;
// @background-common

uniform sampler2D u_water;
uniform sampler2D u_ink;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_dt;
uniform vec2 u_mouse;
uniform bool u_mouseDown;
uniform bool u_pointerPressed;
uniform vec2 u_clickPosition;
uniform float u_brushRadius;
uniform vec3 u_inkColor;
uniform float u_inkAmount;
uniform float u_inkRate;
uniform float u_inkFade;
out vec4 outColor;

// セルの右側・上側の境界に格納された流速を、各軸で半セルずらして補間する。指定した正規化座標でインクの移流に使う水平流速を返す。
vec2 velocity(vec2 uv) {
    vec2 halfCell = 0.5 / u_stateResolution;
    // R/G live on the right/top cell faces, not at the cell centers.
    return vec2(sampleBilinear(u_water, uv - vec2(halfCell.x, 0.0), u_stateResolution).r,
        sampleBilinear(u_water, uv - vec2(0.0, halfCell.y), u_stateResolution).g);
}

// 流速を使って中点法でインクの移動元を逆追跡し、補間した色・濃度を減衰させる。クリックと長押しの供給を加え、容量超過分も後続の再分配用に保持して返す。
vec4 advectAndInjectInk(vec2 uv, vec2 domain) {
    vec2 middle = uv - 0.5 * u_dt * velocity(uv) / domain;
    vec2 origin = uv - u_dt * velocity(middle) / domain;
    vec4 ink = max(vec4(0.0), sampleBilinear(u_ink, origin, u_stateResolution)) * exp(-u_inkFade * u_dt);
    float amount = u_pointerPressed ? u_inkAmount * brushWeight(uv, u_clickPosition, domain, u_stateResolution, u_brushRadius) : 0.0;
    if (u_mouseDown) amount += u_inkRate * u_dt * brushWeight(uv, u_mouse, domain, u_stateResolution, u_brushRadius);
    ink += vec4(u_inkColor, 1.0) * amount;
    // Keep overflow for the redistribution pass instead of clipping it away.
    return ink;
}

// state上の画素を正規化座標へ変換し、画面の縦横比を使ってインクの移流と供給を実行する。更新済みの水面を参照し、次のインクstateへ出力する。
void main() {
    vec2 uv = gl_FragCoord.xy / u_stateResolution;
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    outColor = advectAndInjectInk(uv, domain);
}
