#version 300 es
precision highp float;
precision highp sampler2D;
// @background-common

uniform sampler2D u_water;
uniform sampler2D u_ink;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_time;
uniform vec4 u_date;
uniform vec2 u_mouse;
uniform bool u_mouseDown;
out vec4 outColor;

// Match the CSS background palette; RGB values are written in 8-bit notation.
const vec3 BACKGROUND_BASE_COLOR = vec3(13.0, 19.0, 32.0) / 255.0;
const vec3 BACKGROUND_START_COLOR = vec3(20.0, 30.0, 45.0) / 255.0;
const vec3 BACKGROUND_END_COLOR = vec3(21.0, 28.0, 43.0) / 255.0;
const vec3 GOLD_GLOW_COLOR = vec3(153.0, 127.0, 92.0) / 255.0;
const vec3 PURPLE_GLOW_COLOR = vec3(112.0, 91.0, 143.0) / 255.0;
const vec3 TEAL_GLOW_COLOR = vec3(55.0, 116.0, 112.0) / 255.0;

// Surface shape and displacement in normalized screen coordinates.
const float SURFACE_NORMAL_STRENGTH = 0.45;
const float REFRACTION_UV_SCALE = 0.015;

// Bottom-left UV origin; angles are counterclockwise from the positive X axis.
const float BACKGROUND_GRADIENT_ANGLE_DEGREES = -65.0;
const float BACKGROUND_BASE_STOP = 0.65;
const float BACKGROUND_END_SEGMENT_LENGTH = 0.35;
const vec2 GOLD_GLOW_CENTER = vec2(0.35, 0.0);
const float GOLD_GLOW_END = 0.55;
const float GOLD_GLOW_OPACITY = 0.06;
const vec2 PURPLE_GLOW_CENTER = vec2(1.0, 0.7);
const float PURPLE_GLOW_END = 0.6;
const float PURPLE_GLOW_OPACITY = 0.16;
const vec2 TEAL_GLOW_CENTER = vec2(0.08, 1.0);
const float TEAL_GLOW_END = 0.55;
const float TEAL_GLOW_OPACITY = 0.18;

// Convert premultiplied ink concentration to a visible color and opacity.
const float INK_DENSITY_EPSILON = 0.000001;
const float INK_OPACITY_DENSITY_SCALE = 1.6;

// Directional shading and the specular highlight on the water surface.
const vec3 KEY_LIGHT_DIRECTION = vec3(0.4, 0.5, 1.0);
const vec2 SURFACE_SHADE_DIRECTION = vec2(0.6, 0.8);
const float SURFACE_SHADE_STRENGTH = 0.35;
const float MIN_SURFACE_BRIGHTNESS = 0.65;
const float SPECULAR_EXPONENT = 24.0;
const float SPECULAR_STRENGTH = 0.24;

// 設定されたstate解像度を共通の4点補間関数へ渡し、指定した正規化座標のRGBAを取得する。水面とインクを表示用の任意の座標で滑らかに参照する。
vec4 sampleState(sampler2D source, vec2 uv) {
    return sampleBilinear(source, uv, u_stateResolution);
}

// 正規化座標から、画面の最遠隅を基準とする楕円状の光の重みを求める。中心を1とし、指定した終端位置まで距離に応じて0へ減衰させる。
float radialGlowWeight(vec2 uv, vec2 center, float stop) {
    // Farthest-corner ellipse: expand the farthest-side radii by sqrt(2).
    vec2 radius = max(center, 1.0 - center) * sqrt(2.0);
    return 1.0 - clamp(length((uv - center) / radius) / stop, 0.0, 1.0);
}

// 水面の上下左右の高さを中央差分で比較し、格子幅と画面の縦横比を考慮した傾きを求める。法線の強度を適用し、照明と屈折に使う単位法線を返す。
vec3 waterNormal(vec2 uv, vec2 domain) {
    vec2 texel = 1.0 / u_stateResolution;
    // Central differences span two cells along each axis.
    vec2 slope = vec2(
        sampleState(u_water, uv + vec2(texel.x, 0.0)).a - sampleState(u_water, uv - vec2(texel.x, 0.0)).a,
        sampleState(u_water, uv + vec2(0.0, texel.y)).a - sampleState(u_water, uv - vec2(0.0, texel.y)).a
    ) / (2.0 * texel * domain);
    return normalize(vec3(-slope * SURFACE_NORMAL_STRENGTH, 1.0));
}

