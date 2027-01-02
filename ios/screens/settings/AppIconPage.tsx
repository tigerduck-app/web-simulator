import { picturesLater } from '../../lib/background';
import { useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { Icon, sf } from '../../ui/Icon';
import { Row, Section } from '../../ui/list';
import { Pressable } from '../../ui/Pressable';
import { Shrunk } from '../../ui/Shrunk';
import { ICONS, MAIN_ICONS, OTHER_ICONS } from './appIcons';
import { SettingsPage } from './parts';

const pictures = import.meta.glob('../../../demo/app-icons/*.avif', { eager: true, query: '?no-inline', import: 'default' }) as Record<string, string>;
picturesLater(Object.values(pictures));
const url = (name: string): string | undefined => pictures[`../../../demo/app-icons/${name}.avif`];

/** The icon the app ships with, whichever is chosen, without its shape. */
export const PrimaryIcon = () => <IconPicture picture={ICONS[0].picture} />;

/** Few icons look different at night. */
function IconPicture({ picture }: { picture: string }) {
  const dark = url(`${picture}-dark`);
  return (
    <>
      <img className={dark && 'only-light'} src={url(picture)} alt="" draggable={false} />
      {dark ? <img className="only-dark" src={dark} alt="" draggable={false} /> : null}
    </>
  );
}

export function AppIconPage() {
  const { t } = useLocale();
  return (
    <SettingsPage title={t('settings_app_icon')}>
      <Section><Icons icons={MAIN_ICONS} /></Section>
      <Section header={t('settings_app_icon_section_other')}><Icons icons={OTHER_ICONS} /></Section>
    </SettingsPage>
  );
}

function Icons({ icons }: { icons: typeof ICONS }) {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  return (
    <Row>
      <span className="settings-icons">
        {icons.map(({ id, name, picture }) => {
          const on = settings.appIcon === id;
          return (
            <Pressable key={id} data-mark={t(name)} press="fade" aria-label={t(name)} aria-pressed={on} onClick={() => set('appIcon', id)}>
              <span className="settings-icon" data-on={on ? '' : undefined}>
                <span className="settings-icon-rim"><IconPicture picture={picture} /></span>
                {on ? <Icon name={sf('checkmark.circle.fill')} size={24} /> : null}
              </span>
              <span className="subheadline" style={{ fontWeight: on ? 'var(--semibold)' : 400 }}><Shrunk least={0.5} fits={on}>{t(name)}</Shrunk></span>
            </Pressable>
          );
        })}
      </span>
    </Row>
  );
}
