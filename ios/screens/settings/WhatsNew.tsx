import about from '../../../demo/about.json';
import { useLocale } from '../../lib/i18n';
import { Icon, sf } from '../../ui/Icon';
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
      <h1 className="large-title bold news-title">{title.split(/(\p{Script=Han}+)/u).map((part, i) => (i % 2 ? <span key={i}>{part}</span> : part))}</h1>
      <div className="news-items">
        {items.map((item, index) => (
          <div key={item.title} role="group" aria-label={joined(item.title, item.body)} style={{ animationDelay: `${0.1 + index * 0.07}s` }}>
            {/* npm run icons draws the symbols that about.json names. */}
            <span className="news-icon"><Icon name={sf(item.symbol)} size={30} /></span>
            <span className="news-texts"><span className="headline">{item.title}</span><span className="subheadline settings-second lines">{item.body}</span></span>
          </div>
        ))}
      </div>
    </Page>
  );
}
