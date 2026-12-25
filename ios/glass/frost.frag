#version 300 es
// What an element that filters the page behind it, by `backdrop-filter`, does to a backdrop. Copies the rest.
precision highp float;
uniform sampler2D uImage;
// The centre, half size and corners of what shows of the element, in target pixels.
uniform vec4 uClip;
uniform float uClipRadius;
uniform float uOpacity;
// The blur's radius in target pixels.
uniform float uBlur;
uniform vec4 uColor[3];
in vec2 vUnit;
out vec4 color;

void main() {
  vec2 q = abs(gl_FragCoord.xy - uClip.xy) - uClip.zw + uClipRadius;
  float distance = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - uClipRadius;
  float inside = clamp(0.5 - distance, 0.0, 1.0) * uOpacity;
  float texels = uBlur * 1.6;
  vec4 soft = textureLod(uImage, vUnit, max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels)));
  vec4 c = vec4(soft.rgb / max(soft.a, 1e-4), 1.0);
  c.rgb = clamp(vec3(dot(uColor[0], c), dot(uColor[1], c), dot(uColor[2], c)), 0.0, 1.0);
  color = mix(textureLod(uImage, vUnit, 0.0), vec4(c.rgb * soft.a, soft.a), inside);
}
