import { useEffect, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useLink } from '../../lib/link';
import { usePrefs } from '../../lib/prefs';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { OWN_NAME } from '../classtable/table';

/** Asks for one of the accounts (LoginSheet.kt). Any password will do: nothing is checked, kept or sent. */
export function LoginDialog({ account, isOpen, onClose, onSignIn }: { account: 'library' | 'mail'; isOpen: boolean; onClose: () => void; onSignIn: () => void }) {
  const { t } = useLocale();
  const { prefs: { standardKeyboard }, set } = usePrefs();
  const [name, setName] = useState(OWN_NAME);
  const [password, setPassword] = useState('');
  const [isShown, setShown] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    setName(OWN_NAME);
    setPassword(account === 'mail' ? 'demo-secret' : '');
    setShown(false);
  }, [isOpen]);
  const openLink = useLink();
  const isMail = account === 'mail';
  const canSignIn = name.trim() !== '' && password.trim() !== '';
  return (
    <Dialog isOpen={isOpen} look="login" title={isMail ? t('school_mail_account_title') : t('settings_account_library_system')} onDismiss={onClose}>
      <form className="login" onSubmit={(event) => { event.preventDefault(); if (canSignIn) onSignIn(); }}>
        <TextField look="plain" label={isMail ? t('sign_in_student_id') : t('library_sign_in_username')} value={name} onChange={(value) => setName(isMail ? value.replace(/\s/g, '').toUpperCase() : value.replace(/\s/g, ''))}>
          {name ? <Pressable className="icon-button" aria-label={t('action_clear_text')} onClick={() => setName('')}><Icon name={icon('Cancel')} /></Pressable> : null}
        </TextField>
        <TextField label={isMail ? t('sign_in_password') : t('library_sign_in_password')} value={password} isSecret={!isShown} onChange={setPassword}>
          {password ? <Pressable className="icon-button" aria-label={t('action_clear_text')} onClick={() => { setPassword(''); setShown(false); }}><Icon name={icon('Cancel')} /></Pressable> : null}
          <Pressable className="icon-button" disabled={!password} aria-label={isShown ? t('password_hide') : t('password_show')} onClick={() => setShown(!isShown)}><Icon name={isShown ? icon('Visibility') : icon('VisibilityOff')} /></Pressable>
        </TextField>
        <div className="login-note"><Icon name={icon('Info')} size={14} /><Paragraph of="label-small">{isMail ? t('school_mail_sign_in_note') : t('settings_library_account_subtitle')}</Paragraph></div>
        {isMail ? <Pressable type="button" className="text-button forgot-link" onClick={() => openLink('https://mail.ntust.edu.tw')}><Text of="label-medium">{t('school_mail_forgot_password')}</Text></Pressable> : null}
        <Pressable className="keyboard-chip" role="checkbox" aria-checked={standardKeyboard} onClick={() => set({ standardKeyboard: !standardKeyboard })}><span><Icon name={icon('Keyboard')} size={18} /><Text of="label-large">{t('account_id_use_standard_keyboard')}</Text></span></Pressable>
        <div className="login-buttons">
          <Pressable className="text-button" onClick={onClose}><Text of="label-large">{t('action_cancel')}</Text></Pressable>
          <Pressable type="submit" className="text-button" disabled={!canSignIn}><Text of="label-large">{t('action_sign_in')}</Text></Pressable>
        </div>
      </form>
    </Dialog>
  );
}
