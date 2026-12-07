#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D u_water;
uniform sampler2D u_ink;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_time;
uniform vec4 u_date;
uniform vec2 u_mouse;
uniform bool u_mouseDown;
out vec4 outColor;

vec4 sampleState(sampler2D source, vec2 uv) {
    vec2 p = clamp(uv * u_stateResolution - 0.5, vec2(0.0), u_stateResolution - 1.0);
    ivec2 a = ivec2(floor(p));
    ivec2 b = min(a + 1, ivec2(u_stateResolution) - 1);
    vec2 f = fract(p);
    return mix(mix(texelFetch(source, a, 0), texelFetch(source, ivec2(b.x, a.y), 0), f.x),
        mix(texelFetch(source, ivec2(a.x, b.y), 0), texelFetch(source, b, 0), f.x), f.y);
}

float radial(vec2 uv, vec2 center, float stop) {
    vec2 radius = max(center, 1.0 - center) * sqrt(2.0);
    return 1.0 - clamp(length((uv - center) / radius) / stop, 0.0, 1.0);
}

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 texel = 1.0 / u_stateResolution;
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    vec2 slope = vec2(
        sampleState(u_water, uv + vec2(texel.x, 0.0)).a - sampleState(u_water, uv - vec2(texel.x, 0.0)).a,
        sampleState(u_water, uv + vec2(0.0, texel.y)).a - sampleState(u_water, uv - vec2(0.0, texel.y)).a
    ) / (2.0 * texel * domain);
    vec3 normal = normalize(vec3(-slope * 0.45, 1.0));
    vec2 refracted = clamp(uv + normal.xy * 0.015, 0.0, 1.0);
    vec2 topUV = vec2(refracted.x, 1.0 - refracted.y);
    // Match body::before's CSS gradient direction and farthest-corner ellipses.
    float angle = radians(155.0);
    vec2 direction = vec2(sin(angle), -cos(angle));
    float t = clamp(0.5 + dot((topUV - 0.5) * u_resolution, direction)
        / dot(abs(direction), u_resolution), 0.0, 1.0);
    vec3 base = vec3(13.0, 19.0, 32.0) / 255.0;
    vec3 color = t < 0.65
        ? mix(vec3(20.0, 30.0, 45.0) / 255.0, base, t / 0.65)
        : mix(base, vec3(21.0, 28.0, 43.0) / 255.0, (t - 0.65) / 0.35);
    color = mix(color, vec3(153.0, 127.0, 92.0) / 255.0,
        0.06 * radial(topUV, vec2(0.35, 1.0), 0.55));
    color = mix(color, vec3(112.0, 91.0, 143.0) / 255.0,
        0.16 * radial(topUV, vec2(1.0, 0.3), 0.6));
    color = mix(color, vec3(55.0, 116.0, 112.0) / 255.0,
        0.18 * radial(topUV, vec2(0.08, 0.0), 0.55));

    vec4 ink = sampleState(u_ink, refracted);
    vec3 inkColor = ink.rgb / max(ink.a, 0.000001);
    color = mix(color, inkColor, 1.0 - exp(-ink.a * 1.6));
    vec3 light = normalize(vec3(0.4, 0.5, 1.0));
    float highlight = pow(max(dot(normal, light), 0.0), 24.0) - pow(light.z, 24.0);
    color += vec3(0.14, 0.22, 0.24) * dot(normal.xy, vec2(0.6, 0.8)) + highlight * 0.24;
    outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
