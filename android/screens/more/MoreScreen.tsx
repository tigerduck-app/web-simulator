import { useLayoutEffect, useRef, useState } from 'react';
import { FEATURES, MORE, type Feature } from '../../lib/features';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { icon, Icon } from '../../ui/Icon';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SOFT_HYPHEN, Text } from '../../ui/Text';

/** The More tab (MoreScreen.kt): every page the app has, in cards of one size, that of the longest name. */
export function MoreScreen() {
  const { t } = useLocale();
  const page = useRef<HTMLElement>(null);
  const [height, setHeight] = useState<number>();
  useLayoutEffect(() => {
    const names = [...page.current!.querySelectorAll<HTMLElement>('.feature > .text')];
    setHeight(Math.max(...names.map((name) => parseFloat(getComputedStyle(name).height))));
  }, [t]);
  return (
    <TabPage ref={page} title={t('feature_more')} className="more" actions={<Pressable className="icon-button plain" aria-label={t('feature_settings')}><Icon name={icon('Settings')} size={28} /></Pressable>}>
      {MORE.map(({ title, features }) => (
        <section key={title} style={{ '--name': height && `${height}px` } as React.CSSProperties}>
          <Text of="title-medium" className="section-title">{t(title)}</Text>
          <div className="grid">{features.map((feature) => <Card key={feature} feature={feature} />)}</div>
        </section>
      ))}
    </TabPage>
  );
}

function Card({ feature }: { feature: Feature }) {
  const { t } = useLocale();
  const { push } = useNav();
  const name = t(FEATURES[feature].name);
  return (
    <Pressable className="feature" aria-label={name} onClick={feature === 'announcements' || feature === 'score' || feature === 'evaluation' || feature === 'informationSystem' || feature === 'emptyClassroom' ? undefined : () => push(feature)}>
      <Icon name={FEATURES[feature].icon} size={32} />
      <Text of="title-large-semibold">{name.replace('Announcements', `Announce${SOFT_HYPHEN}ments`)}</Text>
    </Pressable>
  );
}
