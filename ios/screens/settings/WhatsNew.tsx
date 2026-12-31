import about from '../../../demo/about.json';
import { useLocale } from '../../lib/i18n';
import { iconSize, StackedIcon, sf } from '../../ui/Icon';
import { han, LinesSpan } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';

/** The app's WhatsNewFlowView with the summary of its release. */
export function WhatsNew() {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const sheet = useSheet()!;
  const { title, items } = about.whatsNew[locale];
  return (
    <Page title={title} heading="none" className="news" overlay={<Pressable press="fade" className="news-go semibold" onClick={sheet.dismiss}>{t('whats_new_continue')}</Pressable>}>
      <h1 className="large-title bold news-title">{han(title)}</h1>
      <div className="news-items">
        {items.map((item, index) => {
          // npm run icons draws the symbols that about.json names.
          const symbol = sf(item.symbol, 'regular', 'layers');
          const odd = Math.floor(iconSize(symbol, 30)[0] * 3) % 2 === 1;
          return <div key={item.title} role="group" aria-label={joined(item.title, item.body)} style={{ animationDelay: `${0.1 + index * 0.07}s` }}>
            <span className="news-icon" data-odd={odd ? '' : undefined}><StackedIcon name={symbol} size={30} /></span>
            <span className="news-texts"><span className="headline">{han(item.title)}</span><LinesSpan className="subheadline settings-second">{item.body}</LinesSpan></span>
          </div>;
        })}
      </div>
    </Page>
  );
}
