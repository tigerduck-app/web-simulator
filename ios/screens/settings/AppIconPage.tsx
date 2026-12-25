import { k, useLocale } from '../../lib/i18n';
import { picturesLater } from '../../lib/background';
import { useSettings, type Settings } from '../../lib/settings';
import { Icon, sf } from '../../ui/Icon';
import { Row, Section } from '../../ui/list';
import { Pressable } from '../../ui/Pressable';
import { SettingsPage } from './parts';

type Choice = Settings['appIcon'];
/** The default is what the app ships as its icon, at the moment the Christmas one. */
export const ICONS: { id: Choice; name: string; picture: string }[] = [
  { id: 'default', name: k('settings_app_icon_default'), picture: 'TigerDuckChristmas' },
  { id: 'TigerDuck', name: k('app_icon_name_tigerduck'), picture: 'TigerDuck' },
  { id: 'Naihu', name: k('app_icon_name_naihu'), picture: 'Naihu' },
  { id: 'TigerDuckChristmas', name: k('app_icon_name_tigerduck_christmas'), picture: 'TigerDuckChristmas' },
];
const pictures = import.meta.glob('../../../demo/app-icons/*.avif', { eager: true, query: '?no-inline', import: 'default' }) as Record<string, string>;
picturesLater(Object.values(pictures));
const url = (name: string) => pictures[`../../../demo/app-icons/${name}.avif`];

/** The chosen icon, without its shape. */
export function AppIcon() {
  const { settings } = useSettings();
  const { picture } = ICONS.find(({ id }) => id === settings.appIcon)!;
  return <IconPicture picture={picture} />;
}

const IconPicture = ({ picture }: { picture: string }) => (
  <>
    <img className="only-light" src={url(picture)} alt="" draggable={false} />
    <img className="only-dark" src={url(`${picture}-dark`)} alt="" draggable={false} />
  </>
);

export function AppIconPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  return (
    <SettingsPage title={t('settings_app_icon')}>
      <Section>
        <Row>
          <span className="settings-icons">
            {ICONS.map(({ id, name, picture }) => {
              const on = settings.appIcon === id;
              return (
                <Pressable key={id} data-mark={t(name)} press="fade" aria-label={t(name)} aria-pressed={on} onClick={() => set('appIcon', id)}>
                  <span className="settings-icon" data-on={on ? '' : undefined}>
                    <IconPicture picture={picture} />
                    {on ? <Icon name={sf('checkmark.circle.fill')} size={24} /> : null}
                  </span>
                  <span className="subheadline one-line" style={{ fontWeight: on ? 600 : 400 }}>{t(name)}</span>
                </Pressable>
              );
            })}
          </span>
        </Row>
      </Section>
    </SettingsPage>
  );
}
