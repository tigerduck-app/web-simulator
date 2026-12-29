import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { BarButton, BarButtons } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { kindOf, type FileKind } from './moodle';

const SCREEN = 402;
/** How much larger iOS draws a file of this width: PDFKit leaves 4 pt beside a page, and a sheet is a web page of 980 px. */
const zoomOf = (kind: FileKind, width: number) => SCREEN / (kind === 'pdf' ? width + 8 : kind === 'spreadsheet' ? 980 : width);

/** What iOS does by itself with a file, which stops here. */
const system = () => {};

/** Apple's Quick Look, in which the app shows a document. Its words are iOS's, not the app's. */
export default function FilePreview({ name, src }: { name: string; src: string }) {
  const { locale } = useLocale();
  const sheet = useSheet()!;
  const [zoom, setZoom] = useState<number>();
  const say = (zh: string, en: string) => (locale === 'zh' ? zh : en);
  const title = name.replace(/\.[^.]+$/, '');
  const kind = kindOf(name);
  const share = <BarButton label={say('分享', 'Share')} icon={sf('square.and.arrow.up', 'medium', 'large')} onClick={system} />;
  return (
    <Page
      title={title}
      heading="none"
      className={`preview preview-${{ pdf: 'pdf', presentation: 'office preview-presentation', spreadsheet: 'office preview-spreadsheet', archive: 'picture', other: 'picture' }[kind]}`}
      leading={<>
        <BarButton label={say('關閉', 'close')} icon={sf('xmark', 'medium', 'large')} onClick={sheet.dismiss} />
        <div className="preview-title"><Pressable aria-label={say(`${title}, 「動作」選單`, `${title}, Actions Menu`)} onClick={system}>
          <span className="one-line">{title}</span>
          <span className="preview-more"><Icon name={sf('chevron.down', 'bold')} size={9} /></span>
        </Pressable></div>
      </>}
      trailing={kind === 'pdf' ? undefined : share}
      overlay={kind === 'pdf' ? <>
        <Pressable press="glass" className="preview-pages glass" aria-label={say('頁面標籤', 'Page Label')} onClick={system}>
          <Icon name={sf('sidebar.squares.left', 'regular')} size={17} />{say('1/1', '1 of 1')}
        </Pressable>
        <div className="preview-tools">
          <BarButtons
            items={[
              { label: say('標示', 'Markup'), icon: sf('pencil.tip.crop.circle', 'medium', 'large'), onClick: system },
              { label: say('搜尋', 'Search'), icon: sf('magnifyingglass', 'medium', 'large'), onClick: system },
            ]}
          />
          {share}
        </div>
      </> : null}
    >
      <div className="preview-page" data-loaded={zoom ? '' : undefined} style={{ zoom }}>
        <img src={src} alt={name} draggable={false} onLoad={({ currentTarget }) => setZoom(zoomOf(kind, currentTarget.naturalWidth))} />
      </div>
    </Page>
  );
}
