import url from '@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2?url';

/** A visitor waits so long for the first screen's letters, and then sees the system's until they are there. */
const LONGEST_MS = 1500;

/** Whether a text comes out in Roboto and not in what stands behind it. */
function isInstalled(): boolean {
  const paint = document.createElement('canvas').getContext('2d')!;
  const widthIn = (font: string) => {
    paint.font = `72px ${font}`;
    return paint.measureText('mmmwwwlliRQ&').width;
  };
  return ['monospace', 'serif'].some((behind) => widthIn(`Roboto, ${behind}`) !== widthIn(behind));
}

/** Android has Roboto of its own. Elsewhere its Latin letters are fetched, for texts are laid out by their widths. */
export async function roboto(): Promise<void> {
  if ([...document.fonts].some(({ family }) => family === 'Roboto') || isInstalled()) return;
  const face = new FontFace('Roboto', `url("${url}")`, { weight: '100 900', display: 'swap' });
  document.fonts.add(face);
  await Promise.race([face.load().catch(() => {}), new Promise((done) => setTimeout(done, LONGEST_MS))]);
}
