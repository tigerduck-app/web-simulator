import { useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { Icon, sf } from '../../ui/Icon';
import { han } from '../../ui/Lines';
import { LoginFields } from '../../ui/LoginFields';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useBrowser } from '../browser/Browser';

/** What stands for the school password the app already has. */
const KEPT = '············';

/** The app's MailLoginCard, filled in with the school account. */
export function MailLogin({ embedded }: { embedded?: boolean }) {
  const { t } = useLocale();
  const { set } = useSettings();
  const open = useBrowser();
  return (
    <Page title={t('feature_school_mail')} hidesBack={embedded}>
      <div className="login-card card">
        <Icon name={sf('envelope.fill')} size={36} />
        <h2 className="title-2 bold lines">{han(t('school_mail_sign_in_prompt_title'))}</h2>
        <LoginFields kept={KEPT} prompt={t('sign_in_password')} action={t('action_sign_in')} onSignIn={() => set('mailSignedIn', true)}>
          <p className="caption secondary lines">{t('school_mail_sign_in_note')}</p>
        </LoginFields>
        <Pressable className="login-link caption" onClick={() => open('https://mail.ntust.edu.tw')}>{t('school_mail_forgot_password')}</Pressable>
      </div>
    </Page>
  );
}