// 水面法線の横方向成分に応じて参照座標をずらし、屈折風の歪みを作る。ずらした座標を0〜1へ制限し、背景色とインクを参照する座標として返す。
vec2 refractedUV(vec2 uv, vec3 normal) {
    return clamp(uv + normal.xy * REFRACTION_UV_SCALE, 0.0, 1.0);
}

// 正規化座標を設定された角度の軸へ投影し、画面サイズを考慮したグラデーション位置を求める。開始色・基調色・終端色を補間して背景色を返す。
vec3 linearBackgroundColor(vec2 uv) {
    float angle = radians(BACKGROUND_GRADIENT_ANGLE_DEGREES);
    vec2 direction = vec2(cos(angle), sin(angle));
    float t = clamp(0.5 + dot((uv - 0.5) * u_resolution, direction)
        / dot(abs(direction), u_resolution), 0.0, 1.0);
    return t < BACKGROUND_BASE_STOP
        ? mix(BACKGROUND_START_COLOR, BACKGROUND_BASE_COLOR, t / BACKGROUND_BASE_STOP)
        : mix(BACKGROUND_BASE_COLOR, BACKGROUND_END_COLOR,
            (t - BACKGROUND_BASE_STOP) / BACKGROUND_END_SEGMENT_LENGTH);
}

// 正規化座標から、線形グラデーションに金・紫・青緑の楕円状の光を順に重ねる。従来の配色を再現した背景色を返す。
vec3 backgroundColor(vec2 uv) {
    vec3 color = linearBackgroundColor(uv);
    color = mix(color, GOLD_GLOW_COLOR,
        GOLD_GLOW_OPACITY * radialGlowWeight(uv, GOLD_GLOW_CENTER, GOLD_GLOW_END));
    color = mix(color, PURPLE_GLOW_COLOR,
        PURPLE_GLOW_OPACITY * radialGlowWeight(uv, PURPLE_GLOW_CENTER, PURPLE_GLOW_END));
    color = mix(color, TEAL_GLOW_COLOR,
        TEAL_GLOW_OPACITY * radialGlowWeight(uv, TEAL_GLOW_CENTER, TEAL_GLOW_END));
    return color;
}

// 濃度で重み付けされたRGBからインクの色を復元し、濃度を不透明度へ変換して背景へ合成する。濃度がほぼ0の場合もゼロ除算を避ける。
vec3 compositeInk(vec3 background, vec2 uv) {
    vec4 ink = sampleState(u_ink, uv);
    vec3 inkColor = ink.rgb / max(ink.a, INK_DENSITY_EPSILON);
    float opacity = 1.0 - exp(-ink.a * INK_OPACITY_DENSITY_SCALE);
    return mix(background, inkColor, opacity);
}

// 水面法線から陰影と鏡面反射を求め、合成済みの色へ適用する。陰影は元の色に対する倍率として下限を設け、暗い背景やインクの黒つぶれを防ぐ。平面の色は維持する。
vec3 waterLighting(vec3 color, vec3 normal) {
    vec3 light = normalize(KEY_LIGHT_DIRECTION);
    // Subtract the flat surface's highlight to retain the original resting color.
    float highlight = pow(max(dot(normal, light), 0.0), SPECULAR_EXPONENT) - pow(light.z, SPECULAR_EXPONENT);
    float brightness = max(MIN_SURFACE_BRIGHTNESS,
        1.0 + SURFACE_SHADE_STRENGTH * dot(normal.xy, SURFACE_SHADE_DIRECTION)
            + min(highlight, 0.0) * SPECULAR_STRENGTH);
    return color * brightness + max(highlight, 0.0) * SPECULAR_STRENGTH;
}

// 画面座標から水面の法線と屈折座標を求め、背景色・インク・照明を順に合成する。最終的なRGBを表示範囲へ制限し、不透明な背景として出力する。
void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    vec3 normal = waterNormal(uv, domain);
    vec2 refracted = refractedUV(uv, normal);
    vec3 color = compositeInk(backgroundColor(refracted), refracted);
    color = waterLighting(color, normal);
    outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
