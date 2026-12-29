#version 300 es
// Liquid Glass: iOS's `glassBackground` filter and the highlight above it, in one pass. The optics follow QuartzCore as
// written down by ktiays (MIT, github.com/ktiays/IPR) and Glass HQ (MIT, see LICENSE). The names are those of optics.ts.
// Distances are points, negative inside.
precision highp float;

uniform sampler2D uBackdrop;
// Pixels to points of the glass: scale xy, offset zw. And those to the backdrop's texture.
uniform vec4 uFragment;
uniform vec4 uMap;
// Texels of the backdrop to a point, and points to a pixel.
uniform float uDensity;
uniform float uPixel;
// Centre and half size, and the radius of its corners.
uniform vec4 uShape;
uniform float uRadius;
// Or, for a drop, the width and height of each corner, clockwise from the top left, and how full they are: 2 is an ellipse, 0 no drop.
uniform vec2 uCorners[4];
uniform float uFull;
// A round one that flows into it: its centre and radius, or none, and how far the two flow together.
uniform vec4 uBud;
// A tail that points out of its upper edge, or down out of the lower one: where its tip is across, and how high. 0 is none.
uniform vec2 uTail;
uniform float uRecipe[RECIPE_LENGTH];
uniform vec4 uFace[3];
uniform vec4 uBleed[3];
// The pill on a choice in the glass: its centre and half size, or no size, and its colours.
uniform vec4 uPill;
uniform vec4 uPillFace[3];
// The colour laid over what the glass shows, under its light.
uniform vec4 uTint;
// How much of the page it shows as it is, while it pours.
uniform float uClear;

out vec4 color;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// How much further than its radius a corner of iOS begins to turn.
const float EXPANSION = 1.516390;
// How far apart lie the nine places of the glass that a pill blurs into one.
const float PILL_BLUR = 1.5;
// The way out of a tail's sides, how round its tip is, and how far it flows together with the panel.
const vec2 TAIL_SIDE = vec2(0.7437, 0.6685);
const float TAIL_TIP = 3.11;
const float TAIL_MELD = 1.804;

float unit(float value) { return clamp(value, 0.0, 1.0); }
vec2 unit2(vec2 value) { return clamp(value, 0.0, 1.0); }
vec3 unit3(vec3 value) { return clamp(value, 0.0, 1.0); }
vec3 apply(vec4 rows[3], vec3 c) {
  vec4 v = vec4(c, 1.0);
  return vec3(dot(rows[0], v), dot(rows[1], v), dot(rows[2], v));
}

// ---- The shape: the distance to the edge and the direction away from it ----

// A corner whose curvature eases into the straight sides. `circle` is 1 on an axis too short for that, where it is a circle's.
vec3 corner(vec2 p, vec2 halfSize, float radius) {
  float extent = max(radius, 0.001) * EXPANSION;
  vec2 circle = clamp((EXPANSION - halfSize / max(radius, 0.001)) / (EXPANSION - 1.0), 0.0, 1.0);
  float inset = mix(extent, radius, max(circle.x, circle.y));
  vec2 q = p - halfSize + inset;
  vec2 u = max(vec2(0.0), (p - halfSize + extent) / extent);
  float along = length(u);
  float high = max(u.x, u.y);
  float t = high > 0.0 ? min(u.x, u.y) / high : 0.0;
  float ease = (((-0.5398552 * t + 1.8142069) * t - 1.9336953) * t + 0.3369532) * t + 0.4460091;
  float smooth_ = along + 1.0 - 1.0 / (1.0 - t * t * unit(along) * ease);
  float round_ = length(max(EXPANSION * u - (EXPANSION - 1.0), 0.0)) / EXPANSION + 1.0 - 1.0 / EXPANSION;
  vec2 mixed = mix(vec2(smooth_), vec2(round_), circle);
  float turn = u.y > u.x ? 1.0 : -1.0;
  float contour = mix(mixed.x, mixed.y, unit(0.5 - turn + turn * t)) - 1.0;
  vec2 outside = max(vec2(0.0), q);
  vec2 normal = dot(outside, outside) > 0.0 ? normalize(outside) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  return vec3(min(max(q.x, q.y), 0.0) + extent * contour, normal);
}

