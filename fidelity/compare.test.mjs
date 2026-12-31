import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import { compareControls, startPixels } from './compare.mjs';

const WIDTH = 1206;
const HEIGHT = 2622;
const dir = mkdtempSync(join(tmpdir(), 'compare-'));
let pixels;
before(() => { pixels = startPixels(); });
after(() => { pixels.end(); rmSync(dir, { recursive: true }); });

/** Writes a grey PNG with darker rectangles, in pixels. */
function shot(name, rectangles) {
  const rows = Buffer.alloc((WIDTH + 1) * HEIGHT, 240);
  for (let y = 0; y < HEIGHT; y += 1) rows[y * (WIDTH + 1)] = 0;
  for (const [left, top, width, height, shade = 0] of rectangles) {
    for (let y = top; y < top + height; y += 1) rows.fill(shade, y * (WIDTH + 1) + 1 + left, y * (WIDTH + 1) + 1 + left + width);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header[8] = 8;
  const path = join(dir, `${name}.png`);
  writeFileSync(path, Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 1 })), chunk('IEND', Buffer.alloc(0))]));
  return path;
}

/** Strokes three pixels wide, as letters have. */
const word = (x, y) => Array.from({ length: 12 }, (_, i) => [x + i * 10, y, 3, 40]);
const page = [...word(100, 600), ...word(400, 1500)];

test('identical shots do not differ', async () => {
  const app = shot('same', page);
  assert.deepEqual(await pixels.ask({ app, web: app }), { whole: 0, worst: { share: 0, x: 0, y: 0 }, over: 0 });
});

test('a missing word is found where it is, whichever shot lacks it', async () => {
  const [full, less] = [shot('full', page), shot('less', word(100, 600))];
  for (const [app, web] of [[full, less], [less, full]]) {
    const { whole, worst } = await pixels.ask({ app, web });
    // The block at 396, 1452 in pixels holds all twelve strokes.
    assert.deepEqual(worst, { share: (12 * 3 * 40) / 132 ** 2, x: 132, y: 484 });
    assert.equal(whole, (12 * 3 * 40) / (WIDTH * HEIGHT));
  }
});

test('one pixel of shift is allowed and two are not', async () => {
  const moved = (by) => shot(`moved${by}`, page.map(([x, y, w, h]) => [x + by, y + by, w, h]));
  const app = shot('still', page);
  assert.equal((await pixels.ask({ app, web: moved(1) })).whole, 0);
  assert.ok((await pixels.ask({ app, web: moved(2) })).whole > 0);
});

test('a shade within 20 is allowed', async () => {
  const app = shot('grey', []);
  assert.equal((await pixels.ask({ app, web: shot('near', [[0, 600, 300, 300, 220]]) })).whole, 0);
  assert.ok((await pixels.ask({ app, web: shot('far', [[0, 600, 300, 300, 219]]) })).whole > 0);
});

test('one block differs, up to the edges of the screen, unless it is ignored', async () => {
  const app = shot('empty', []);
  const web = shot('corner', [[WIDTH - 132, HEIGHT - 132, 132, 132]]);
  const { worst, over } = await pixels.ask({ app, web });
  // The blocks before the last overlap it by all but 6 points across and 38 points down.
  assert.deepEqual([worst, over], [{ share: 1, x: 358, y: 830 }, 4]);
  const ignore = [[358, 830, 44, 44]];
  assert.equal((await pixels.ask({ app, web, ignore })).worst.share, 0);
  assert.deepEqual([await pixels.ask({ app, web, most: true, ignore }), (await pixels.ask({ app, web, most: true })).most > 20], [{ most: 0 }, true]);
});

test('the status bar counts', async () => {
  assert.equal((await pixels.ask({ app: shot('bar', [[0, 0, WIDTH, 186]]), web: shot('nobar', []) })).whole, 186 / HEIGHT);
});

test('a shot that cannot be read is told', async () => {
  assert.match((await pixels.ask({ app: join(dir, 'none.png'), web: join(dir, 'none.png') })).error, /FileNotFoundError/);
});

const element = (kind, label, frame) => ({ kind, label, value: '', frame, enabled: true, selected: false });

