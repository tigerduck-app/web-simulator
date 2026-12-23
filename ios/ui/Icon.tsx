import type { CSSProperties } from 'react';
import sizes from '../icons/sizes.json';

type Weight = 'light' | 'regular' | 'medium' | 'semibold' | 'bold' | 'heavy';
export type Symbol = `${string}@${Weight}`;

const masks = import.meta.glob('../icons/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Names an SF Symbol. `npm run icons` renders every one named this way. */
export function sf(name: string, weight: Weight = 'regular'): Symbol {
  return `${name}@${weight}`;
}

/** An SF Symbol in the text colour, as large as it is at `size` points. The control around it carries the name. */
export function Icon({ name, size, className, style }: { name: Symbol; size: number; className?: string; style?: CSSProperties }) {
  const [width, height] = (sizes as unknown as Record<string, number[]>)[name] ?? [1, 1];
  const url = masks[`../icons/${name}.png`];
  if (import.meta.env.DEV && !url) console.error(`run npm run icons: no picture of ${name}`);
  return (
    <i
      aria-hidden="true"
      className={className ? `sf ${className}` : 'sf'}
      style={{ width: width * size, height: height * size, maskImage: `url("${url}")`, WebkitMaskImage: `url("${url}")`, ...style }}
    />
  );
}