vec3 drop(vec2 local, vec2 side) {
  for (int i = 0; i < 4; i += 1) {
    vec2 way = vec2(i == 1 || i == 2 ? 1.0 : -1.0, i > 1 ? 1.0 : -1.0);
    vec2 radius = max(uCorners[i], 0.001);
    vec2 q = (local * way - uShape.zw) / radius + 1.0;
    if (q.x <= 0.0 || q.y <= 0.0) continue;
    float along = max(pow(pow(q.x, uFull) + pow(q.y, uFull), 1.0 / uFull), 0.001);
    vec2 slope = pow(q / along, vec2(uFull - 1.0)) / radius;
    return vec3((along - 1.0) / length(slope), normalize(slope) * way);
  }
  vec2 beyond = abs(local) - uShape.zw;
  return beyond.x > beyond.y ? vec3(beyond.x, side.x, 0.0) : vec3(beyond.y, 0.0, side.y);
}

vec3 tail(vec2 p) {
  float way = uTail.y > 0.0 ? -1.0 : 1.0;
  vec2 side = vec2(p.x < uTail.x ? -1.0 : 1.0, way);
  float out_ = (p.y - uShape.y) * way - uShape.w;
  vec2 q = vec2(abs(p.x - uTail.x), out_ - abs(uTail.y) + TAIL_TIP);
  bool isTip = q.y * TAIL_SIDE.x > q.x * TAIL_SIDE.y;
  float distance = isTip ? length(q) : dot(q, TAIL_SIDE);
  // It goes no deeper into the panel than the light does, and not out of its sides.
  float inside = max(-out_ - 24.0, abs(p.x - uShape.x) - uShape.z + TAIL_MELD);
  return vec3(max(distance - TAIL_TIP, inside), (isTip ? normalize(q) : TAIL_SIDE) * side);
}

// Two shapes as one, with a neck between them.
vec3 join(vec3 a, vec3 b, float meld) {
  float share = unit(0.5 + 0.5 * (a.x - b.x) / max(meld, 0.001));
  vec2 way = mix(a.yz, b.yz, share);
  // Between two that face each other there is no way out.
  return vec3(mix(a.x, b.x, share) - meld * share * (1.0 - share), way / max(length(way), 0.001));
}

vec3 field(vec2 p) {
  vec2 local = p - uShape.xy;
  vec2 side = vec2(local.x < 0.0 ? -1.0 : 1.0, local.y < 0.0 ? -1.0 : 1.0);
  vec3 shape = uFull > 0.0 ? drop(local, side) : corner(abs(local), uShape.zw, uRadius) * vec3(1.0, side);
  vec2 normal = shape.yz;
  vec2 ellipse = vec2(local.x, uShape.z * local.y / uShape.w);
  if (uRecipe[ovalization] > 0.0 && dot(ellipse, ellipse) > 0.0) normal = normalize(mix(normal, normalize(ellipse), uRecipe[ovalization]));
  shape = vec3(shape.x, normal);
  if (uTail.y != 0.0) shape = join(shape, tail(p), TAIL_MELD);
  if (uBud.z > 0.0) {
    vec2 away = p - uBud.xy;
    float middle = max(length(away), 0.001);
    shape = join(shape, vec3(middle - uBud.z, away / middle), uBud.w);
  }
  return shape;
}

// ---- The backdrop ----

vec3 page(vec2 p, float radius) {
  float texels = radius * uDensity * 1.6;
  vec4 c = textureLod(uBackdrop, p * uMap.xy + uMap.zw, max(0.0, log2(texels < 2.0 ? texels * 0.5 + 1.0 : texels)));
  return c.rgb / max(c.a, 1e-4);
}

// A quarter circle's worth of bend, strongest at the edge and gone at `height`.
float bend(float depth, float amount, float height) {
  float s = unit(depth / height);
  return amount * (1.0 - sqrt((2.0 - s) * s));
}

