// Pure helpers: all textures, grid dimensions, and settings are explicit inputs.
// 整数の画素座標をテクスチャの範囲内へ制限し、補間せずにRGBAを取得する。範囲外では端の値を使い、近傍参照での範囲外アクセスを防ぐ。
vec4 sampleClamped(sampler2D source, ivec2 p, vec2 resolution) {
    return texelFetch(source, clamp(p, ivec2(0), ivec2(resolution) - 1), 0);
}

// RGBA32F interpolation without requiring OES_texture_float_linear.
// 正規化座標の周囲4画素を読み、縦横の距離で補間したRGBAを返す。端では座標を制限し、浮動小数点テクスチャの線形補間拡張に依存せず滑らかに参照する。
vec4 sampleBilinear(sampler2D source, vec2 uv, vec2 resolution) {
    vec2 p = clamp(uv * resolution - 0.5, vec2(0.0), resolution - 1.0);
    ivec2 a = ivec2(floor(p));
    ivec2 b = min(a + 1, ivec2(resolution) - 1);
    vec2 f = fract(p);
    return mix(mix(texelFetch(source, a, 0), texelFetch(source, ivec2(b.x, a.y), 0), f.x),
        mix(texelFetch(source, ivec2(a.x, b.y), 0), texelFetch(source, b, 0), f.x), f.y);
}

// 作用位置からの距離を画面の縦横比とブラシ半径で補正し、中心ほど強いガウス形の重みを返す。低解像度でも作用が消えないよう、半径の下限を格子幅から定める。
float brushWeight(vec2 uv, vec2 origin, vec2 domain, vec2 resolution, float brushRadius) {
    float radius = max(brushRadius, 1.5 * max(domain.x / resolution.x, domain.y / resolution.y));
    vec2 delta = (uv - origin) * domain / radius;
    return exp(-dot(delta, delta) * 3.0);
}

// 通常の減衰率に、画面端へ近づくほど強くなる追加減衰率を加えて返す。水面の高さと流速で共通の減衰を使い、外周付近の波を弱める。
float waterDamping(vec2 uv, vec2 domain, float damping, float edgeDamping) {
    float edge = min(min(uv.x * domain.x, (1.0 - uv.x) * domain.x),
        min(uv.y * domain.y, (1.0 - uv.y) * domain.y));
    return damping + edgeDamping * (1.0 - smoothstep(0.0, 0.08, edge));
}
