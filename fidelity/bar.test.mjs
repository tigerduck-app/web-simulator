import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

/** The box that bar.py finds of each drop, drawn as [left, right, top, bottom, darker] in a white bar, over a symbol and beside half a letter that shows under the bar. */
function dropped(...drops) {
  const script = `
import json, sys
sys.path.insert(0, sys.argv[1])
import numpy as np
from bar import dropped
rows, columns = np.mgrid[:312, :1206]
def within(left, right, top, bottom):
    far = (bottom - top) / 2
    across = np.clip(columns, left + far, right - far) - columns
    return across ** 2 + (rows - (top + bottom) / 2) ** 2 < far ** 2
def found(left, right, top, bottom, darker):
    picture = np.where(within(62.5, 1142.5, 62.5, 248.5), 252.0, 239.0)
    picture[within(left, right, top, bottom)] -= darker
    picture[97:150, 180:220] = picture[170:214, 180:220] = 60
    picture[252:262, 196:214] = 100
    box = dropped(picture, np.array([62.5, 1142.5, 62.5, 248.5]), np.array([156, 166]))
    return None if box is None else box.tolist()
print(json.dumps([found(*drop) for drop in json.loads(sys.argv[2])]))`;
  const packages = ['--with', 'numpy', '--with', 'scipy'];
  return JSON.parse(execFileSync('uv', ['run', '--quiet', '--no-project', ...packages, 'python', '-c', script, import.meta.dirname, JSON.stringify(drops)], { encoding: 'utf8' }));
}

test('the drop of glass in the tab bar is read where it hangs over the screen, and not guessed where it cannot be', () => {
  const [inside, over, faint] = dropped([74.5, 325.5, 74.5, 236.5, 20], [-40.5, 340.5, 80.5, 232.5, 20], [40.5, 360.5, 62.5, 248.5, 8]);
  [74.5, 325.5, 74.5, 236.5].forEach((side, i) => assert.ok(Math.abs(inside[i] - side) < 2, `at rest: ${inside}`));
  [-0.5, 340.5, 80.5, 232.5].forEach((side, i) => assert.ok(Math.abs(over[i] - side) < 2, `over the screen's edge: ${over}`));
  assert.equal(faint, null);
});
