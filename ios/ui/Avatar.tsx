import { fnv1a } from '../lib/schedule';
import { Icon, sf } from './Icon';
import './avatar.css';

const COLORS = ['#3498DB', '#E67E22', '#27AE60', '#9B59B6', '#FF6B6B', '#16A085'];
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
  const color = initials ? COLORS[fnv1a((studentId ?? name!).toUpperCase()) % COLORS.length] : 'var(--gray)';
  return (
    <span className="avatar" data-han={/\p{Ideographic}/u.test(initials) ? '' : undefined} style={{ width: size, height: size, fontSize: size * ([...initials].length > 1 ? 0.36 : 0.5), ['--of' as string]: color }} aria-hidden="true">
      {initials || <Icon name={sf('person.fill')} size={size * 0.44} />}
    </span>
  );
}
