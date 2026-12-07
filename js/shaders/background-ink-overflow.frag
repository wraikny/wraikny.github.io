#version 300 es
precision highp float;
precision highp sampler2D;
// @background-common

uniform sampler2D u_ink;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_dt;
uniform float u_inkCapacity;
uniform float u_inkSpread;
out vec4 outColor;

// 2セルの容量超過量の差から移動量を求め、移動元の混合色とともにRGBAの増減を返す。同じ境界を双方で逆符号に評価し、色の各成分とインク量を保存する。
vec4 exchange(vec4 center, vec4 neighbor, float weight) {
    float difference = max(neighbor.a - u_inkCapacity, 0.0) - max(center.a - u_inkCapacity, 0.0);
    vec4 donor = difference > 0.0 ? neighbor : center;
    // The identical face flux has opposite signs in the two participating cells.
    return donor / max(donor.a, 0.000001) * difference * weight;
}

// 上下左右のセルと容量超過分を交換し、広がったインクの色・濃度を返す。格子幅で縦横の交換係数を補正し、流出係数の合計を制限して負の濃度を防ぐ。
vec4 redistributeInkOverflow(ivec2 p, vec2 cell) {
    vec4 ink = sampleClamped(u_ink, p, u_stateResolution);
    vec2 inverseArea = 1.0 / (cell * cell);
    vec2 weight = min(0.24, u_inkSpread * u_dt) * inverseArea / max(inverseArea.x, inverseArea.y);
    // Four outgoing face weights total at most 0.96, preserving positivity.
    return ink
        + exchange(ink, sampleClamped(u_ink, p + ivec2(1, 0), u_stateResolution), weight.x)
        + exchange(ink, sampleClamped(u_ink, p - ivec2(1, 0), u_stateResolution), weight.x)
        + exchange(ink, sampleClamped(u_ink, p + ivec2(0, 1), u_stateResolution), weight.y)
        + exchange(ink, sampleClamped(u_ink, p - ivec2(0, 1), u_stateResolution), weight.y);
}

// 画素の格子座標と画面の縦横比から格子幅を求め、インクの容量超過分を再分配する。移流と供給の後のインクを読み、次のインクstateへ出力する。
void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    outColor = redistributeInkOverflow(p, domain / u_stateResolution);
}
