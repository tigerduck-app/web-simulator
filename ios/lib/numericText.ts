import { useLayoutEffect, useRef, type RefObject } from 'react';
import { SMOOTH } from './listMotion';
import { prefersReducedMotion } from './springs';
import { changeOf } from './textChange';

/** Fitted to the app's own numbers: how far below or above its place a character is as it comes or goes, its blur, in ems, and its size. */
const AWAY = 0.44;
const BLUR = 0.18;
const SMALL = 0.4;
/** Each character sets off this much after the one before it, and the last one no later than that, in lengths of the spring. */
const STEP = 1 / 3;
const LAST = 0.43;

interface Glyph {
  char: string;
  x: number;
}
interface Drawn extends Glyph {
  /** Stands at its place, and slides there from the last one. */
  node: HTMLElement;
  /** Rolls in and out. */
  inner: HTMLElement;
}

function glyphsOf(text: HTMLElement, left: number): Glyph[] {
  const glyphs: Glyph[] = [];
  const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    for (let i = 0; i < node.nodeValue!.length; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      glyphs.push({ char: node.nodeValue![i], x: range.getBoundingClientRect().left - left });
    }
  }
  return glyphs;
}

/**
 * SwiftUI's `.contentTransition(.numericText())` for the elements of `box` with `data-numeric`, each a block with a text of one line:
 * when `what` changes, the characters that differ roll up one after another, and the others slide to where they stand now.
 * `spring`: that of the change, or null for one that shows at once. `box` must be positioned.
 */
export function useNumericText(box: RefObject<HTMLElement | null>, what: string, spring: typeof SMOOTH | null = SMOOTH) {
  const last = useRef<Map<HTMLElement, Glyph[]>>(undefined);
  const drawn = useRef(new Map<HTMLElement, Drawn[]>());
  const changes = useRef(0);
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) {
      last.current = undefined;
      return drawn.current.clear();
    }
    const { left, top } = host.getBoundingClientRect();
    const before = last.current;
    /** How far each text still is from its place on the way there. */
    const offs = new Map<HTMLElement, number>();
    last.current = new Map([...host.querySelectorAll<HTMLElement>('[data-numeric]')].map((text) => {
      const at = text.getBoundingClientRect().left;
      text.getAnimations().forEach((animation) => animation.cancel());
      offs.set(text, at - text.getBoundingClientRect().left);
      return [text, glyphsOf(text, left)];
    }));
    const change = ++changes.current;
    const clear = () => {
      for (const [text] of drawn.current) text.style.opacity = '';
      for (const ghost of host.querySelectorAll('[data-glyph]')) ghost.remove();
      drawn.current.clear();
    };
    if (!before || !spring || prefersReducedMotion()) return clear();
    const running: Promise<unknown>[] = [];
    const response = spring.duration / 1.8;
    for (const [text, after] of last.current) {
      const old = (before.get(text) ?? []).map(({ char, x }) => ({ char, x: x + offs.get(text)! }));
      const word = (glyphs: Glyph[]) => glyphs.map(({ char }) => char).join('');
      const slide = (element: HTMLElement, by: number) => {
        if (Math.abs(by) >= 0.01) running.push(element.animate([{ transform: `translateX(${by}px)` }, { transform: 'none' }], spring).finished.catch(() => {}));
      };
      if (!drawn.current.has(text) && word(old) === word(after)) {
        if (after.length) slide(text, old[0].x - after[0].x);
        continue;
      }
      const size = parseFloat(getComputedStyle(text).fontSize);
      const away = (side: 1 | -1) => ({ transform: `translateY(${side * AWAY * size}px) scale(${SMALL})`, opacity: 0, filter: `blur(${BLUR * size}px)` });
      const y = text.getBoundingClientRect().top - top;
      const draw = ({ char, x }: Glyph): Drawn => {
        const node = text.cloneNode(false) as HTMLElement;
        const inner = document.createElement('span');
        node.removeAttribute('data-numeric');
        node.dataset.glyph = '';
        node.ariaHidden = 'true';
        Object.assign(node.style, { position: 'absolute', left: `${x}px`, top: `${y}px`, opacity: '', whiteSpace: 'pre', pointerEvents: 'none' });
        inner.style.display = 'inline-block';
        inner.textContent = char;
        node.append(inner);
        text.after(node);
        return { char, x, node, inner };
      };
      const shown = drawn.current.get(text) ?? old.map(draw);
      text.style.opacity = '0';
      const [from, untilOld, untilNew] = changeOf(word(shown), word(after));
      const changed = (i: number) => i >= from && i < untilNew && !(i < untilOld && shown[i].char === after[i].char);
      const delay = (i: number, until: number) => (i - from) * Math.min(STEP, LAST / Math.max(1, until - from - 1)) * response;
      for (let i = from; i < untilOld; i += 1) {
        if (i < untilNew && !changed(i)) continue;
        // One that is still on its way in turns back from where it is.
        const { transform, opacity, filter } = getComputedStyle(shown[i].inner);
        const { node, inner } = shown[i];
        inner.getAnimations().forEach((animation) => animation.cancel());
        running.push(inner.animate([{ transform, opacity, filter: filter === 'none' ? 'blur(0)' : filter }, away(-1)], { ...spring, delay: delay(i, untilOld), fill: 'both' }).finished.then(() => node.remove(), () => {}));
      }
      drawn.current.set(text, after.map((glyph, i) => {
        if (changed(i)) {
          const added = draw(glyph);
          running.push(added.inner.animate([{ ...away(1) }, { transform: 'none', opacity: 1, filter: 'blur(0)' }], { ...spring, delay: delay(i, untilNew), fill: 'backwards' }).finished.catch(() => {}));
          return added;
        }
        const kept = shown[i < untilNew ? i : i + shown.length - after.length];
        const by = kept.node.getBoundingClientRect().left - left - glyph.x;
        kept.node.getAnimations().forEach((animation) => animation.cancel());
        kept.node.style.left = `${glyph.x}px`;
        slide(kept.node, by);
        return { ...kept, x: glyph.x };
      }));
    }
    void Promise.all(running).then(() => change === changes.current && clear());
  }, [what]);
}
