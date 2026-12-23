import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { BarButton, BarButtons } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { bodyUrl } from './files';
import { kindOf } from './moodle';

const SCREEN = 402;
/** What PDFKit leaves beside a page, in the page's own points. */
const MARGIN = 4;

/** What iOS does by itself with a file, which stops here. */
const system = () => {};

/** Apple's Quick Look, in which the app shows a document. Its words are iOS's, not the app's. */
export default function FilePreview({ name, body }: { name: string; body: string }) {
  const { locale } = useLocale();
  const sheet = useSheet()!;
  const [zoom, setZoom] = useState<number>();
  const say = (zh: string, en: string) => (locale === 'zh' ? zh : en);
  const title = name.replace(/\.[^.]+$/, '');
  return (
    <Page
      title={title}
      heading="none"
      className="preview"
      leading={<>
        <BarButton label={say('關閉', 'Close')} icon={sf('xmark', 'medium', 'large')} onClick={sheet.dismiss} />
        <div className="preview-title"><Pressable aria-label={say(`${title}, 「動作」選單`, `${title}, Actions menu`)} onClick={system}>
          <span className="one-line">{title}</span>
          <span className="preview-more"><Icon name={sf('chevron.down', 'bold')} size={9} /></span>
        </Pressable></div>
      </>}
      overlay={<>
        {kindOf(name) === 'pdf' ? (
          <Pressable press="glass" className="preview-pages glass" aria-label={say('頁面標籤', 'Page Label')} onClick={system}>
            <Icon name={sf('sidebar.squares.left', 'regular')} size={17} />1/1
          </Pressable>
        ) : null}
        <div className="preview-tools">
          <BarButtons
            items={[
              { label: say('標示', 'Markup'), icon: sf('pencil.tip.crop.circle', 'medium', 'large'), onClick: system },
              { label: say('搜尋', 'Search'), icon: sf('magnifyingglass', 'medium', 'large'), onClick: system },
            ]}
          />
          <BarButton label={say('分享', 'Share')} icon={sf('square.and.arrow.up', 'medium', 'large')} onClick={system} />
        </div>
      </>}
    >
      <div className="preview-page" data-loaded={zoom ? '' : undefined} style={{ zoom }}>
        <img src={bodyUrl(body)} alt={name} draggable={false} onLoad={({ currentTarget }) => setZoom(SCREEN / (currentTarget.naturalWidth + 2 * MARGIN))} />
      </div>
    </Page>
  );
}
