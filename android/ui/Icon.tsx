import paths from '../icons/paths.json';

declare const named: unique symbol;
export type IconName = string & { [named]: true };

/** Names a Material icon of the app, as `Home` or `automirrored/filled/MenuBook`. `android/icons/extract.mjs` fetches every one named this way. */
export const icon = (name: string) => name as IconName;

/** A Material icon in the text's color. The control around it carries the name. */
export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  const path = (paths as Record<string, string>)[name];
  if (import.meta.env.DEV && !path) console.error(`run node android/icons/extract.mjs: no path of ${name}`);
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={path} /></svg>;
}
