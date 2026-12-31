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

/**
 * How high SwiftUI's layout counts a symbol of `size` points, which can be less than its picture. The table's shares are rounded, so a height just
 * under a third counts as that third. `inRow`: a row of a `List` is as high as the next whole pixel.
 */
export const iconHeight = (name: Symbol, size: number, inRow = false) => {
  const pixels = ((sizes as unknown as Record<string, number[]>)[name]?.[2] ?? 1) * size * 3;
  return (inRow ? Math.ceil(pixels - 0.01) : Math.floor(pixels + 0.01)) / 3;
};

/** How far down a symbol lies that stands in a stack by itself: there iOS counts its whole height, not its alignment rectangle. */
export const iconDrop = (name: Symbol, size: number) => ((sizes as unknown as Record<string, number[]>)[name]?.[3] ?? 0) * size;

/** The width and height of a symbol's picture, in points. */
export const iconSize = (name: Symbol, size: number) => {
  const all = sizes as unknown as Record<string, number[]>;
  const [width, height] = all[`${name}~${size}`] ?? all[name] ?? [0, 0];
  return [width * size, height * size] as const;
};

/** A symbol that stands in a stack by itself, in the room SwiftUI gives it there. */
export const StackedIcon = ({ name, size, inRow }: { name: Symbol; size: number; inRow?: boolean }) => (
  <span style={{ display: 'grid', placeContent: 'center', height: iconHeight(name, size, inRow) }}><Icon name={name} size={size} style={{ top: iconDrop(name, size) }} /></span>
);

/** An SF Symbol in the text colour, as large as it is at `size` points. The control around it carries the name. */
export function Icon({ name, size, className, style }: { name: Symbol; size: number; className?: string; style?: CSSProperties }) {
  const { locale } = useLocale();
  const exact = `${name}~${size}`;
  const picture = masks[`../icons/${exact}.png`] ? exact : name;
  const drawn = locale === 'zh' && masks[`../icons/${picture}.zh.png`] ? `${picture}.zh` : picture;
  const [width, height] = (sizes as unknown as Record<string, number[]>)[drawn] ?? [1, 1];
  const url = masks[`../icons/${drawn}.png`];
  if (import.meta.env.DEV && !url) console.error(`run npm run icons: no picture of ${name}`);
  return (
    <i
      aria-hidden="true"
      data-symbol={import.meta.env.DEV ? exact : undefined}
      className={className ? `sf ${className}` : 'sf'}
      style={{ width: width * size, height: height * size, maskImage: `url("${url}")`, WebkitMaskImage: `url("${url}")`, ...style }}
    />
  );
}

/** A menu's symbol in its room of 38 x 20 pt, where and as UIKit draws it there. */
export function MenuIcon({ name }: { name: Symbol }) {
  const place = (menu as unknown as Record<string, [number, number]>)[name];
  const style: CSSProperties | undefined = place && { position: 'absolute', left: Math.floor(place[0]) / 3, top: 10 + Math.floor(place[1]) / 3 };
  return <span className="menu-icon"><Icon name={place ? (`${name}~menu` as Symbol) : name} size={17} style={style} /></span>;
}
