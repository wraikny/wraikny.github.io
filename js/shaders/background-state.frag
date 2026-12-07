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
uniform bool u_pointerPressed;
uniform vec2 u_clickPosition;
out vec4 outColor;

void main() {
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    // The first 16 texels store click origins, start times, and validity.
    // The rest of the configured texture is available for other state.
    outColor = texelFetch(u_state, pixel, 0);
    if (u_pointerPressed && pixel.y == 0 && pixel.x < 16) {
        outColor = pixel.x == 0
            ? vec4(u_clickPosition, u_time, 1.0)
            : texelFetch(u_state, pixel - ivec2(1, 0), 0);
    }
}
