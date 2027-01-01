import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { wait } from '../../lib/background';
import type { MoodleFile } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { asides } from '../../lib/marks';
import { useBrowser } from '../browser/Browser';
import { useGradeScaleItem } from '../scores/GradeScale';
import { usePageSettings } from '../settings/pageSettings';
import { BackButton, BarButtons, type BarItem } from '../../ui/bar';
import { ContextMenu } from '../../ui/ContextMenu';
import { Disclosure, FloatingCapsule, UnreadDot } from '../../ui/controls';
import { SearchField } from '../../ui/fields';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { breaksOf, lookOf, setLine, setText } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { useOverlays, type MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { fileKey, fileSubline, kindOf, symbolOf, type FileRef } from './moodle';
import { useFiles } from './files';
import './course.css';

export const OPEN_ICON = sf('arrow.up.right.square');

/** A Moodle page with a title: `moodleListChrome`. `search` gets the field a pull reveals. */
export function MoodleList({ title, className, from, page, menu = [], gradeScale, search, children }: {
  className?: string;
  title: string;
  /** The title of the page below. */
  from?: string;
  page: string;
  menu?: MenuSection[];
  /** Explains the grades in place of the settings. */
  gradeScale?: boolean;
  search?: { query: string; onChange: (query: string) => void };
  children: ReactNode;
}) {
  const { t } = useLocale();
  const { menu: showMenu } = useOverlays();
  const open = useBrowser();
  const openSettings = usePageSettings();
  const scale = useGradeScaleItem();
  const inMoodle: BarItem = { icon: sf('arrow.up.right.square', 'medium', 'large'), label: t('action_open_in_moodle'), onClick: () => open(page) };
  const more: BarItem = {
    icon: sf('ellipsis', 'medium', 'large'),
    label: t('action_more_actions'),
    menu: true,
    onClick: (button) => showMenu(button, [...menu, { items: [{ label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('moodle') }] }]),
  };
  return (
    <Page
      title={title}
      className={className ? `lazy ${className}` : 'lazy'}
      heading="center"
      leading={<Back to={from} />}
      onRefresh={() => wait(300)}
      hiddenSearch={search && <SearchField prompt={t('action_search')} value={search.query} onChange={search.onChange} />}
      trailing={<BarButtons items={gradeScale ? [scale, inMoodle] : [inMoodle, more]} />}
    >
      <div className="moodle-body">{children}</div>
    </Page>
  );
}

/* ---------- Rows ---------- */

/** A text that can wrap, inside a row, a card or a heading. */
export const Wrapped = ({ children, className = '' }: { children: string; className?: string }) => <span className={`lines ${className}`}>{setText(children)}</span>;

/** The title of a page or a post, of 20 points or more. */
export const Title = ({ children, className }: { children: string; className: string }) => (
  <h1 className={className}><span className="lines">{setText(children)}</span></h1>
);

/** A text of two lines at most. */
export const Clamped = ({ children, lines = 2, className = '', onCut }: { children: string; lines?: number; className?: string; onCut?: (cut: boolean) => void }) => (
  <span className={`lines clamped ${className}`}>{setText(children, lines, onCut)}</span>
);

/** Rows on one card, with lines between them that start at each row's `inset`. */
export function Rows({ children }: { children: { key: string | number; inset: number; row: ReactNode }[] }) {
  return (
    <div className="card moodle-rows">
      {children.map(({ key, inset, row }, index) => (
        <div key={key}>
          {index ? <i className="hairline" style={{ marginLeft: inset }} /> : null}
          {row}
        </div>
      ))}
    </div>
  );
}

/** The app's MoodleCountRow. */
export function CountRow({ icon, title, subtitle, count, unread, onClick }: { icon: Symbol; title: string; subtitle?: string; count: number; unread: boolean; onClick: () => void }) {
  const { t } = useLocale();
  return (
    <Pressable
      className="moodle-count"
      aria-label={[title, subtitle].filter(Boolean).join(', ')}
      aria-description={unread ? `${count}, ${t('bulletin_unread_dot_label')}` : String(count)}
      onClick={onClick}
    >
      <span className="moodle-count-icon"><Icon name={icon} size={17} /></span>
      <span className="moodle-count-title">
        <Wrapped>{title}</Wrapped>
        {subtitle ? <span className="caption secondary one-line">{setLine(subtitle)}</span> : null}
      </span>
      <span className="moodle-count-end">
        {unread ? <UnreadDot /> : null}
        <span className="secondary digits">{count}</span>
        <Disclosure />
      </span>
    </Pressable>
  );
}

/** Where the text of a file's row starts. */
export const FILE_INSET = 56;
export const FOLDER_INDENT = 28;

/** The app's MoodleListRowLayout. */
export function ListRow({ icon, color, title, titleClass = 'body', subline, trailing, indent = 0 }: {
  icon: Symbol;
  color: string;
  title: string;
  titleClass?: string;
  subline?: string;
  trailing?: ReactNode;
  indent?: number;
}) {
  return (
    <span className="moodle-file" style={{ paddingLeft: 16 + indent }}>
      <span className="moodle-file-icon" style={{ color }}><Icon name={icon} size={22} /></span>
      <span className="moodle-file-text">
        <Clamped className={titleClass}>{title}</Clamped>
        {subline ? <span className="caption secondary digits">{subline}</span> : null}
      </span>
      <span className="moodle-file-mark" aria-hidden="true">{trailing}</span>
    </span>
  );
}

/** A file, which a tap downloads and opens. `page` is where it is on Moodle. */
export function FileRow({ title, item, created = null, indent, page }: { title?: string; item: FileRef; created?: number | null; indent?: number; page: string }) {
  const { t } = useLocale();
  const files = useFiles();
  const open = useBrowser();
  const symbol = symbolOf(kindOf(item.file.name));
  const subline = fileSubline(item.file, created, Date.now());
  return (
    <ContextMenu
      sections={() => [{
        items: [
          { label: t('school_mail_attachment_share'), icon: sf('square.and.arrow.up'), onSelect: () => files.download(item) },
          { label: t('action_open_in_moodle'), icon: OPEN_ICON, onSelect: () => open(page) },
        ],
      }, ...(files.has(item) ? [{ items: [{ label: t('moodle_downloaded_file_delete'), icon: sf('trash'), destructive: true, onSelect: () => files.remove(item) }] }] : [])]}
    >
      <Pressable className="moodle-button moodle-held" aria-label={title ?? item.file.name} aria-description={subline} onClick={() => files.open(item)}>
        <ListRow
          icon={symbol.name}
          color={symbol.color}
          title={title ?? item.file.name}
          subline={subline}
          indent={indent}
          trailing={files.has(item) ? null : <Icon name={sf('arrow.down.circle')} size={22} />}
        />
      </Pressable>
    </ContextMenu>
  );
}

/** The files of a post or an assignment, on a card or in one. */
export function fileRows(files: MoodleFile[], owner: string, page: string, created?: number) {
  return files.map((file) => ({ key: fileKey({ file, owner }), inset: FILE_INSET, row: <FileRow item={{ file, owner }} created={created} page={page} /> }));
}

/* ---------- Text ---------- */

/** Starts a line at each of these letters. */
function breakAt(block: HTMLElement, starts: number[]) {
  const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let at = 0;
  for (const start of starts) {
    while (texts.nextNode()) {
      const node = texts.currentNode as Text;
      if (start >= at + node.length) {
        at += node.length;
        continue;
      }
      const line = start > at ? node.splitText(start - at) : node;
      const mark = document.createElement('br');
      line.before(mark);
      texts.currentNode = mark;
      at = start;
      break;
    }
  }
}

/** Sets the marks in HTML as `setLine` does in a text. */
function setMarks(root: HTMLElement) {
  const lines: Text[][] = [];
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let block: Element | null | undefined;
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    if (!(node instanceof Text)) {
      if (node.nodeName === 'BR') block = undefined;
      continue;
    }
    const own = node.parentElement!.closest('p, div, li, pre');
    if (own !== block) lines.push([]);
    block = own;
    lines.at(-1)!.push(node);
  }
  for (const texts of lines) {
    const line = texts.map(({ data }) => data).join('').trimEnd();
    let at = 0;
    for (let text of texts) {
      const look = lookOf(text.parentElement!);
      for (let i = 0, { length } = text; i < length; i += 1, at += 1) {
        const [left, right] = at < line.length ? asides(line, at, look) : [0, 0];
        if (!left && !right) continue;
        // The text goes on behind the letter.
        const letter = text.splitText(text.length - (length - i));
        text = letter.splitText(1);
        const mark = document.createElement('span');
        mark.style.cssText = `margin:0 ${right}em 0 ${left}em`;
        letter.replaceWith(mark);
        mark.append(letter);
        const before = mark.previousElementSibling;
        if (letter.data === '。' && before?.matches('[data-url]') && !mark.previousSibling?.textContent) before.classList.add('link-before-stop');
      }
    }
  }
}

