import type { CSSProperties } from 'react';
import sizes from '../icons/sizes.json';
import { useLocale } from '../lib/i18n';

type Weight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy';
/** `layers` is SwiftUI's hierarchical rendering: the symbol's lesser layers are paler. */
type Drawn = 'large' | 'layers' | 'large+layers';
export type Symbol = `${string}@${Weight}${'' | `+${Drawn}`}`;

const masks = import.meta.glob('../icons/*.png', { eager: true, query: '?no-inline', import: 'default' }) as Record<string, string>;

/** Names an SF Symbol. `npm run icons` renders every one named this way. Menus and toolbars draw theirs at the large scale. */
export function sf(name: string, weight: Weight = 'regular', drawn?: Drawn): Symbol {
  return `${name}@${weight}${drawn ? `+${drawn}` as const : ''}`;
}

/** How high SwiftUI's layout counts a symbol of `size` points, which can be less than its picture. */
export const iconHeight = (name: Symbol, size: number) => Math.floor(((sizes as unknown as Record<string, number[]>)[name]?.[2] ?? 1) * size * 3) / 3;

/** How far down a symbol lies that stands in a stack by itself: there iOS counts its whole height, not its alignment rectangle. */
export const iconDrop = (name: Symbol, size: number) => ((sizes as unknown as Record<string, number[]>)[name]?.[3] ?? 0) * size;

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