// The blur's radius at a distance from the edge.
float blurAt(float distance) {
  float inner = unit((distance - uRecipe[blurDepth]) / (-1.0 - uRecipe[blurDepth]));
  float share = mix(uRecipe[blurAt0], uRecipe[blurAt1], inner);
  share -= (uRecipe[blurAt1] - uRecipe[blurAt2]) * unit(distance + 1.0);
  share -= distance >= 0.0 ? uRecipe[blurAt2] - uRecipe[blurAt3] : 0.0;
  return uRecipe[blur] * share;
}

vec3 tone(vec3 c) {
  float complement = 1.0 - unit(uRecipe[maxLuma]);
  float luma = dot(LUMA, c);
  float scale = unit(1.0 - luma * complement);
  return apply(uFace, mix(vec3(scale * luma), scale * c, 1.0 + 0.3 * (1.0 - scale)));
}

vec3 face(vec2 p, float distance, vec2 normal) {
  float depth = -distance;
  float inner = bend(depth, uRecipe[innerAmount], uRecipe[innerHeight]);
  vec3 c = page(p + inner * normal, blurAt(inner + distance));
  vec3 fill = page(p, uRecipe[fillBlur]);
  float light = uRecipe[fillLighten];
  float dark = uRecipe[fillDarken];
  c = light * max(c, fill) + dark * min(c, fill) + (1.0 - light - dark) * c;
  c = mix(c, fill, uRecipe[fillNormal]);
  float edge = unit(distance + 1.0);
  if (edge > 0.0) {
    float outer = bend(depth, uRecipe[outerAmount], uRecipe[outerHeight]);
    c = mix(c, page(p + outer * normal, blurAt(outer + distance)), uRecipe[outerOpacity] * edge);
  }
  c = tone(c);
  if (uRecipe[bleedOpacity] > 0.0) {
    float shift = bend(depth, uRecipe[bleed], uRecipe[bleed]);
    vec3 beyond = apply(uBleed, page(p + shift * normal, uRecipe[bleedBlur] * 0.5));
    float luma = unit(dot(c, LUMA));
    float amount = mix(1.0 - luma, luma, uRecipe[bleedDarkens]);
    amount *= amount;
    c = mix(c, beyond, amount * amount * uRecipe[bleedOpacity] * unit(1.0 - distance));
  }
  return c;
}

// How much of a place the pill covers.
float pillAt(vec2 p) {
  return uPill.z > 0.0 ? unit(0.5 - corner(abs(p - uPill.xy), uPill.zw, min(uPill.z, uPill.w)).x / uPixel) : 0.0;
}

// The pill blurs the glass itself, its lens and colours included, and nothing from beyond its own edge gets in.
vec3 underPill(vec2 p, float distance, vec2 normal) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 9; i += 1) {
    vec2 way = vec2(i % 3 - 1, i / 3 - 1);
    vec2 off = way * PILL_BLUR;
    float share = pillAt(p + off) * exp2(-dot(way, way));
    if (share > 0.0) sum += share * vec4(unit3(face(p + off, distance + dot(off, normal), normal)), 1.0);
  }
  return unit3(apply(uPillFace, sum.rgb / sum.a));
}

// ---- Light and shadow ----

float falloff(float z) {
  z = clamp(z, -2.0, 2.0);
  float s = z * z;
  return unit(0.5 + z * ((((-0.0005269 * s + 0.0076296) * s - 0.0482727) * s + 0.1836938) * s - 0.565899));
}

// A lit band along the edge, for the light and its opposite.
float lobe(float depth, float height, float cosine, float facing, bool hard) {
  float t = unit(depth / height);
  float band = hard ? mix(t < 1.0 ? 1.0 : 0.0, 1.0 - t, 0.75) : 1.0 - t;
  band *= unit(depth / uPixel + 0.5) * unit((height - depth) / uPixel + 0.5);
  return band * unit((facing - cosine) / max(1.0 - cosine, 1e-4));
}
float shine(float value, float amount) { return value / ((1.0 - value) * (1.0 / amount - 2.0) + 1.0); }

