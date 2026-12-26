import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useMoodleSite, useTextLink } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { icon, Icon } from '../../ui/Icon';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Rich } from '../../ui/Rich';
import { SearchList } from '../../ui/SearchList';
import { Text } from '../../ui/Text';
import { placeIn, sectionsOf, siteOf, SUMMARY, type MaterialRow } from './moodle';
import { ArticlePage, FileRow, Held, MoodlePage, useCourse } from './parts';

/** A course's materials, by the sections of its page in Moodle (MoodleMaterialsScreen). */
export function FilesPage() {
  const { t, locale } = useLocale();
  const { courseNo, course } = useCourse();
  const [query, setQuery] = useState('');
  const sections = sectionsOf(course, locale, query);
  return (
    <MoodlePage title={t('course_detail_files_label')} path={`/course/view.php?id=${course.moodleId}`}>
      <SearchList query={query} onQuery={setQuery} hasNone={!sections.length} className="sections">
        {sections.map(({ id, name, rows }) => (
          <section key={id}>
            {name ? <Text of="label-large" className="section-name two-lines faint">{name}</Text> : null}
            <div className="moodle-card">{rows.map((row) => <Row key={`${row.kind}-${row.id}-${row.kind === 'file' ? row.file.name : ''}`} row={row} place={placeIn(courseNo, id, row.id)} />)}</div>
          </section>
        ))}
      </SearchList>
    </MoodlePage>
  );
}

function Row({ row, place }: { row: MaterialRow; place: string }) {
  const { t } = useLocale();
  const openLink = useTextLink();
  const openSite = useMoodleSite();
  if (row.kind === 'file') return <FileRow file={row.file} path={`/mod/${row.inFolder ? 'folder' : 'resource'}/view.php?id=${row.id}`} title={row.name} owner={`m${row.id}`} isInFolder={row.inFolder} />;
  if (row.kind === 'text') return <TextRow row={row} place={place} />;
  if (row.kind === 'folder') return (
    <div className="moodle-row folder">
      <span className="moodle-mark faint"><Icon name={icon('Folder')} /></span>
      <span className="moodle-words"><Text of="title-small" className="two-lines faint">{row.name}</Text></span>
      <span className="moodle-end"><Text of="body-small" className="faint">{String(row.files)}</Text></span>
    </div>
  );
  return (
    <Held className="moodle-row" label={row.name} state={siteOf(row.url)} onClick={() => openLink({ href: row.url })} items={[
      { label: t('school_mail_attachment_share'), icon: icon('outlined/Share'), onSelect: () => {} },
      { label: t('action_open_in_moodle'), icon: icon('automirrored/filled/OpenInNew'), onSelect: () => openSite(`/mod/url/view.php?id=${row.id}`) },
    ]}>
      <span className="moodle-mark" style={{ color: '#30b0c7' }}><Icon name={icon('outlined/Link')} /></span>
      <span className="moodle-words"><Text of="body-large" className="two-lines">{row.name}</Text><Text of="body-small" className="cut">{siteOf(row.url)}</Text></span>
      <span className="moodle-end"><Icon name={icon('NorthEast')} size={16} /></span>
    </Held>
  );
}

/** A label or a section's own words, two lines of them (MoodleTextRow). One that is cut, or has more than words in it, opens a page. */
function TextRow({ row: { words, image }, place }: { row: MaterialRow & { kind: 'text' }; place: string }) {
  const { t } = useLocale();
  const { push } = useNav();
  const [isCut, setCut] = useState(false);
  const opens = isCut || !!image;
  const shown = <Paragraph of="body-medium" className="faint" most={2} onCut={setCut}>{words || `[${t('moodle_materials_image_label')}]`}</Paragraph>;
  if (!opens) return <div className="moodle-row wordy">{shown}</div>;
  return <Pressable className="moodle-row wordy" aria-label={words || t('moodle_materials_image_label')} onClick={() => push('course/text', place)}>{shown}<Icon name={icon('ChevronRight')} className="settings-chevron" /></Pressable>;
}

/** All the words of a label or a section (MoodlePageTextScreen). */
export function TextPage() {
  const { locale } = useLocale();
  const { course, ids: [sectionId, id] } = useCourse();
  const openLink = useTextLink();
  const section = sectionsOf(course, locale).find((one) => one.id === sectionId)!;
  const row = section.rows.find((one): one is MaterialRow & { kind: 'text' } => one.kind === 'text' && one.id === (id || SUMMARY))!;
  return (
    <ArticlePage path={`/course/view.php?id=${course.moodleId}#section-${sectionId}`}>
      {section.name ? <Text of="headline-small-semibold" className="lines">{section.name}</Text> : null}
      <hr />
      <Rich html={row.html} image={row.image?.body ? <img src={pictures[row.image.body]} alt="" /> : undefined} onLink={openLink} />
    </ArticlePage>
  );
}
/** What the demo's own words show: the one picture among its files. */
const pictures = Object.fromEntries(Object.entries(import.meta.glob<string>('../../../demo/files/*.png', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]));
