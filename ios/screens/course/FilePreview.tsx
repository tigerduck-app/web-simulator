import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { HEADLINE, setLine } from '../../ui/Lines';
import { BarButton, BarButtons } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { cellsOf } from './csv';
import { kindOf, type FileKind } from './moodle';

const SCREEN = 402;
/** How much larger iOS draws a file of this width: PDFKit leaves 4 pt beside a page, and a sheet is a web page of 980 px. */
const zoomOf = (kind: FileKind, width: number) => SCREEN / (kind === 'pdf' ? width + 8 : kind === 'spreadsheet' ? 980 : width);

/** WebKit draws the whole page of a sheet smaller, its lines between the pixels too; `zoom` would move them. What it leaves of the room goes. */
const shrink = (table: HTMLTableElement | null) => {
  if (!table) return;
  const scale = zoomOf('spreadsheet', 0);
  Object.assign(table.style, { transform: `scale(${scale})`, marginBottom: `${(scale - 1) * table.offsetHeight}px`, marginRight: `${(scale - 1) * table.offsetWidth}px` });
};

/** What iOS does by itself with a file, which stops here. */
const system = () => {};

/** Apple's Quick Look, in which the app shows a document. Its words are iOS's, not the app's. `source`: what a file of text or a CSV holds. */
export default function FilePreview({ name, src, source }: { name: string; src: string; source?: string }) {
  const { locale } = useLocale();
  const sheet = useSheet()!;
  const [zoom, setZoom] = useState<number>();
  const say = (zh: string, en: string) => (locale === 'zh' ? zh : en);
  const title = name.replace(/\.[^.]+$/, '');
  const kind = kindOf(name);
  const tools = kind === 'pdf' || kind === 'text';
  const share = <BarButton label={say('分享', 'Share')} icon={sf('square.and.arrow.up', 'medium', 'large')} onClick={system} />;
  return (
    <Page
      title={title}
      heading="none"
      className={`preview preview-${{ pdf: 'pdf', presentation: 'office preview-presentation', spreadsheet: 'office preview-spreadsheet', image: 'picture', archive: 'picture', text: 'text', other: 'picture' }[kind]}`}
      leading={<>
        <BarButton label={say('關閉', 'close')} icon={sf('xmark', 'medium', 'large')} onClick={sheet.dismiss} />
        <div className="preview-title"><Pressable aria-label={say(`${title}, 「動作」選單`, `${title}, Actions Menu`)} onClick={system}>
          <span className="one-line">{setLine(title, HEADLINE)}</span>
          <span className="preview-more"><Icon name={sf('chevron.down', 'bold')} size={9} /></span>
        </Pressable></div>
      </>}
      trailing={tools ? undefined : share}
      overlay={tools ? <>
        {kind === 'pdf' ? (
          <Pressable press="glass" className="preview-pages glass" aria-label={say('頁面標籤', 'Page Label')} onClick={system}>
            <Icon name={sf('sidebar.squares.left', 'regular')} size={17} />{say('1/1', '1 of 1')}
          </Pressable>
        ) : null}
        <div className="bottom-bar preview-tools">
          <BarButtons
            items={[
              ...(kind === 'pdf' ? [{ label: say('標示', 'Markup'), icon: sf('pencil.tip.crop.circle', 'medium', 'large'), onClick: system }] : []),
              { label: say('搜尋', 'Search'), icon: sf('magnifyingglass', 'medium', 'large'), onClick: system },
            ]}
          />
          {share}
        </div>
      </> : null}
    >
      {source === undefined ? (
        <div className="preview-page" data-loaded={zoom ? '' : undefined} style={{ zoom }}>
          <img src={src} alt={name} draggable={false} onLoad={({ currentTarget }) => setZoom(zoomOf(kind, currentTarget.naturalWidth))} />
        </div>
      ) : kind === 'text' ? (
        <div className="preview-plain">
          {source.replace(/\r?\n$/, '').split(/\r?\n/).map((line, index) => <div key={index}>{line ? <span role="textbox" aria-readonly="true" aria-label={line}>{line}</span> : <br />}</div>)}
        </div>
      ) : (
        <div className="preview-page" data-loaded="">
          <table ref={shrink}><tbody>{cellsOf(source).map((row, y) => <tr key={y}>{row.map((cell, x) => <td key={x}>{cell}</td>)}</tr>)}</tbody></table>
        </div>
      )}
    </Page>
  );
}
