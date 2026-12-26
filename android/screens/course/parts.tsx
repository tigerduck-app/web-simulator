import { useRef, useState, type ReactNode } from 'react';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useMoodleSite } from '../../lib/link';
import { useNav, usePlace } from '../../lib/nav';
import { MINUTE_MS, useNow } from '../../lib/time';
import { icon, Icon, type IconName } from '../../ui/Icon';
import { Menu, type MenuItem } from '../../ui/Menu';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { hasHan, Text } from '../../ui/Text';
import { fileLine, kindOf, moodleOf, partsOf, type FileKind, type MoodleFile } from './moodle';
import { useMoodle } from './state';

/** The course that a page is of, and the rest of what it was told. */
export function useCourse() {
  const [courseNo, ...ids] = partsOf(usePlace().of);
  return { courseNo, course: moodleOf(courseNo)!, ids: ids.map(Number) };
}

/** One of a course's lists in Moodle (MoodleListScaffold). */
export function MoodlePage({ title, path, items = [], children }: { title: string; /** Its place on the site. */ path: string; items?: MenuItem[]; children: ReactNode }) {
  const { t } = useLocale();
  const { push } = useNav();
  const open = useMoodleSite();
  const [hasMenu, setMenu] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  return (
    <PushedPage
      isOneLine
      title={title} className="moodle"
      actions={<>
        <Pressable className="icon-button" aria-label={t('action_open_in_moodle')} onClick={() => open(path)}><Icon name={icon('automirrored/filled/OpenInNew')} /></Pressable>
        <Pressable ref={more} className="icon-button" aria-label={t('action_more_actions')} aria-expanded={hasMenu} onClick={() => setMenu(true)}><Icon name={icon('MoreVert')} /></Pressable>
        <Menu isOpen={hasMenu} from={more} onClose={() => setMenu(false)} sections={[[...items, { label: t('action_settings'), icon: icon('Settings'), onSelect: () => push('settings/moodle') }]]} />
      </>}
    >
      {children}
    </PushedPage>
  );
}

/** One thing out of such a list, under a bar without a title, with the way to Moodle over its foot. */
export function ArticlePage({ path, children }: { path: string; children: ReactNode }) {
  const { t } = useLocale();
  const open = useMoodleSite();
  return (
    <PushedPage title="" className="moodle" floating={<Pressable className="fab wide" onClick={() => open(path)}><Icon name={icon('automirrored/filled/OpenInNew')} /><Text of="label-large">{t('action_open_in_moodle')}</Text></Pressable>}>
      <article className="article">{children}</article>
    </PushedPage>
  );
}

export const Avatar = ({ name, size }: { name: string; size: number }) => <span className={`avatar ${hasHan(name[0]) ? 'han' : ''}`} aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.45 }}><span>{[...name][0]}</span></span>;

/** A row or a card that a long press has a menu for. */
export function Held({ items, className, label, state, onClick, children }: { items: MenuItem[]; className: string; label: string; /** What more there is to say of it. */ state?: string; onClick?: () => void; children: ReactNode }) {
  const [hasMenu, setMenu] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  const { spent, handlers } = useFinger({ onHold: () => setMenu(true) });
  return (
    <div ref={place} className="held">
      <Pressable className={className} aria-label={label} aria-description={state} {...handlers} onClick={() => spent.current || onClick?.()}>{children}</Pressable>
      <Menu isOpen={hasMenu} from={place} className="menu-of-row" onClose={() => setMenu(false)} sections={[items]} />
    </div>
  );
}

const MARKS: Record<FileKind, [IconName, string]> = {
  pdf: [icon('outlined/PictureAsPdf'), '#e5483d'], document: [icon('outlined/Description'), '#2f7cf6'], presentation: [icon('outlined/Slideshow'), '#ff9500'], spreadsheet: [icon('outlined/TableChart'), '#30a84e'],
  image: [icon('outlined/Image'), '#a25bd8'], archive: [icon('outlined/FolderZip'), ''], text: [icon('automirrored/outlined/Article'), ''], other: [icon('automirrored/outlined/InsertDriveFile'), ''],
};
/** A tap fetches a file and then opens it, another one stops that, and later ones open it. What it opens in, and Share, are not drawn. */
export function FileRow({ file, path, title, owner, posted, isInFolder }: { file: MoodleFile; /** Where it is on the site. */ path: string; title?: string; /** Whose it is: two of one name are two. */ owner: string; posted?: number; isInFolder?: boolean }) {
  const { t } = useLocale();
  const { files, fetch, stop } = useMoodle();
  const open = useMoodleSite();
  const now = useNow(MINUTE_MS);
  const key = `${owner}/${file.name}`;
  const state = files[key];
  const [mark, color] = MARKS[kindOf(file.name)];
  const line = fileLine(file, posted, now);
  return (
    <Held
      className={`moodle-row ${isInFolder ? 'in-folder' : ''}`} label={title ?? file.name} state={line}
      onClick={() => (state === 'coming' ? stop(key) : state ? undefined : fetch(key))}
      items={[
        // The app shares the file itself, so it fetches it first.
        { label: t('school_mail_attachment_share'), icon: icon('outlined/Share'), onSelect: () => state || fetch(key) },
        { label: t('action_open_in_moodle'), icon: icon('automirrored/filled/OpenInNew'), onSelect: () => open(path) },
        ...(state === 'here' ? [{ label: t('moodle_downloaded_file_delete'), icon: icon('outlined/Delete'), isRisky: true, onSelect: () => stop(key) }] : []),
      ]}
    >
      <span className="moodle-mark" style={color ? { color } : undefined}><Icon name={mark} /></span>
      <span className="moodle-words"><Text of="body-large" className="two-lines">{title ?? file.name}</Text><Text of="body-small">{line}</Text></span>
      {state === 'here' ? null : <span className="moodle-end">{state === 'coming' ? <span className="ring" role="progressbar"><Icon name={icon('Stop')} size={12} /></span> : <Icon name={icon('outlined/ArrowCircleDown')} />}</span>}
    </Held>
  );
}
export const Files = ({ files, path, owner, posted }: { files: readonly MoodleFile[]; path: string; owner: string; posted?: number }) => (
  <div className="moodle-card">{files.map((file, i) => <FileRow key={i} file={file} path={path} owner={owner} posted={posted} />)}</div>
);

/** Opens a page from another, but from one alone that nothing lies over. */
export function useOpen() {
  const { push } = useNav();
  const { isTop } = usePlace();
  return isTop ? push : () => {};
}
