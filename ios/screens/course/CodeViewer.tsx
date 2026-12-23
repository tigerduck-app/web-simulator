import { useEffect, useState, type CSSProperties } from 'react';
import { useLocale } from '../../lib/i18n';
import { BarButtons } from '../../ui/bar';
import { useSettings } from '../../lib/settings';
import { prefersReducedMotion } from '../../lib/springs';
import { sf } from '../../ui/Icon';
import { useOverlays, useSheet, type MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { bodyUrl } from './files';
import { highlight, type Token } from './highlight';

const ZOOMS = { least: 50, most: 200, step: 10 };
const COVERS_MS = 500;
/** SF Mono's line and ascent for its size. */
const LINE = 1.1934;
const ASCENT = 0.952;
/** The app rounds each line up to a whole pixel, and two rows of a wrapped one together. */
const roundUp = (points: number, parts: number) => Math.ceil(points * parts) / parts;
/** An empty line of the app is this high at any size, and hangs from the baseline of its number. */
const BLANK = 14;

/** The line's tokens, together where iOS breaks no line: before these marks, not even after a space. */
const joined = (line: Token[]) =>
  line.reduce<Token[][]>((groups, token) => {
    const [, stays, rest] = (groups.length && token[0].match(/^( +[!)\]}]\S*)(.*)$/)) || ['', '', token[0]];
    if (stays) groups[groups.length - 1].push([stays, token[1]]);
    if (rest) groups.push([[rest, token[1]]]);
    return groups;
  }, []);

/** The app's TextFileViewer: source code in a theme of its own, the dark one at first. */
export default function CodeViewer({ name, body }: { name: string; body: string }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  const sheet = useSheet()!;
  const { settings } = useSettings();
  const [lines, setLines] = useState<Token[][]>([]);
  const theme = settings.codeDark ? 'dark' : 'light';
  const size = (13 * settings.codeZoom) / 100;
  const release = useScreenTheme(theme);

  useEffect(() => {
    let left = false;
    void fetch(bodyUrl(body)).then((response) => response.text()).then((source) => left || setLines(highlight(source, !name.endsWith('.c'))));
    return () => void (left = true);
  }, [body, name]);

  return (
    <div className="code" data-theme={theme}>
      <Page
        title={name}
        heading="center"
        leading={<BarButtons items={[{ label: t('action_close'), onClick: () => { release(); sheet.dismiss(); } }]} />}
        trailing={
          <BarButtons
            items={[
              { icon: sf('square.and.arrow.up', 'medium', 'large'), label: t('file_viewer_share'), onClick: () => {} },
              { icon: sf('ellipsis.circle', 'medium', 'large'), label: t('action_more_actions'), menu: true, onClick: (button) => menu(button, useCodeMenu) },
            ]}
          />
        }
      >
        <div
          className="code-lines"
          data-wraps={settings.codeWraps ? '' : undefined}
          style={{ fontSize: size, '--row': `${roundUp(size * LINE, 6)}px`, '--line': `${roundUp(size * LINE, 3)}px`, '--blank': `${BLANK + (settings.codeNumbers ? size * ASCENT : 0)}px` } as CSSProperties}
        >
          {lines.map((line, index) => (
            <div key={index} className="code-line" data-blank={line.length ? undefined : ''}>
              {settings.codeNumbers ? <span className="code-number" style={{ minWidth: `round(up, ${String(lines.length).length}ch, 0.3333px)` }} aria-hidden="true">{index + 1}</span> : null}
              <span className="code-text">
                {line.length ? joined(line).map((group, at) => (
                  <span key={at} className={group.length > 1 ? 'code-joined' : undefined}>{group.map(([text, kind], run) => <span key={run} data-kind={kind}>{text}</span>)}</span>
                )) : ' '}
              </span>
            </div>
          ))}
        </div>
      </Page>
    </div>
  );
}

function useCodeMenu(): MenuSection[] {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const zoom = settings.codeZoom;
  return [
    {
      controls: [
        { label: t('text_size_smaller'), icon: sf('textformat.size.smaller'), disabled: zoom <= ZOOMS.least, onSelect: () => set('codeZoom', zoom - ZOOMS.step) },
        { label: `${t('text_size_reset')}, ${zoom}%`, text: `${zoom}%`, onSelect: () => set('codeZoom', 100) },
        { label: t('text_size_larger'), icon: sf('textformat.size.larger'), disabled: zoom >= ZOOMS.most, onSelect: () => set('codeZoom', zoom + ZOOMS.step) },
      ],
      items: [],
    },
    {
      items: [
        { label: t('file_viewer_wrap_lines'), checked: settings.codeWraps, onSelect: () => set('codeWraps', !settings.codeWraps) },
        { label: t('file_viewer_line_numbers'), checked: settings.codeNumbers, onSelect: () => set('codeNumbers', !settings.codeNumbers) },
        { label: t('file_viewer_dark_theme'), checked: settings.codeDark, onSelect: () => set('codeDark', !settings.codeDark) },
      ],
    },
  ];
}

/**
 * Gives the whole screen, its status bar and menus included, a theme while this covers it. The page
 * underneath is not seen to change: the theme comes once the cover is up and goes before it leaves.
 * shortcut: a theme the site sets meanwhile is lost on the way out; ask the root to keep it if that shows.
 */
function useScreenTheme(theme: 'light' | 'dark'): () => void {
  const root = document.documentElement;
  const [own] = useState(root.dataset.theme);
  const [covers, setCovers] = useState(prefersReducedMotion);
  useEffect(() => {
    const timer = setTimeout(() => setCovers(true), COVERS_MS);
    return () => {
      clearTimeout(timer);
      root.dataset.theme = own;
    };
  }, [own, root]);
  useEffect(() => {
    if (covers) root.dataset.theme = theme;
  }, [covers, root, theme]);
  return () => {
    setCovers(false);
    root.dataset.theme = own;
  };
}
