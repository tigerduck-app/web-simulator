import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { useMouseScroll } from '../../lib/mouseScroll';
import { BarButtons } from '../../ui/bar';
import { useSettings } from '../../lib/settings';
import { prefersReducedMotion } from '../../lib/springs';
import { sf } from '../../ui/Icon';
import { useOverlays, useSheet, type MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { highlight, type Token } from './highlight';
import { kindOf } from './moodle';

const SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24];
const COVERS_MS = 500;

/** The app's TextFileViewer: source code, and text without colors, in a theme of its own, the dark one at first. */
export default function CodeViewer({ name, source }: { name: string; source: string }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  const sheet = useSheet()!;
  const { settings, set } = useSettings();
  const lines = useMemo(() => {
    const shown = source.replace(/\r\n?/g, '\n').replace(/\n$/, '');
    return kindOf(name) === 'text' ? shown.split('\n').map((line): Token[] => (line ? [[line]] : [])) : highlight(shown);
  }, [name, source]);
  const scroller = useRef<HTMLDivElement>(null);
  useMouseScroll(scroller, 'x');
  const theme = settings.codeDark ? 'dark' : 'light';
  const release = useScreenTheme(theme);
  const toggle = (label: string, icon: ReturnType<typeof sf>, key: 'codeSpaces' | 'codeWraps' | 'codeNumbers' | 'codeDark') =>
    ({ label: t(label), icon, checked: settings[key], onSelect: () => set(key, !settings[key]) });
  const sections: MenuSection[] = [{
    items: [
      {
        label: t('file_viewer_font_size', `${settings.codeSize}px`),
        icon: sf('textformat.size'),
        openIcon: sf('textformat.size', 'semibold'),
        items: [{ items: SIZES.map((size) => ({ label: `${size}px`, checked: size === settings.codeSize, onSelect: () => set('codeSize', size) })) }],
      },
      toggle(k('file_viewer_show_whitespace'), sf('space'), 'codeSpaces'),
      toggle(k('file_viewer_wrap_lines'), sf('text.append'), 'codeWraps'),
      toggle(k('file_viewer_line_numbers'), sf('list.number'), 'codeNumbers'),
      toggle(k('file_viewer_dark_theme'), sf('moon'), 'codeDark'),
    ],
  }];

  return (
    <div className="code" data-theme={theme}>
      <Page
        title={name}
        heading="center"
        scrollRef={scroller}
        leading={<BarButtons items={[{ label: t('action_close'), onClick: () => { release(); sheet.dismiss(); } }]} />}
        trailing={
          <BarButtons
            items={[
              { icon: sf('square.and.arrow.up', 'medium', 'large'), label: t('file_viewer_share'), onClick: () => {} },
              { icon: sf('ellipsis', 'medium', 'large'), label: t('action_more_actions'), menu: true, onClick: (button) => menu(button, sections) },
            ]}
          />
        }
      >
        <div
          className="code-lines"
          data-wraps={settings.codeWraps ? '' : undefined}
          data-spaces={settings.codeSpaces ? '' : undefined}
          style={{ fontSize: settings.codeSize, '--gutter': settings.codeNumbers ? `calc(${String(lines.length).length}ch + 12px)` : '0px' } as CSSProperties}
        >
          {lines.map((line, index) => (
            <div key={index} className="code-line">
              {settings.codeNumbers ? <span className="code-number" aria-hidden="true">{index + 1}</span> : null}
              {line.length ? (
                <span role="textbox" aria-readonly="true" aria-label={line.map(([text]) => text).join('')}>
                  {line.flatMap(([text, kind], run) => text.split(/( +)/).map((part, at) => part && <span key={`${run} ${at}`} data-kind={part[0] === ' ' ? 'space' : kind}>{part}</span>))}
                </span>
              ) : <br />}
            </div>
          ))}
        </div>
      </Page>
    </div>
  );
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
