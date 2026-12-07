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
uniform int u_pass; // 0: face velocities, 1: height, 2: ink advection, 3: overflow
uniform float u_dt;
uniform float u_waveSpeed;
uniform float u_damping;
uniform float u_edgeDamping;
uniform float u_brushRadius;
uniform float u_waveImpulse;
uniform float u_dragStrength;
uniform float u_hoverStrength;
uniform float u_inkAmount;
uniform float u_inkRate;
uniform float u_inkFade;
uniform float u_inkCapacity;
uniform float u_inkSpread;
uniform bool u_pointerPressed;
uniform vec2 u_clickPosition;
uniform vec2 u_mouseVelocity;
uniform vec3 u_inkColor;
out vec4 outColor;

vec4 water(ivec2 p) {
    return texelFetch(u_water, clamp(p, ivec2(0), ivec2(u_stateResolution) - 1), 0);
}

vec4 inkAt(ivec2 p) {
    return texelFetch(u_ink, clamp(p, ivec2(0), ivec2(u_stateResolution) - 1), 0);
}

vec4 exchange(vec4 center, vec4 neighbor, float weight) {
    float difference = max(neighbor.a - u_inkCapacity, 0.0) - max(center.a - u_inkCapacity, 0.0);
    vec4 donor = difference > 0.0 ? neighbor : center;
    // The identical face flux has opposite signs in the two participating cells.
    return donor / max(donor.a, 0.000001) * difference * weight;
}

// RGBA32F interpolation without requiring OES_texture_float_linear.
vec4 bilinear(sampler2D source, vec2 uv) {
    vec2 p = clamp(uv * u_stateResolution - 0.5, vec2(0.0), u_stateResolution - 1.0);
    ivec2 a = ivec2(floor(p));
    ivec2 b = min(a + 1, ivec2(u_stateResolution) - 1);
    vec2 f = fract(p);
    return mix(mix(texelFetch(source, a, 0), texelFetch(source, ivec2(b.x, a.y), 0), f.x),
        mix(texelFetch(source, ivec2(a.x, b.y), 0), texelFetch(source, b, 0), f.x), f.y);
}

vec2 velocity(vec2 uv) {
    vec2 halfCell = 0.5 / u_stateResolution;
    // R/G live on the right/top cell faces, not at the cell centers.
    return vec2(bilinear(u_water, uv - vec2(halfCell.x, 0.0)).r,
        bilinear(u_water, uv - vec2(0.0, halfCell.y)).g);
}

float brush(vec2 uv, vec2 origin, vec2 domain) {
    float radius = max(u_brushRadius, 1.5 * max(domain.x / u_stateResolution.x, domain.y / u_stateResolution.y));
    vec2 delta = (uv - origin) * domain / radius;
    return exp(-dot(delta, delta) * 3.0);
}

void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec2 uv = gl_FragCoord.xy / u_stateResolution;
    vec2 domain = u_resolution / min(u_resolution.x, u_resolution.y);
    vec2 cell = domain / u_stateResolution;
    float edge = min(min(uv.x * domain.x, (1.0 - uv.x) * domain.x),
        min(uv.y * domain.y, (1.0 - uv.y) * domain.y));
    float damping = u_damping + u_edgeDamping * (1.0 - smoothstep(0.0, 0.08, edge));
    vec4 current = water(p);

    if (u_pass == 0) {
        vec2 gradient = vec2(water(p + ivec2(1, 0)).a - current.a,
            water(p + ivec2(0, 1)).a - current.a) / cell;
        vec2 flow = (current.rg - u_dt * u_waveSpeed * u_waveSpeed * gradient) * exp(-damping * u_dt);
        {
            vec2 faceX = uv + vec2(0.5 / u_stateResolution.x, 0.0);
            vec2 faceY = uv + vec2(0.0, 0.5 / u_stateResolution.y);
            float strength = u_mouseDown ? u_dragStrength : u_hoverStrength;
            flow += u_mouseVelocity * strength * u_dt
                * vec2(brush(faceX, u_mouse, domain), brush(faceY, u_mouse, domain));
        }
        if (p.x == int(u_stateResolution.x) - 1) flow.x = 0.0;
        if (p.y == int(u_stateResolution.y) - 1) flow.y = 0.0;
        float height = current.a;
        if (u_pointerPressed) height += u_waveImpulse * brush(uv, u_clickPosition, domain);
        outColor = vec4(flow, 0.0, height);
    } else if (u_pass == 1) {
        float left = p.x > 0 ? water(p - ivec2(1, 0)).r : 0.0;
        float below = p.y > 0 ? water(p - ivec2(0, 1)).g : 0.0;
        float divergence = (current.r - left) / cell.x + (current.g - below) / cell.y;
        outColor = vec4(current.rg, 0.0, (current.a - u_dt * divergence) * exp(-damping * u_dt));
    } else if (u_pass == 2) {
        vec2 middle = uv - 0.5 * u_dt * velocity(uv) / domain;
        vec2 origin = uv - u_dt * velocity(middle) / domain;
        vec4 ink = max(vec4(0.0), bilinear(u_ink, origin)) * exp(-u_inkFade * u_dt);
        float amount = u_pointerPressed ? u_inkAmount * brush(uv, u_clickPosition, domain) : 0.0;
        if (u_mouseDown) amount += u_inkRate * u_dt * brush(uv, u_mouse, domain);
        ink += vec4(u_inkColor, 1.0) * amount;
        // Keep overflow for the redistribution pass instead of clipping it away.
        outColor = ink;
    } else {
        vec4 ink = inkAt(p);
        vec2 inverseArea = 1.0 / (cell * cell);
        vec2 weight = min(0.24, u_inkSpread * u_dt) * inverseArea / max(inverseArea.x, inverseArea.y);
        // Four outgoing face weights total at most 0.96, preserving positivity.
        outColor = ink
            + exchange(ink, inkAt(p + ivec2(1, 0)), weight.x)
            + exchange(ink, inkAt(p - ivec2(1, 0)), weight.x)
            + exchange(ink, inkAt(p + ivec2(0, 1)), weight.y)
            + exchange(ink, inkAt(p - ivec2(0, 1)), weight.y);
    }
}
