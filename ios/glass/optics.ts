/**
 * The inputs of `glassBackground`, the filter with which iOS draws all its Liquid Glass. What makes a tab bar look different
 * from a menu is only these numbers, which follow from the shorter side of the glass and the theme. They were read from UIKit by
 * github.com/Glass-HQ/liquid-glass, and those marked "ours" were fitted to the app's shots. Lengths are points.
 */
const fields = [
  // The ray through the bevel: how far it is bent, and how wide the bevel is. A second one is mixed in over the last point of the edge.
  'innerAmount', 'innerHeight', 'outerAmount', 'outerHeight', 'outerOpacity',
  // Blur of the bent backdrop: a radius, and its share at four depths from the edge.
  'blur', 'blurDepth', 'blurAt0', 'blurAt1', 'blurAt2', 'blurAt3',
  // An unbent, blurred fill that lifts (light) or lowers (dark) the contrast of the backdrop.
  'fillBlur', 'fillDarken', 'fillLighten', 'fillNormal',
  // The tone: luma is mapped to black..white, chroma is scaled, white is laid over.
  'faceWhite', 'faceBlack', 'faceSaturation', 'faceVeil', 'maxLuma',
  // Colour that comes in from beyond the edge, on large glass.
  'bleed', 'bleedBlur', 'bleedOpacity', 'bleedWhite', 'bleedBlack', 'bleedSaturation', 'bleedDarkens',
  // How far refraction leans from the edge's normal towards the centre.
  'ovalization',
  // The soft inner shadow and the drop shadow.
  'ringWidth', 'ringBlur', 'ringOffset', 'ringOpacity', 'ringMask', 'shadowOpacity', 'shadowRadius', 'shadowOffset', 'shadowAlpha',
  // The hairline at the left and right, and the highlight along the top and bottom.
  'rimAmount', 'rimHeight', 'rimSpread', 'rimOffset', 'rimBias', 'highlight', 'highlightSpread',
] as const;

type Recipe = Record<(typeof fields)[number], number>;

/** Where each input lies in the vector the shader gets. */
export const at = Object.fromEntries(fields.map((name, index) => [name, index])) as Recipe;
export const RECIPE_LENGTH = fields.length;

const { PI, min, max } = Math;
const within = (value: number) => min(1, max(0, value));
const mix = (a: number, b: number, share: number) => a + (b - a) * share;

/** The least side of large glass such as a menu, and the most of small glass such as a button. */
const [SMALL, LARGE] = [64, 160];

function inputs(side: number, dark: boolean, ratio: number): Recipe {
  const large = within((side - SMALL) / (LARGE - SMALL));
  const pixel = 1 / ratio;
  return {
    innerAmount: -min(side / 2, 60),
    innerHeight: min(side / 4, 20),
    outerAmount: max(16, side / 4),
    outerHeight: max(16, side / 5),
    outerOpacity: 0.6,
    blur: 5,
    blurDepth: -side / 2,
    blurAt0: 0.8 * large,
    blurAt1: 0.4 * large,
    blurAt2: 0.5,
    blurAt3: 1,
    fillBlur: 8,
    fillDarken: dark ? 0.9 : 0,
    fillLighten: dark ? 0 : 0.9,
    fillNormal: 0.5,
    faceWhite: dark ? 1.125 : 1.03,
    faceBlack: dark ? 0.125 : 0.4,
    faceSaturation: dark ? 1.3 : 1.2,
    faceVeil: dark ? 0 : 0.2,
    maxLuma: dark ? max(0.35, 0.6 * (1 - large)) : 0.94,
    bleed: 0.35 * side,
    bleedBlur: large > 0 ? min(0.35 * side, 160) : 0,
    bleedOpacity: (dark ? 0.8 : 0.5) * large,
    bleedWhite: dark ? 0.5 : 1,
    bleedBlack: dark ? 0.125 : 0.9,
    bleedSaturation: dark ? 1 : 1.2,
    bleedDarkens: dark ? 0 : 1,
    ovalization: large > 0 ? 0.5 : 0,
    ringWidth: 4,
    ringBlur: 5,
    ringOffset: 8,
    ringOpacity: 0.06,
    ringMask: 1,
    shadowOpacity: mix(0.04, dark ? 0.6 : 0.4, large),
    shadowRadius: mix(4, 24, large),
    shadowOffset: 8,
    shadowAlpha: 0.3,
    rimAmount: 0.4,
    rimHeight: pixel < 0.5 ? 1.6 * pixel : pixel,
    rimSpread: dark ? (5 * PI) / 12 : (106 * PI) / 180,
    rimOffset: pixel < 0.5 ? -1.6 * pixel : -pixel,
    rimBias: pixel < 0.5 ? -0.3 : -0.25,
    highlight: 1,
    highlightSpread: mix((80 * PI) / 180, PI / 2, within((side - 96) / 96)),
  };
}

const known = new Map<string, Float32Array>();

/** `side` is the shorter one of the glass, `ratio` the pixels to a point. */
export function recipeOf(side: number, dark: boolean, ratio: number): Float32Array {
  const key = `${side} ${dark} ${ratio}`;
  let recipe = known.get(key);
  if (!recipe) {
    // Glass that changes its size runs through many.
    if (known.size > 200) known.clear();
    const values = inputs(side, dark, ratio);
    known.set(key, (recipe = Float32Array.from(fields, (name) => values[name])));
  }
  return recipe;
}

/** How far around the glass its shadow and hairline reach, in points. */
export const outsetOf = (recipe: Float32Array): number => Math.ceil(max(2, recipe[at.shadowRadius] * 1.7 + recipe[at.shadowOffset]));

/** How far beyond the glass it shows the page, in points. */
export function reachOf(recipe: Float32Array): number {
  const bleed = recipe[at.bleedOpacity] > 0 ? recipe[at.bleed] : 0;
  return max(bleed, recipe[at.outerAmount]) + 2 * max(recipe[at.blur], recipe[at.fillBlur], recipe[at.bleedBlur] / 2) + 2;
}

const LUMA = [0.2126, 0.7152, 0.0722];

/** Three rows of red, green, blue and bias, which map luma to `black`..`white`, scale chroma, then lay `veil` of white over it. */
export function toneMatrix(white: number, black: number, saturation: number, veil: number): Float32Array {
  const matrix = new Float32Array(12);
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) matrix[row * 4 + column] = (1 - veil) * (LUMA[column] * (white - black - saturation) + (row === column ? saturation : 0));
    matrix[row * 4 + 3] = (1 - veil) * black + veil;
  }
  return matrix;
}

/** The colours of the pill on a choice: a little stronger, and darker by the same amount all over. Rows as in `toneMatrix`. */
export function pillMatrix(dark: boolean): Float32Array {
  const [saturation, scale, bias] = dark ? [1.15, 1.0126, -0.11] : [1.1, 1.0005, -0.075];
  const matrix = toneMatrix(scale, 0, scale * saturation, 0);
  for (const row of [0, 1, 2]) matrix[row * 4 + 3] = bias;
  return matrix;
}
