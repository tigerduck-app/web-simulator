import { useRef, useState } from 'react';
import pass from '../../demo/pass.json';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { useSession } from '../../lib/session';
import { useNow } from '../../lib/time';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SignInCard } from '../../ui/SignInCard';
import { Text } from '../../ui/Text';
import { OWN_NAME } from '../classtable/table';
import { useHome } from '../home/state';

/** The library (LibraryScreen.kt): the pass that opens its gate, or the way to sign in for one. */
export function LibraryScreen() {
  const { t } = useLocale();
  const { push } = useNav();
  const { library, setLibrary } = useSession();
  const { switches, turn } = useHome();
  const [hasMenu, setMenu] = useState(false);
  const [isLeaving, setLeaving] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  return (
    <TabPage
      title={t('feature_library')} className="library"
      actions={library ? <>
        <Pressable ref={more} className="icon-button" aria-label={t('action_more_actions')} aria-expanded={hasMenu} onClick={() => setMenu(true)}><Icon name={icon('MoreVert')} /></Pressable>
        <Menu
          isOpen={hasMenu} from={more} onClose={() => setMenu(false)}
          sections={[
            [{ label: t('settings_library_flip_to_show_qr'), checked: switches.flipToPass, onSelect: () => turn('flipToPass') }],
            [{ label: t('action_settings'), icon: icon('Settings'), onSelect: () => push('settings/library') }],
            [{ label: t('settings_library_sign_out'), icon: icon('automirrored/filled/Logout'), isRisky: true, onSelect: () => setLeaving(true) }],
          ]}
        />
      </> : null}
    >
      {library ? <Pass /> : (
        <SignInCard
          title={t('library_sign_in_prompt_title')} note={t('library_sign_in_prompt_hint')} labels={{ account: t('library_sign_in_username'), password: t('library_sign_in_password') }}
          account={OWN_NAME} button={t('library_sign_in_button')} onSignIn={() => setLibrary(true)}
        />
      )}
      <Dialog
        isOpen={isLeaving} title={t('settings_library_sign_out')} dismiss={t('action_cancel')} onDismiss={() => setLeaving(false)}
        confirm={{ label: t('action_sign_out'), isRisky: true, onConfirm: () => { setLeaving(false); setLibrary(false); } }}
      />
    </TabPage>
  );
}

/** Where a square begins, in the pixels of the reference device: the app makes a picture of 512 pixels and has each of them fall on whole ones here. */
const edge = (square: number) => Math.ceil(((24 + 16 * square) * 996) / 512 - 0.5);
/** One shape of all the dark squares. */
const SQUARES = pass.modules.flatMap((row, y) => [...row.matchAll(/1+/g)].map((run) => `M${edge(run.index)} ${edge(y)}H${edge(run.index + run[0].length)}V${edge(y + 1)}H${edge(run.index)}z`)).join('');
/** The code lasts for so many seconds. A new one of the demo account is the same. */
const LASTS = 30;

function Pass() {
  const { t } = useLocale();
  const now = useNow(1000);
  const since = useRef(now);
  const left = LASTS - (Math.max(0, Math.floor((now - since.current) / 1000)) % LASTS);
  return (
    <section className="pass">
      <div className="pass-title"><Text of="title-medium">{t('library_virtual_pass_title')}</Text><Text of="body-large">|</Text><Text of="title-medium">{OWN_NAME}</Text></div>
      <svg className="pass-code" role="img" aria-label={t('library_qr_content_description')} viewBox="0 0 996 996">
        <rect width="996" height="996" fill="#fff" />
        <path d={SQUARES} />
      </svg>
      <div className="pass-left">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" strokeWidth="2.5" aria-hidden="true">
          <circle cx="9" cy="9" r="9" className="pass-ring" />
          <circle cx="9" cy="9" r="9" className="pass-ring left" pathLength={LASTS} strokeDasharray={`${left} ${LASTS}`} transform="rotate(-90 9 9)" />
        </svg>
        <Text of="label-small">{t('library_qr_refresh_in_seconds', left)}</Text>
      </div>
    </section>
  );
}
