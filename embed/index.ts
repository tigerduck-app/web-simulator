import frameUrl from './frame.svg?url';
import androidFrameUrl from './frame-android.svg?url';
import { isMessage, MARK, type HostMessage, type SimulatorMessage } from './messages';

/** The screens that have a picture, by platform (vite.config.ts). */
declare const __PICTURES__: Record<string, string[]>;

/** The deployment this file came from, where the simulators are too. */
const ORIGIN = new URL(import.meta.url).origin;
/** Each platform's phone: its frame with the screen's place in it, and its screen. */
const PHONES = {
  ios: { url: frameUrl, frame: { width: 434, height: 900, x: 16, y: 13 }, screen: { width: 402, height: 874, radius: 57 }, page: { light: '#f2f2f7', dark: '#000' } },
  android: { url: androidFrameUrl, frame: { width: 440, height: 937, x: 13, y: 11 }, screen: { width: 412, height: 915, radius: 30 }, page: { light: '#fff', dark: '#000' } },
};
const READY_MS = 20_000;
const PING_MS = 10_000;
const PONG_MS = 8_000;
const FADE_MS = 250;
/** Another screen is asked for once the last one has gone, which is quicker. */
const LEAVE_MS = 150;
const styleOf = ({ frame, screen }: (typeof PHONES)['ios']) => `
  :host { display: block; position: relative; aspect-ratio: ${frame.width} / ${frame.height}; }
  :host([hidden]) { display: none; }
  div { position: absolute; inset: 0 auto auto 0; width: ${frame.width}px; height: ${frame.height}px; transform-origin: 0 0; }
  img, iframe, button { position: absolute; border: 0; margin: 0; padding: 0; }
  iframe, .poster, button { left: ${frame.x}px; top: ${frame.y}px; width: ${screen.width}px; height: ${screen.height}px; border-radius: ${screen.radius}px; }
  iframe { opacity: 0; transition: opacity ${LEAVE_MS}ms; color-scheme: normal; pointer-events: none; }
  :host([data-ready]) iframe { opacity: 1; transition-duration: ${FADE_MS}ms; pointer-events: auto; }
  .frame { inset: 0; width: 100%; height: 100%; pointer-events: none; }
  button { background: none; cursor: pointer; }
  :host([data-running]) button { display: none; }
  button:focus-visible { outline: 3px solid Highlight; outline-offset: 3px; }`;
/** A picture that takes longer keeps no screen waiting. */
const PICTURE_MS = 1000;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The pictures of other screens, by address: a browser takes one that is held here from its memory. */
const pictures = new Map<string, HTMLImageElement>();

/**
 * `<tigerduck-simulator platform="ios" screen="library" lang="zh" theme="dark" loading="tap">`
 *
 * Shows the phone with a picture of the screen, and runs the simulator inside it when it scrolls
 * into view (`loading="visible"`, the default) or is tapped (`loading="tap"`). Asked for another screen, it
 * shows that one's picture until the simulator is there; with `interval="800"` it shows the way there instead, so many
 * milliseconds before each step. It takes its size from its width. The phone and the picture are images and nothing here has a colour of its own, so a tool
 * that restyles the host's page changes nothing of it. Events: `ready`, `touched`, `escape`, `failed`.
 */