/** HTML of the demo account, which sync-demo has cleaned, as the app's Markdown view draws it. */
export function MoodleText({ html, className }: { html: string; className?: string }) {
  const open = useBrowser();
  const node = useRef<HTMLDivElement>(null);
  // Paragraphs in one font break where iOS breaks them, as in Lines; `npm run texts` asks about the ones named here.
  useLayoutEffect(() => {
    const root = node.current!;
    root.innerHTML = html.startsWith('<') ? html : `<p>${html}</p>`;
    for (const block of root.querySelectorAll<HTMLElement>('p, div, li')) {
      if (block.querySelector('p, div, li, br, strong, b, em, code')) continue;
      const text = block.textContent!;
      const starts = breaksOf(text, block);
      if (!starts) continue;
      breakAt(block, starts);
      block.classList.add('words-set');
    }
    setMarks(root);
  }, [html]);
  const follow = (event: MouseEvent | KeyboardEvent) => {
    const url = (event.target as Element).closest<HTMLElement>('[data-url]')?.dataset.url;
    if (!url || ('key' in event && event.key !== 'Enter')) return;
    event.stopPropagation();
    open(url);
  };
  return <div ref={node} className={className ? `moodle-text ${className}` : 'moodle-text'} onClick={follow} onKeyDown={follow} />;
}

/** The way back, which iOS names after the title of the page below. */
export function Back({ to }: { to?: string }) {
  const { t } = useLocale();
  return <BackButton label={to ?? t('action_back')} onClick={useNav().pop} />;
}

/** A Moodle text page, with the way to Moodle floating over its end: MoodleArticleView. */
export function MoodleArticle({ page, from, className, onRefresh, children }: { page: string; from: string; className?: string; onRefresh?: () => Promise<void>; children: ReactNode }) {
  return (
    <Page title="" heading="none" className={className ? `moodle-article ${className}` : 'moodle-article'} leading={<Back to={from} />} onRefresh={onRefresh} overlay={<OpenCapsule page={page} />}>
      {children}
    </Page>
  );
}

function OpenCapsule({ page }: { page: string }) {
  const { t } = useLocale();
  const open = useBrowser();
  return <div className="moodle-capsule"><FloatingCapsule icon={sf('arrow.up.right.square', 'semibold')} label={t('action_open_in_moodle')} onClick={() => open(page)} /></div>;
}
