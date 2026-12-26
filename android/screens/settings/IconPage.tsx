import christmas from '../../icons/launcher/christmas.webp';
import naihu from '../../icons/launcher/naihu.webp';
import tigerduck from '../../icons/launcher/tigerduck.webp';
import { k, useLocale } from '../../lib/i18n';
import { usePrefs, type Prefs } from '../../lib/prefs';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Card, useFlash } from '../../ui/settings';
import { Text } from '../../ui/Text';

export const ICONS: readonly [id: Prefs['icon'], name: string, picture: string][] = [
  ['default', k('settings_app_icon_default'), naihu], ['tigerduck', k('app_icon_name_tigerduck'), tigerduck], ['naihu', k('app_icon_name_naihu'), naihu], ['christmas', k('app_icon_name_tigerduck_christmas'), christmas],
];

/** The app's icon on the phone's home screen (AppIconScreen.kt), which the simulator has none of. */
export function IconPage() {
  const { t } = useLocale();
  return (
    <PushedPage title={t('settings_app_icon')}>
      <div className="settings"><Card><div className="app-icons" role="radiogroup">{ICONS.map(([id, name, picture]) => <Cell key={id} id={id} name={t(name)} picture={picture} />)}</div></Card></div>
    </PushedPage>
  );
}

function Cell({ id, name, picture }: { id: Prefs['icon']; name: string; picture: string }) {
  const { prefs, set } = usePrefs();
  const isChosen = prefs.icon === id;
  const row = useFlash(name);
  return (
    <Pressable ref={row as React.RefObject<HTMLButtonElement>} className="app-icon" role="radio" aria-checked={isChosen} onClick={() => set({ icon: id })}>
      <span><img src={picture} width="72" height="72" alt="" />{isChosen ? <Icon name={icon('CheckCircle')} /> : null}</span>
      <Text of={isChosen ? 'body-medium-semibold' : 'body-medium-regular'} className="cut">{name}</Text>
    </Pressable>
  );
}