export class TigerDuckSimulator extends HTMLElement {
  static observedAttributes = ['lang', 'theme', 'screen', 'interval'];
  #root = this.attachShadow({ mode: 'open' });
  #stage = document.createElement('div');
  #style = document.createElement('style');
  #frame = document.createElement('img');
  #poster = document.createElement('img');
  #button = document.createElement('button');
  #iframe: HTMLIFrameElement | null = null;
  /** It opens what it was last told and says `ready` once that shows. Until then it is told nothing. */
  #opening = false;
  /** Whether the host has yet to hear that what it asked for shows. */
  #owesReady = false;
  /** It shows, on its way to the screen, and takes no touch yet. */
  #playing = false;
  #changes = 0;
  /** The one it was put on the page with: another one is another phone, and changes nothing until it is put there again. */
  #platform = 'ios';
  #retried = false;
  #waiting = 0;
  #pinging = 0;
  #resize = new ResizeObserver(() => this.#fit());
  /** What the simulator was last told to show. */
  #told = { lang: '', screen: '' };
  #seen = false;
  #version = '';
  /** The last request for a screen. */
  #turn = 0;
  /** Whether it still starts by itself, once for each time it is put on a page. */
  #auto: 'waits' | 'soon' | 'over' = 'over';
  #near = new IntersectionObserver((entries) => {
    if (!entries.at(-1)!.isIntersecting || this.#auto !== 'waits') return;
    this.#auto = 'soon';
    // After the host's own first paint and work.
    const start = () => this.#auto === 'soon' && this.start();
    if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 300);
  }, { rootMargin: '200px' });
  /** Out of the window itself a browser lets the simulator do next to nothing: it is told of a change, and has to answer, only in there. */
  #sight = new IntersectionObserver((entries) => {
    this.#seen = entries.at(-1)!.isIntersecting;
    if (!this.#seen) return;
    if (this.#opening) this.#wait(READY_MS);
    else if (this.#isBehind) void this.#change();
    this.#fetchPictures();
  });

  #onVisibility = () => this.#fetchPictures();

  constructor() {
    super();
    Object.assign(this.#frame, { className: 'frame', alt: '' });
    this.#poster.className = 'poster';
    this.#poster.alt = '';
    this.#poster.decoding = 'async';
    this.#button.type = 'button';
    this.#button.onclick = () => {
      this.#retried = false;
      this.start(true);
    };
    this.#stage.append(this.#poster, this.#button, this.#frame);
    this.#root.append(this.#style, this.#stage);
  }

  /** The release of the app that the phone follows, as `4.2.14`. Known once it is ready. */
  get version() {
    return this.#version;
  }

  get #state() {
    return {
      lang: this.getAttribute('lang') === 'en' ? ('en' as const) : ('zh' as const),
      theme: this.getAttribute('theme') === 'dark' ? ('dark' as const) : ('light' as const),
      screen: this.getAttribute('screen') ?? 'home',
      interval: this.getAttribute('interval') ?? '',
    };
  }

  /** The phone of its platform. */
  get #phone() {
    return this.#platform === 'android' ? PHONES.android : PHONES.ios;
  }

  connectedCallback() {
    this.#platform = this.getAttribute('platform') ?? 'ios';
    this.#style.textContent = styleOf(this.#phone);
    this.#frame.src = new URL(this.#phone.url, ORIGIN).href;
    this.#resize.observe(this);
    this.#fit();
    this.#show();
    addEventListener('message', this.#onMessage);
    document.addEventListener('visibilitychange', this.#onVisibility);
    this.#auto = this.getAttribute('loading') === 'tap' ? 'over' : 'waits';
    this.#retried = false;
    this.#near.observe(this);
    this.#sight.observe(this);
  }

  disconnectedCallback() {
    this.#resize.disconnect();
    this.#near.disconnect();
    this.#sight.disconnect();
    removeEventListener('message', this.#onMessage);
    document.removeEventListener('visibilitychange', this.#onVisibility);
    this.stop();
  }

  attributeChangedCallback(name: string, last: string | null, value: string | null) {
    if (!this.isConnected || last === value) return;
    this.#show();
    if (name === 'theme') {
      this.#send({ type: MARK, theme: this.#state.theme });
      this.#fetchPictures();
    }
    // It counts from the next screen on.
    else if (name !== 'interval') void this.#change();
  }

  /** Whether the host asks for something else than the simulator was last told. */
  get #isBehind() {
    const { lang, screen } = this.#state;
    return lang !== this.#told.lang || screen !== this.#told.screen;
  }

  /** The picture of what comes covers the way to another screen, or its empty page where there is none. */
  async #change() {
    const change = ++this.#changes;
    // Its host may set several attributes in one go.
    await null;
    if (change !== this.#changes) return;
    // Someone who watches sees it go there from where it is.
    if (this.#state.interval) return this.#catchUp();
    let src: string;
    do {
      src = this.#poster.src;
      await Promise.race([this.#poster.decode().catch(() => {}), wait(PICTURE_MS)]);
      if (change !== this.#changes) return;
      // Another theme took the picture away meanwhile.
    } while (src !== this.#poster.src);
    if (this.#isBehind) {
      // One that failed or is late would let the host's page through.
      if (!this.#poster.naturalWidth) this.#poster.src = this.#page;
      this.toggleAttribute('data-ready', false);
      await wait(LEAVE_MS);
      if (change !== this.#changes) return;
    }
    this.#catchUp();
  }

  /** Tells the simulator what the host asks for by now, once that can be seen, or shows it if that is what it has open. */
  #catchUp() {
    if (this.#opening || !this.#iframe) return;
    clearTimeout(this.#waiting);
    clearInterval(this.#pinging);
    if (this.#isBehind) {
      if (!this.#seen) return;
      const { lang, theme, screen, interval } = this.#state;
      this.#send({ type: MARK, lang, theme, screen, interval, turn: ++this.#turn });
      this.#open(lang, screen);
      return;
    }
    this.toggleAttribute('data-ready', true);
    this.#fetchPictures();
    this.#iframe.style.pointerEvents = this.#playing ? 'none' : '';
    this.#pinging = window.setInterval(() => {
      if (document.hidden || !this.#seen) return;
      this.#wait(PONG_MS);
      this.#send({ type: MARK, ping: Date.now() });
    }, PING_MS);
    if (this.#playing || !this.#owesReady) return;
    this.#owesReady = false;
    this.dispatchEvent(new Event('ready'));
  }

  /** From here on the simulator opens a screen, and has so long to say that it shows. */
  #open(lang: string, screen: string) {
    this.#told = { lang, screen };
    this.#opening = this.#owesReady = true;
    this.#playing = false;
    // Without a picture over it, a visitor's tap would come between those that open the screen.
    this.#iframe!.style.pointerEvents = 'none';
    this.#wait(READY_MS);
  }

  /** Where the simulator of the platform is. */
  get #home() {
    return new URL(`/${encodeURIComponent(this.#platform)}/`, ORIGIN);
  }

  /** Runs the simulator, now. */
  start(focus = false) {
    this.#auto = 'over';
    if (this.#iframe) return;
    const { lang, theme, screen, interval } = this.#state;
    const url = this.#home;
    url.search = new URLSearchParams({ lang, theme, screen, interval }).toString();
    const iframe = document.createElement('iframe');
    iframe.title = this.getAttribute('label') ?? 'TigerDuck';
    iframe.src = url.href;
    if (focus) iframe.addEventListener('load', () => iframe.focus({ preventScroll: true }), { once: true });
    this.#iframe = iframe;
    this.#turn = 0;
    this.toggleAttribute('data-running', true);
    this.#stage.insertBefore(iframe, this.#button);
    this.#open(lang, screen);
  }

  /** Takes a visitor who went elsewhere in the phone back to its screen. */
  again() {
    this.#told.screen = '';
    void this.#change();
  }

  /** Goes back to the picture and frees what the simulator used. */
  stop() {
    this.#auto = 'over';
    clearTimeout(this.#waiting);
    clearInterval(this.#pinging);
    this.#iframe?.remove();
    this.#iframe = null;
    this.#changes += 1;
    this.#opening = this.#owesReady = false;
    this.removeAttribute('data-running');
    this.removeAttribute('data-ready');
  }

  #fit() {
    this.#stage.style.transform = `scale(${this.clientWidth / this.#phone.frame.width})`;
  }

  #show() {
    const { lang, theme, screen, interval } = this.#state;
    this.#button.setAttribute('aria-label', this.getAttribute('label') ?? 'TigerDuck');
    // The way there begins at Home.
    this.#poster.src = this.#pictureOf(lang, theme, interval ? 'home' : screen);
  }

  #pictureOf(lang: string, theme: string, screen: string) {
    if (__PICTURES__[this.#platform]?.includes(screen)) return new URL(`posters/${lang}-${theme}/${encodeURIComponent(screen)}.webp`, this.#home).href;
    return this.#page;
  }

  /** The app's empty page, as an image: a tool that restyles the host's page leaves that alone. */
  get #page() {
    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="${this.#phone.page[this.#state.theme]}"/></svg>`)}`;
  }

  /** Once the phone runs and can be seen, so that no change of screen waits for a picture. */
  #fetchPictures() {
    const { lang, theme, interval } = this.#state;
    if (interval || document.hidden || !this.#seen || !this.hasAttribute('data-ready') || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    for (const screen of __PICTURES__[this.#platform] ?? []) {
      const src = this.#pictureOf(lang, theme, screen);
      if (!pictures.has(src)) pictures.set(src, Object.assign(new Image(), { fetchPriority: 'low', src }));
    }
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
    const { event: name, screen, lang, version, turn = this.#turn } = event.data;
    if (version) this.#version = version;
    // One that was still on its way says nothing of the screen that opens now.
    if (name === 'pong') {
      if (!this.#opening) clearTimeout(this.#waiting);
      return;
    }
    if (name === 'ready' || name === 'playing') {
      this.#opening = false;
      this.#playing = name === 'playing';
      // One that started anew by itself may have missed what it was told last.
      if (screen !== undefined && lang !== undefined) this.#told = { screen, lang };
      // It answers an earlier request, and what it shows by now is not known.
      if (turn !== this.#turn) this.#told = { lang: '', screen: '' };
      this.#send({ type: MARK, theme: this.#state.theme });
      // Asked for something else while it came up, it starts again.
      this.#catchUp();
      return;
    }
    this.dispatchEvent(new Event(name));
  };
}

if (!customElements.get('tigerduck-simulator')) customElements.define('tigerduck-simulator', TigerDuckSimulator);