test('controls are matched by label with the nearest one', () => {
  const app = [element('button', '更多', [350, 66, 36, 36]), element('button', 'Close', [10, 100, 44, 44]), element('text', 'Only text', [0, 0, 9, 9]), element('switch', '', [0, 200, 50, 30])];
  const web = [element('button', '更多', [100, 500, 36, 36]), element('button', '更多', [351.5, 66, 36, 36]), element('text', 'Close', [10, 100, 44, 44])];
  assert.deepEqual(compareControls(app, web), [{ problem: 'missing', kind: 'button', label: 'Close', app: [10, 100, 54, 144] }]);
  assert.deepEqual(compareControls([app[0]], [element('button', '更多', [350, 66, 36, 39])]), [
    { problem: 'moved', kind: 'button', label: '更多', app: [350, 66, 386, 102], web: [350, 66, 386, 105] },
  ]);
});

test('a text listed again inside its control is not a control of its own', () => {
  const day = element('button', 'Tuesday, December 1, 2026', [143, 193, 8, 33]);
  assert.deepEqual(compareControls([day, element('button', '1', [143, 193, 8, 33])], [day]), []);
  assert.equal(compareControls([day, element('button', '1', [143, 193, 8, 20])], [day]).length, 1);
  assert.equal(compareControls([day, element('button', 'Next', [143, 193, 8, 33])], [day]).length, 1);
});

test("a list's row that is one button speaks for the buttons in it", () => {
  const row = element('button', 'Lin Hsiao-Hu', [16, 167, 370, 52]);
  const symbols = element('button', 'calendar, person 3 fill', [90, 182, 276, 22]);
  assert.deepEqual(compareControls([element('cell', '', row.frame), row, symbols], [row]), []);
  assert.equal(compareControls([row, symbols], [row]).length, 1);
  assert.equal(compareControls([element('cell', '', row.frame), row, element('button', 'Next', [16, 240, 370, 52])], [row]).length, 1);
});

test('a control over the keyboard is the one as far over the end of the page', () => {
  const keyboard = element('keyboard', '', [0, 600, 402, 240]);
  const app = [keyboard, element('button', 'Add attachment', [336, 491, 50, 50])];
  const at = (y, width = 50) => compareControls(app, [element('button', 'Add attachment', [336, y, width, 50])]).map(({ problem }) => problem);
  assert.deepEqual(at(776), []);
  assert.deepEqual(at(781), ['moved']);
  assert.deepEqual(at(776, 60), ['moved']);
  assert.deepEqual(compareControls(app, [element('button', 'Add attachment', [338, 776, 52, 50])]).map(({ problem }) => problem), ['moved']);
  assert.deepEqual(compareControls([keyboard, element('button', 'Edge', [375, 491, 50, 50])], [element('button', 'Edge', [377, 776, 52, 50])]), []);
  assert.deepEqual(compareControls(app, [element('text', 'Add attachment', [336, 776, 50, 50])]).map(({ problem }) => problem), ['missing']);
  assert.deepEqual(compareControls(app, []).map(({ problem }) => problem), ['missing']);
});

test('a field ends where the keyboard begins', () => {
  const keyboard = element('keyboard', '', [0, 600, 402, 240]);
  const field = (height) => element('field', 'Message', [11, 332, 380, height]);
  assert.deepEqual(compareControls([keyboard, field(223)], [field(300)]), []);
  assert.equal(compareControls([keyboard, field(200)], [field(300)]).length, 1);
  const button = (height) => element('button', 'Send', [11, 332, 380, height]);
  assert.equal(compareControls([keyboard, button(223)], [button(300)]).length, 1);
});

test('controls are cut at the screen and at the tab bar', () => {
  const rows = [element('button', 'Row', [-300, 760, 1000, 90]), element('button', 'Under', [100, 800, 100, 40])];
  const app = [...rows, element('tabbar', '', [21, 791, 360, 62]), element('button', '首頁', [25, 795, 72, 54])];
  const web = [element('button', 'Row', [0, 760, 402, 31]), element('tab', 'Segment', [16, 300, 180, 32]), element('tab', '首頁', [25, 795, 72, 58])];
  const moved = [['moved', '首頁', [25, 795, 97, 849]]];
  const problems = (app) => compareControls(app, web).map(({ problem, label, app: sides }) => [problem, label, sides]);
  assert.deepEqual(problems(app), moved);
  // Nor does a row under the bar speak for its tabs.
  assert.deepEqual(problems([element('cell', '', rows[0].frame), ...app]), moved);
});
