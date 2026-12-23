import frameUrl from './frame.svg?url';
import { isMessage, MARK, type HostMessage, type SimulatorMessage } from './messages';

/** The deployment this file came from, where the simulators are too. */
const BASE = new URL('.', import.meta.url);
const ORIGIN = new URL(import.meta.url).origin;
const FRAME = { width: 434, height: 900, x: 16, y: 13 };
const SCREEN = { width: 402, height: 874, radius: 57 };
const READY_MS = 20_000;
const PING_MS = 10_000;
const PONG_MS = 8_000;

/**
 * `<tigerduck-simulator platform="ios" screen="library" lang="zh" theme="dark" loading="tap">`
 *
 * Shows the phone with a picture of the screen, and runs the simulator inside it when it scrolls
 * into view (`loading="visible"`, the default) or is tapped (`loading="tap"`). It takes its size from its
 * width. The phone and the picture are images and nothing here has a colour of its own, so a tool
 * that restyles the host's page changes nothing of it. Events: `ready`, `touched`, `escape`, `failed`.
 */
export class TigerDuckSimulator extends HTMLElement {
  static observedAttributes = ['lang', 'theme', 'screen'];
  #root = this.attachShadow({ mode: 'open' });
  #stage = document.createElement('div');
  #poster = document.createElement('img');
  #button = document.createElement('button');
  #iframe: HTMLIFrameElement | null = null;
  #ready = false;
  #retried = false;
  #waiting = 0;
  #pinging = 0;
  #resize = new ResizeObserver(() => this.#fit());
  #sight = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    this.#sight.disconnect();
    // After the host's own first paint and work.
    const start = () => this.start();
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
      iframe { opacity: 0; transition: opacity .25s; color-scheme: normal; }
      :host([data-ready]) iframe { opacity: 1; }
      .frame { inset: 0; width: 100%; height: 100%; pointer-events: none; }
      button { background: none; cursor: pointer; }
      :host([data-running]) button { display: none; }
      button:focus-visible { outline: 3px solid Highlight; outline-offset: 3px; }`;
    const frame = document.createElement('img');
    frame.className = 'frame';
    frame.alt = '';
    frame.src = new URL(frameUrl, BASE).href;
    this.#poster.className = 'poster';
    this.#poster.alt = '';
    this.#poster.decoding = 'async';
    this.#button.type = 'button';
    this.#button.onclick = () => this.start(true);
    this.#stage.append(this.#poster, this.#button, frame);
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
    if (this.getAttribute('loading') !== 'tap') this.#sight.observe(this);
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
    const { lang, theme, screen } = this.#state;
    this.#send(name === 'screen' ? { type: MARK, screen } : { type: MARK, lang, theme });
  }

  /** Runs the simulator, now. */
  start(focus = false) {
    if (this.#iframe) return;
    const platform = this.getAttribute('platform') ?? 'ios';
    const { lang, theme, screen } = this.#state;
    const url = new URL(`${platform}/`, BASE);
    url.search = new URLSearchParams({ lang, theme, screen }).toString();
    const iframe = document.createElement('iframe');
    iframe.title = this.getAttribute('label') ?? 'TigerDuck';
    iframe.src = url.href;
    if (focus) iframe.addEventListener('load', () => iframe.focus({ preventScroll: true }), { once: true });
    this.#iframe = iframe;
    this.toggleAttribute('data-running', true);
    this.#stage.insertBefore(iframe, this.#button);
    this.#waiting = window.setTimeout(() => this.#fail(), READY_MS);
  }

  /** Goes back to the picture and frees what the simulator used. */
  stop() {
    clearTimeout(this.#waiting);
    clearInterval(this.#pinging);
    this.#iframe?.remove();
    this.#iframe = null;
    this.#ready = false;
    this.removeAttribute('data-running');
    this.removeAttribute('data-ready');
  }

  #fit() {
    this.#stage.style.transform = `scale(${this.clientWidth / FRAME.width})`;
  }

  #show() {
    const { lang, theme, screen } = this.#state;
    const platform = this.getAttribute('platform') ?? 'ios';
    this.#button.setAttribute('aria-label', this.getAttribute('label') ?? 'TigerDuck');
    this.#poster.src = new URL(`${platform}/posters/${lang}-${theme}/${screen}.webp`, BASE).href;
  }

  #send(message: HostMessage) {
    if (this.#ready) this.#iframe?.contentWindow?.postMessage(message, ORIGIN);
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
      clearTimeout(this.#waiting);
      this.#ready = true;
      this.toggleAttribute('data-ready', true);
      const { lang, theme } = this.#state;
      this.#send({ type: MARK, lang, theme });
      clearInterval(this.#pinging);
      this.#pinging = window.setInterval(() => {
        // A hidden page's timers are slowed, and silence there means nothing.
        if (document.hidden) return;
        clearTimeout(this.#waiting);
        this.#waiting = window.setTimeout(() => !document.hidden && this.#fail(), PONG_MS);
        this.#send({ type: MARK, ping: Date.now() });
      }, PING_MS);
    }
    this.dispatchEvent(new Event(name));
  };
}

if (!customElements.get('tigerduck-simulator')) customElements.define('tigerduck-simulator', TigerDuckSimulator);
