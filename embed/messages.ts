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
  ping?: number;
}

/** From the simulator. */
export interface SimulatorMessage {
  type: typeof MARK;
  /** `ready`: drawn and answering. `touched`: first used. `escape`: Escape that closed nothing inside. `pong`: answers a ping. */
  event: 'ready' | 'touched' | 'escape' | 'pong';
  /** What is ready. */
  screen?: string;
  ping?: number;
}

export function isMessage<T extends HostMessage | SimulatorMessage>(data: unknown): data is T {
  return typeof data === 'object' && data !== null && (data as { type?: unknown }).type === MARK;
}
