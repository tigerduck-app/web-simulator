import { Fragment, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import type { MoodleFile } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useBrowser } from '../browser/Browser';
import { usePageSettings } from '../settings/pageSettings';
import { BackButton, BarButtons } from '../../ui/bar';
import { ContextMenu } from '../../ui/ContextMenu';
import { FloatingCapsule } from '../../ui/controls';
import { SearchField } from '../../ui/fields';
import { Icon, sf, StackedIcon, type Symbol } from '../../ui/Icon';
import breaks from '../../lines.json';
import { han, setText, settingOf, useWrap } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { useOverlays, type MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { fileKey, fileSubline, kindOf, symbolOf, type FileRef } from './moodle';
import { useFiles } from './files';
import './course.css';

export const OPEN_ICON = sf('arrow.up.right.square');

/** A Moodle page with a title: `moodleListChrome`. `search` gets the field a pull reveals. */
export function MoodleList({ title, className, page, menu = [], search, children }: {
  className?: string;
  title: string;
  page: string;
  menu?: MenuSection[];
  search?: { query: string; onChange: (query: string) => void };
  children: ReactNode;
}) {
  const { t } = useLocale();
  const { menu: showMenu } = useOverlays();
  const open = useBrowser();
  const openSettings = usePageSettings();
  return (
    <Page
      title={title}
      className={className}
      heading="center"
      leading={<Back />}
      onRefresh={() => new Promise((done) => setTimeout(done, 300))}
      hiddenSearch={search && <SearchField prompt={t('action_search')} value={search.query} onChange={search.onChange} />}
      trailing={
        <BarButtons
          items={[
            { icon: sf('arrow.up.right.square', 'medium', 'large'), label: t('action_open_in_moodle'), onClick: () => open(page) },
            {
              icon: sf('ellipsis', 'medium', 'large'),
              label: t('action_more_actions'),
              menu: true,
              onClick: (button) => showMenu(button, [...menu, { items: [{ label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('moodle') }] }]),
            },
          ]}
        />
      }
    >
      <div className="moodle-body">{children}</div>
    </Page>
  );
}

/* ---------- Rows ---------- */

export function Avatar({ name, size }: { name: string; size: number }) {
  return <span className="moodle-avatar" data-large={size > 40 && HAN.test(name[0]) ? '' : undefined} style={{ width: size, height: size, fontSize: size / 2 }} aria-hidden="true"><span>{[...name][0]}</span></span>;
}

const HAN = /\p{Script=Han}/u;
/** iOS leaves a quarter of an em more after a full stop that a space follows, ends no line at a hyphen before a figure, and keeps 佇列 whole where it breaks other words. */
const spaced = (text: string) => text.replace(/。 /g, '。\u2005 ').replace(/(-(?=\d)|佇(?=列))(?![^<>]*>)/g, '$1\u2060');
const wrapping = (text: string, shortest?: number) => setText(spaced(text), shortest);

/** iOS's Chinese marks are a little wider than its characters. */
const MARK = /([，。：？、！；]\u2005?)(?![^<>]*>)/g;
const marked = (text: string, draw = (part: string): ReactNode => part) => text.split(MARK).map((part, i) => <Fragment key={i}>{i % 2 ? <span className="wide-mark">{draw(part)}</span> : draw(part)}</Fragment>);

/** A text that can wrap, inside a row, a card or a heading. */
export const Wrapped = ({ children, className = '' }: { children: string; className?: string }) => <span ref={useWrap<HTMLSpanElement>(children)} className={`lines ${className}`}>{wrapping(children)}</span>;

/** The title of a page or a post, of 20 points or more. */
export const Title = ({ children, className }: { children: string; className: string }) => (
  <h1 className={className}>{HAN.test(children) ? <span className="lines">{marked(children, han)}</span> : <Wrapped>{children}</Wrapped>}</h1>
);

/** What stays whole up to a mark, whose space after it takes no room at the end of a line. */
const HANGS = /^(?:[\w\-\u2060]+|\p{Script=Han})[，。：？、！；][\u2005 ]*/u;

/** Where the last of `lines` lines of a text begins, if more would follow it. Before a long name that finds no room on it, iOS ends the line above early. */
function lastLine(text: Text, lines: number): number | null {
  const range = document.createRange();
  const parent = text.parentElement!;
  const edge = parent.getBoundingClientRect().right;
  const wider = parseFloat(getComputedStyle(parent).fontSize) * 0.06;
  let start = 0;
  let right = 0;
  let line = 1;
  let top: number | undefined;
  for (let i = 0; i < text.length; i++) {
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    const box = range.getClientRects()[0];
    if (!box?.width) continue;
    if (top !== undefined && box.top > top + box.height / 2) {
      if (++line > lines) return /^\w{8}/.test(text.data.slice(i)) ? text.data.lastIndexOf('。', start) + 1 || start : start;
      const [hangs] = text.data.slice(i).match(HANGS) ?? [''];
      range.setEnd(text, i + hangs.trimEnd().length);
      start = hangs && right + range.getBoundingClientRect().width + wider <= edge ? i + hangs.length : i;
    }
    top = box.top;
    right = box.right;
  }
  return null;
}

function Cut({ text, lines, className, onCut }: { text: string; lines: number; className: string; onCut?: (cut: boolean) => void }) {
  const node = useWrap<HTMLSpanElement>(text);
  const [start, setStart] = useState<number | null>();
  useLayoutEffect(() => {
    const found = lastLine(node.current!.firstChild as Text, lines);
    setStart(found);
    onCut?.(found !== null);
  }, []);
  return (
    <span ref={node} className={`lines clamped ${className}`}>
      {start === undefined ? spaced(text) : start === null ? wrapping(text, 3) : <>{marked(spaced(text).slice(0, start).trimEnd())}<span className="one-line">{marked(spaced(text).slice(start))}</span></>}
    </span>
  );
}

/** A text of two lines at most. One that iOS cuts breaks between any two Chinese characters, and its last line is full to the letter, where CSS would stop at a word. */
export const Clamped = ({ children, lines = 2, className = '', onCut }: { children: string; lines?: number; className?: string; onCut?: (cut: boolean) => void }) => (
  <Cut key={children} text={children} lines={lines} className={className} onCut={onCut} />
);


/** Rows on one card, with lines between them that start at each row's `inset`. */
export function Rows({ children }: { children: { key: string | number; inset: number; row: ReactNode }[] }) {
  return (
    <div className="card moodle-rows">
      {children.map(({ key, inset, row }, index) => (
        <div key={key}>
          {index ? <i className="moodle-line" style={{ marginLeft: inset }} /> : null}
          {row}
        </div>
      ))}
    </div>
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
      <span className="moodle-file-icon" style={{ color }}><StackedIcon name={icon} size={22} /></span>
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
  const { t, locale } = useLocale();
  const files = useFiles();
  const open = useBrowser();
  const symbol = symbolOf(kindOf(item.file.name));
  const subline = fileSubline(item.file, created, Date.now(), locale);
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

const BREAKS: Record<string, Record<string, number[]>> = breaks;

/** HTML of the demo account, which sync-demo has cleaned, as the app's Markdown view draws it. */
export function MoodleText({ html, className }: { html: string; className?: string }) {
  const { locale } = useLocale();
  const open = useBrowser();
  const node = useRef<HTMLDivElement>(null);
  // Plain English paragraphs break where iOS answered that they do, as in Lines; `npm run lines` asks about the ones named here.
  useLayoutEffect(() => {
    if (locale !== 'en') return;
    for (const block of node.current!.querySelectorAll<HTMLElement>('p, div, li')) {
      if (block.childElementCount) continue;
      const text = block.textContent!.trim();
      block.dataset.text = text;
      const [, font, width] = settingOf(block).match(/^(.*) (\S+)$/)!;
      const starts = Object.entries(BREAKS[text] ?? {}).find(([setting]) => setting.startsWith(`${font} `) && Math.abs(Number(setting.slice(font.length)) - Number(width)) < 1)?.[1];
      if (starts) block.replaceChildren(...[0, ...starts].flatMap((start, i) => [...(i ? [document.createElement('br')] : []), text.slice(start, starts[i])]));
    }
  }, [html, locale]);
  const follow = (event: MouseEvent | KeyboardEvent) => {
    const url = (event.target as Element).closest<HTMLElement>('[data-url]')?.dataset.url;
    if (!url || ('key' in event && event.key !== 'Enter')) return;
    event.stopPropagation();
    open(url);
  };
  const content = useMemo(() => ({ __html: spaced(html).replace(/C\+(?=\+)/g, 'C+<wbr>').replace(/<\/a>(?=。)/g, '<span class="link-tail">\u2005</span></a>').replace(MARK, '<span class="wide-mark">$1</span>') }), [html]);
  return <div ref={node} className={className ? `moodle-text ${className}` : 'moodle-text'} onClick={follow} onKeyDown={follow} dangerouslySetInnerHTML={content} />;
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
