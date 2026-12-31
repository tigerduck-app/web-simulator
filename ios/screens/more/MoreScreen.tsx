import { useContext } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { TabRoute } from '../../lib/tabRoute';
import { FEATURES, type Feature } from '../../features';
import { GlassCircle, SectionHeader } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import './more.css';

const CATEGORIES: { title: string; features: Feature[] }[] = [
  { title: k('more_section_pages'), features: ['home', 'classTable', 'calendar', 'schoolMail'] },
  { title: k('feature_category_academic'), features: ['gpa', 'courseEvaluation', 'informationSystem'] },
  { title: k('feature_category_library'), features: ['library'] },
  { title: k('feature_category_life'), features: ['announcements', 'emptyClassroom', 'penPals'] },
];

export function MoreScreen() {
  const { t } = useLocale();
  const nav = useNav();
  const showTab = useContext(TabRoute);
  return (
    <Page
      title={t('feature_more')}
      trailing={<GlassCircle wide icon={FEATURES.settings.icon} size={15} color="var(--label)" label={t('feature_settings')} onClick={() => nav.push(FEATURES.settings.page())} />}
    >
      <div className="more">
        {CATEGORIES.map((category) => (
          <section key={category.title}>
            <SectionHeader title={t(category.title)} />
            <div className="more-grid">
              {category.features.map((id) => (
                <Pressable key={id} press="card" className="more-card card" onClick={() => showTab(id) || nav.push(FEATURES[id].page(true))}>
                  <span className="more-icon"><Icon name={FEATURES[id].icon} size={22} /></span>
                  <LinesSpan className="headline">{t(FEATURES[id].title)}</LinesSpan>
                </Pressable>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Page>
  );
}
