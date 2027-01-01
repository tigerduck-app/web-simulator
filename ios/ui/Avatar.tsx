import { fnv1a } from '../lib/schedule';
import { Icon, sf } from './Icon';
import { han } from './Lines';
import './avatar.css';

/** Each with what SwiftUI's `gradient` of it starts from. */
const COLORS = [['#3498DB', '#65B9F1'], ['#E67E22', '#FAA254'], ['#27AE60', '#5ACA8A'], ['#9B59B6', '#BA7FD3'], ['#FF6B6B', '#FF9292'], ['#16A085', '#4CC0AA']];
const GRAY = ['var(--gray)', 'color-mix(in srgb, var(--gray), #fff 25%)'];
/** Under this size two characters are too small to read. */
const TWO = 30;

/** The app's PersonAvatar.initials: the given name of a Chinese name, or the first letters of the first and last words of another. */
export function initialsOf(name: string, short = false): string {
  const han = name.match(/\p{Ideographic}/gu);
  if (han) return short ? han[0] : han.slice(-2).join('');
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return '';
  const first = [...words[0]][0];
  return (short || words.length < 2 ? first : first + [...words.at(-1)!][0]).toUpperCase();
}

/** The app's PersonAvatar: a colored circle with the end of a name, gray for someone without one. The demo account has no pictures. */
export function Avatar({ name, studentId, size }: { name?: string; studentId?: string; size: number }) {
  const initials = name ? initialsOf(name, size < TWO) : '';
  const [color, top] = initials ? COLORS[fnv1a((studentId ?? name!).toUpperCase()) % COLORS.length] : GRAY;
  const fontSize = size * ([...initials].length > 1 ? 0.36 : 0.5);
  return (
    <span className="avatar semibold" data-han={/\p{Ideographic}/u.test(initials) ? '' : undefined} style={{ width: size, height: size, fontSize, background: `linear-gradient(${top}, ${color} 70%)` }} aria-hidden="true">
      {initials ? fontSize < 20 ? initials : han(initials) : <Icon name={sf('person.fill')} size={size * 0.44} />}
    </span>
  );
}
