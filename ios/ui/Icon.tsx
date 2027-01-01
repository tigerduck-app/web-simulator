import type { CSSProperties } from 'react';
import menu from '../icons/menu.json';
import sizes from '../icons/sizes.json';
import { useLocale } from '../lib/i18n';
import { picturesLater } from '../lib/background';

type Weight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy' | 'black';
/** `layers` is SwiftUI's hierarchical rendering: the symbol's lesser layers are paler. */
type Drawn = 'large' | 'small' | 'layers' | 'large+layers';
export type Symbol = `${string}@${Weight}${'' | `+${Drawn}`}`;

const masks = import.meta.glob('../icons/*.png', { eager: true, query: '?no-inline', import: 'default' }) as Record<string, string>;
picturesLater(Object.values(masks));

/** Names an SF Symbol. `npm run icons` renders every one named this way. Menus and toolbars draw theirs at the large scale; `small` is `.imageScale(.small)`. */
export function sf(name: string, weight: Weight = 'regular', drawn?: Drawn): Symbol {
  return `${name}@${weight}${drawn ? `+${drawn}` as const : ''}`;
}

const pictures: Record<string, number[]> = sizes;
/** The size of a picture that has none of its own, in points. */
const ANY_SIZE = 28;

/**
 * iOS's picture of a symbol: its name, its width and height in points, and how much of it hangs over the symbol's frame on the left, on the right,
 * and above more than below.
 */
export function pictureOf(name: Symbol, size: number, locale?: string) {
  const own = `${name}~${size}`;
  const [any, share] = pictures[own] ? [own, 1] : [name, size / ANY_SIZE];
  const drawn = locale === 'zh' && pictures[`${any}.zh`] ? `${any}.zh` : any;
  // iOS counts in whole pixels, three to a point.
  const [width = 0, height = 0, left = 0, right = 0, above = 0] = (pictures[drawn] ?? []).map((pixels) => Math.round(pixels * share) / 3);
  return { drawn, width, height, left, right, above };
}

/**
 * An SF Symbol in the text colour, in the frame iOS gives it at `size` points. The control around it carries the name.
 * `inBar`: UIKit lays it out, which leaves out what hangs over above and below as well, and SwiftUI does not.
 */
export function Icon({ name, size, inBar, className, style }: { name: Symbol; size: number; inBar?: boolean; className?: string; style?: CSSProperties }) {
  const { locale } = useLocale();
  const { drawn, width, height, left, right, above } = pictureOf(name, size, locale);
  const url = masks[`../icons/${drawn}.png`];
  if (import.meta.env.DEV && !url) console.error(`run npm run icons: no picture of ${name}`);
  const over = { marginLeft: -left || undefined, marginRight: -right || undefined, marginBottom: (inBar && above) || undefined };
  return (
    <i
      aria-hidden="true"
      data-symbol={import.meta.env.DEV ? `${name}~${size}` : undefined}
      className={className ? `sf ${className}` : 'sf'}
      style={{ width, height, maskImage: `url("${url}")`, WebkitMaskImage: `url("${url}")`, ...over, ...style }}
    />
  );
}

/** A menu's symbol in its room of 38 x 20 pt, where and as UIKit draws it there. */
export function MenuIcon({ name }: { name: Symbol }) {
  const place = (menu as unknown as Record<string, [number, number]>)[name];
  const style: CSSProperties | undefined = place && { position: 'absolute', left: Math.floor(place[0]) / 3, top: 10 + Math.floor(place[1]) / 3 };
  return <span className="menu-icon"><Icon name={place ? (`${name}~menu` as Symbol) : name} size={17} inBar style={style} /></span>;
}
