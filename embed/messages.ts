/** What a host and a simulator tell each other through `postMessage`. */
export const MARK = 'tigerduck-simulator';

export type Lang = 'zh' | 'en';
export type Theme = 'light' | 'dark';

/** From the host. A field left out stays as it is. */
export interface HostMessage {
  type: typeof MARK;
  lang?: Lang;
  theme?: Theme;
  /** A screen's id in `fidelity/screens/`. */
  screen?: string;
  /** Milliseconds before each step on the way to that screen, as `800` or `800,400,1200`, to show the way. Empty shows only the screen. */
  interval?: string;
  /** Counts the screens asked for. What opens one says it back, so that a late answer is not taken for it. */
  turn?: number;
  ping?: number;
}

/** From the simulator. */
export interface SimulatorMessage {
  type: typeof MARK;
  /** `playing`: drawn, and on the way to its screen for someone who watches. `ready`: drawn and answering. `touched`: first used. `escape`: Escape that closed nothing inside. `pong`: answers a ping. */
  event: 'playing' | 'ready' | 'touched' | 'escape' | 'pong';
  /** What is ready, or on its way. */
  screen?: string;
  lang?: Lang;
  /** The release of the app it follows, as `4.2.14`. */
  version?: string;
  turn?: number;
  ping?: number;
}

export function isMessage<T extends HostMessage | SimulatorMessage>(data: unknown): data is T {
  return typeof data === 'object' && data !== null && (data as { type?: unknown }).type === MARK;
}
