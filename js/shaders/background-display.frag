#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D u_state;
uniform vec2 u_resolution;
uniform vec2 u_stateResolution;
uniform float u_time;
uniform vec4 u_date;
uniform vec2 u_mouse;
uniform bool u_mouseDown;
out vec4 outColor;

float radial(vec2 uv, vec2 center, float stop) {
    vec2 radius = max(center, 1.0 - center) * sqrt(2.0);
    return 1.0 - clamp(length((uv - center) / radius) / stop, 0.0, 1.0);
}

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution;
    vec2 topUV = vec2(uv.x, 1.0 - uv.y);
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

    vec2 aspect = u_resolution / min(u_resolution.x, u_resolution.y);
    float light = 0.0;
    for (int i = 0; i < 16; ++i) {
        vec4 click = texelFetch(u_state, ivec2(i, 0), 0);
        float age = u_time - click.z;
        if (click.w < 0.5 || age < 0.0 || age > 4.0) continue;
        float distanceFromRing = abs(length((uv - click.xy) * aspect) - age * 0.45);
        float width = max(0.004, 1.5 / min(u_resolution.x, u_resolution.y));
        float ring = 1.0 - smoothstep(width, width * 3.0, distanceFromRing);
        light += ring * (1.0 - smoothstep(0.0, 4.0, age));
    }
    color += vec3(0.10, 0.20, 0.22) * min(light, 1.5);
    outColor = vec4(color, 1.0);
}
