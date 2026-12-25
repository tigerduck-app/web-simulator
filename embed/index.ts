import frameUrl from './frame.svg?url';
import spinnerUrl from './spinner.svg?url&no-inline';
import { isMessage, MARK, type HostMessage, type SimulatorMessage } from './messages';

/** The deployment this file came from, where the simulators are too. */
const ORIGIN = new URL(import.meta.url).origin;
const FRAME = { width: 434, height: 900, x: 16, y: 13 };
const SCREEN = { width: 402, height: 874, radius: 57 };
const READY_MS = 20_000;
const PING_MS = 10_000;
const PONG_MS = 8_000;
const FADE_MS = 250;

/**
 * `<tigerduck-simulator platform="ios" screen="library" lang="zh" theme="dark" loading="tap">`
 *
 * Shows the phone with a picture of the screen, and runs the simulator inside it when it scrolls
 * into view (`loading="visible"`, the default) or is tapped (`loading="tap"`). Asked for another screen, it
 * shows that one's picture until the simulator is there. It takes its size from its width. The phone and the picture are images and nothing here has a colour of its own, so a tool
 * that restyles the host's page changes nothing of it. Events: `ready`, `touched`, `escape`, `failed`.
 */
export class TigerDuckSimulator extends HTMLElement {
  static observedAttributes = ['lang', 'theme', 'screen'];
  #root = this.attachShadow({ mode: 'open' });
  #stage = document.createElement('div');
  #poster = document.createElement('img');
  #button = document.createElement('button');
  #iframe: HTMLIFrameElement | null = null;
  /** It opens what it was last told and says `ready` once that shows. Until then it is told nothing. */
  #opening = false;
  #changes = 0;
  #retried = false;
  #waiting = 0;
  #pinging = 0;
  #resize = new ResizeObserver(() => this.#fit());
  /** What the simulator was last told to show. */
  #told = { lang: '', screen: '' };
  #seen = false;
  /** Whether it still starts by itself, once for each time it is put on a page. */
  #auto: 'waits' | 'soon' | 'over' = 'over';
  #sight = new IntersectionObserver((entries) => {
    this.#seen = entries.at(-1)!.isIntersecting;
    if (!this.#seen) return;
    this.#catchUp();
    if (this.#auto !== 'waits') return;
    this.#auto = 'soon';
    // After the host's own first paint and work.
    const start = () => this.#auto === 'soon' && this.start();
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 300);
  }, { rootMargin: '200px' });

  constructor() {
    super();
    const style = document.createElement('style');
    style.textContent = `
      :host { display: block; position: relative; aspect-ratio: ${FRAME.width} / ${FRAME.height}; }
      :host([hidden]) { display: none; }
      div { position: absolute; inset: 0 auto auto 0; width: ${FRAME.width}px; height: ${FRAME.height}px; transform-origin: 0 0; }
      img, iframe, button { position: absolute; border: 0; margin: 0; padding: 0; }
      iframe, .poster, button { left: ${FRAME.x}px; top: ${FRAME.y}px; width: ${SCREEN.width}px; height: ${SCREEN.height}px; border-radius: ${SCREEN.radius}px; }
      iframe { opacity: 0; transition: opacity ${FADE_MS}ms; color-scheme: normal; pointer-events: none; }
      :host([data-ready]) iframe { opacity: 1; pointer-events: auto; }
      .wait { left: ${FRAME.x + SCREEN.width / 2 - 28}px; top: ${FRAME.y + SCREEN.height / 2 - 28}px; width: 56px; height: 56px; visibility: hidden; pointer-events: none; }
      :host([data-running]:not([data-ready])) .wait { visibility: visible; animation: turn .8s steps(8) infinite, show .2s .4s backwards; }
      @keyframes turn { to { transform: rotate(360deg); } }
      @keyframes show { from { opacity: 0; } }
      .frame { inset: 0; width: 100%; height: 100%; pointer-events: none; }
      button { background: none; cursor: pointer; }
      :host([data-running]) button { display: none; }
      button:focus-visible { outline: 3px solid Highlight; outline-offset: 3px; }`;
    const [frame, wait] = [['frame', frameUrl], ['wait', spinnerUrl]].map(([name, url]) => Object.assign(document.createElement('img'), { className: name, alt: '', src: new URL(url, ORIGIN).href }));
    this.#poster.className = 'poster';
    this.#poster.alt = '';
    this.#poster.decoding = 'async';
    this.#button.type = 'button';
    this.#button.onclick = () => {
      this.#retried = false;
      this.start(true);
    };
    this.#stage.append(this.#poster, this.#button, wait, frame);
    this.#root.append(style, this.#stage);
  }

  get #state() {
    return {
      lang: this.getAttribute('lang') === 'en' ? ('en' as const) : ('zh' as const),
      theme: this.getAttribute('theme') === 'dark' ? ('dark' as const) : ('light' as const),
      screen: this.getAttribute('screen') ?? 'home',
    };
  }

  connectedCallback() {
    this.#resize.observe(this);
    this.#fit();
    this.#show();
    addEventListener('message', this.#onMessage);
    this.#auto = this.getAttribute('loading') === 'tap' ? 'over' : 'waits';
    this.#retried = false;
    this.#sight.observe(this);
  }

  disconnectedCallback() {
    this.#resize.disconnect();
    this.#sight.disconnect();
    removeEventListener('message', this.#onMessage);
    this.stop();
  }

  attributeChangedCallback(name: string) {
    if (!this.isConnected) return;
    this.#show();
    if (name === 'theme') this.#send({ type: MARK, theme: this.#state.theme });
    else void this.#change();
  }

  /** Another screen or language starts the app again. The picture of what comes covers that, where there is one. */
  async #change() {
    const change = ++this.#changes;
    const pictured = await this.#poster.decode().then(() => true, () => false);
    if (change !== this.#changes) return;
    if (pictured) this.toggleAttribute('data-ready', false);
    setTimeout(() => change === this.#changes && this.#catchUp(), pictured ? FADE_MS : 0);
  }

  /** Tells the simulator what the host asks for by now, once that can be seen, or shows it if that is what it has open. */
  #catchUp() {
    if (this.#opening || !this.#iframe) return;
    const { lang, theme, screen } = this.#state;
    clearInterval(this.#pinging);
    if (lang !== this.#told.lang || screen !== this.#told.screen) {
      if (!this.#seen) return;
      this.#send({ type: MARK, lang, theme, screen });
      this.#told = { lang, screen };
      this.#opening = true;
      this.#wait(READY_MS);
      return;
    }
    clearTimeout(this.#waiting);
    this.toggleAttribute('data-ready', true);
    this.#pinging = window.setInterval(() => {
      if (document.hidden || !this.#seen) return;
      this.#wait(PONG_MS);
      this.#send({ type: MARK, ping: Date.now() });
    }, PING_MS);
  }

  /** Where the simulator of the platform is. */
  get #home() {
    return new URL(`/${encodeURIComponent(this.getAttribute('platform') ?? 'ios')}/`, ORIGIN);
  }

  /** Runs the simulator, now. */
  start(focus = false) {
    this.#auto = 'over';
    if (this.#iframe) return;
    const { lang, theme, screen } = this.#state;
    const url = this.#home;
    url.search = new URLSearchParams({ lang, theme, screen }).toString();
    const iframe = document.createElement('iframe');
    iframe.title = this.getAttribute('label') ?? 'TigerDuck';
    iframe.src = url.href;
    if (focus) iframe.addEventListener('load', () => iframe.focus({ preventScroll: true }), { once: true });
    this.#iframe = iframe;
    this.#told = { lang, screen };
    this.#opening = true;
    this.toggleAttribute('data-running', true);
    this.#stage.insertBefore(iframe, this.#button);
    this.#wait(READY_MS);
  }

  /** Goes back to the picture and frees what the simulator used. */
  stop() {
    this.#auto = 'over';
    clearTimeout(this.#waiting);
    clearInterval(this.#pinging);
    this.#iframe?.remove();
    this.#iframe = null;
    this.#changes += 1;
    this.removeAttribute('data-running');
    this.removeAttribute('data-ready');
  }

  #fit() {
    this.#stage.style.transform = `scale(${this.clientWidth / FRAME.width})`;
  }

  #show() {
    const { lang, theme, screen } = this.#state;
    this.#button.setAttribute('aria-label', this.getAttribute('label') ?? 'TigerDuck');
    this.#poster.src = new URL(`posters/${lang}-${theme}/${encodeURIComponent(screen)}.webp`, this.#home).href;
  }

  /** Gives the simulator so long to answer. A browser draws nothing on a hidden page or far out of sight, and silence there means nothing. */
  #wait(ms: number) {
    clearTimeout(this.#waiting);
    this.#waiting = window.setTimeout(() => (document.hidden || !this.#seen ? this.#wait(ms) : this.#fail()), ms);
  }

  #send(message: HostMessage) {
    if (this.#opening) return;
    this.#iframe?.contentWindow?.postMessage(message, ORIGIN);
  }

  /** A simulator that never came up, or stopped answering, is started once more; after that the picture stays. */
  #fail() {
    this.stop();
    if (this.#retried) {
      this.dispatchEvent(new Event('failed'));
      return;
    }
    this.#retried = true;
    this.start();
  }

  #onMessage = (event: MessageEvent) => {
    if (event.source !== this.#iframe?.contentWindow || event.origin !== ORIGIN || !isMessage<SimulatorMessage>(event.data)) return;
    const { event: name } = event.data;
    if (name === 'pong') {
      clearTimeout(this.#waiting);
      return;
    }
    if (name === 'ready') {
      this.#opening = false;
      this.#send({ type: MARK, theme: this.#state.theme });
      this.#catchUp();
      // Asked for something else while it came up, it starts again, and is ready once that shows.
      if (!this.hasAttribute('data-ready')) return;
    }
    this.dispatchEvent(new Event(name));
  };
}

if (!customElements.get('tigerduck-simulator')) customElements.define('tigerduck-simulator', TigerDuckSimulator);