float rim(float distance, vec2 normal) {
  float height = uRecipe[rimHeight];
  float shifted = distance + uRecipe[rimOffset];
  float depth = -shifted;
  bool stroke = uRecipe[rimOffset] < 0.0 && abs(height + uRecipe[rimOffset]) < 0.001;
  float radial = 1.0;
  float inner = 1.0 - unit(0.5 - distance / uPixel);
  if (!stroke) {
    float t = 1.0 - unit(depth / height);
    radial = mix(t != 0.0 ? 1.0 : 0.0, t, 0.75);
    inner = unit((shifted + height) / uPixel + 0.5);
  }
  float envelope = radial * inner * unit(depth / uPixel + 0.5);
  float cosine = cos(uRecipe[rimSpread]);
  vec2 lobes = unit2((vec2(normal.x, -normal.x) - cosine) / max(1.0 - cosine, 1e-4)) * envelope;
  return shine(lobes.x, uRecipe[rimAmount]) + shine(lobes.y, uRecipe[rimAmount]);
}

vec3 deepen(vec3 c, float hairline) { return c * (1.0 + uRecipe[rimBias] * hairline * (3.0 - 2.0 * c)); }

void main() {
  vec2 p = gl_FragCoord.xy * uFragment.xy + uFragment.zw;
  vec3 shape = field(p);
  float distance = shape.x;
  vec2 normal = shape.yz;
  float covered = unit(0.5 - distance / uPixel);

  vec4 result = vec4(0.0);
  if (covered < 1.0) {
    float d = field(p - vec2(0.0, uRecipe[shadowOffset])).x;
    result.a = uRecipe[shadowAlpha] * uRecipe[shadowOpacity] * falloff(d / uRecipe[shadowRadius]);
  }
  if (covered > 0.0) {
    vec3 c = face(p, distance, normal);
    float pill = pillAt(p);
    if (pill > 0.0) c = mix(c, underPill(p, distance, normal), pill);
    if (uClear > 0.0) c = mix(c, page(p, 0.0), uClear);
    c = mix(c, uTint.rgb, uTint.a);
    result = mix(result, vec4(c, 1.0), covered);
    float d = field(p - vec2(0.0, uRecipe[ringOffset])).x / uRecipe[ringBlur];
    float band = unit(falloff(d * 0.70710678) - falloff((d + uRecipe[ringWidth] / uRecipe[ringBlur]) * 0.70710678));
    float ring = uRecipe[ringOpacity] * band * mix(1.0, covered, uRecipe[ringMask]);
    result = result * (1.0 - ring) + vec4(0.0, 0.0, 0.0, ring);
  }

  float hairline = rim(distance, normal);
  if (hairline > 1e-5) {
    // Partly outside the glass, where it deepens the page itself.
    vec3 behind = vec3(0.0);
    vec3 c = deepen(result.rgb, hairline);
    // A tint fills the whole hairline and is deepened less.
    float filled = uTint.a * unit(0.5 - (distance + uRecipe[rimOffset]) / uPixel);
    float a = result.a + (1.0 - result.a) * max(hairline, filled);
    if (result.a < 1.0) {
      behind = page(p, 0.0);
      vec3 toned = tone(behind);
      toned = uRecipe[rimBias] < 0.0 ? min(toned, behind) : max(toned, behind);
      vec3 edge = deepen(mix(behind, toned, hairline), hairline);
      c += mix(edge, min(uTint.rgb, behind) * (0.975 - 0.13 * hairline), filled) * (1.0 - result.a);
    }
    result = vec4(c - (1.0 - a) * behind, a);
  }

  if (distance < uPixel) {
    float cosine = cos(uRecipe[highlightSpread]);
    float soft = cos(uRecipe[highlightSpread] * 0.65);
    float light = 0.0;
    for (float up = -1.0; up < 2.0; up += 2.0) {
      light += shine(lobe(-distance, 1.0, cosine, normal.y * up, true), 0.5);
      light += shine(lobe(-distance, 8.0, soft, normal.y * up, false), 0.075);
    }
    light *= uRecipe[highlight];
    // Brightens what is there and deepens its colour rather than laying white over it. At the very edge two lights add up to more than 1.
    float luma = dot(result.rgb, LUMA);
    vec3 vivid = 1.1765 * (result.rgb - luma) + 0.9118 * luma + 0.1471 * result.a;
    result.rgb = mix(result.rgb, clamp(vivid, 0.0, result.a), light);
  }
  color = clamp(result, 0.0, 1.0);
}
