import { useRef, useState } from 'react';
import { demo } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { PasswordField, TextField } from '../../ui/fields';
import { sf, StackedIcon } from '../../ui/Icon';
import { han } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useBrowser } from '../browser/Browser';

/** What stands for the school password the app already has. Any password signs in: nothing is checked. */
const KEPT = '············';

/** The app's MailLoginCard, filled in with the school account. */
export function MailLogin({ embedded }: { embedded?: boolean }) {
  const { t } = useLocale();
  const { set } = useSettings();
  const open = useBrowser();
  const [id, setId] = useState(demo.studentId);
  const [password, setPassword] = useState(KEPT);
  const next = useRef<HTMLInputElement>(null);
  const submit = () => {
    if (id && password) set('mailSignedIn', true);
  };
  return (
    <Page title={t('feature_school_mail')} hidesBack={embedded}>
      <div className="login-card card">
        <StackedIcon name={sf('envelope.fill')} size={36} />
        <h2 className="title-2 bold lines">{han(t('school_mail_sign_in_prompt_title'))}</h2>
        <div className="login-fields">
          <div className="login-field">
            <TextField value={id} onChange={setId} placeholder={t('sign_in_student_id')} autoCapitalize="characters" enterKeyHint="next" keepsFocus onSubmit={() => next.current?.focus()} />
          </div>
          <div className="login-field">
            <PasswordField ref={next} value={password} onChange={setPassword} placeholder={t('sign_in_password')} enterKeyHint="go" onSubmit={submit} />
          </div>
        </div>
        <p className="caption secondary lines">{t('school_mail_sign_in_note')}</p>
        <Pressable press="glass" className="login-button glass glass-tinted semibold" disabled={!id || !password} onClick={submit}>{t('action_sign_in')}</Pressable>
        <Pressable className="login-link caption" onClick={() => open('https://mail.ntust.edu.tw')}>{t('school_mail_forgot_password')}</Pressable>
      </div>
    </Page>
  );
}
