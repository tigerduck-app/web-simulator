import { useState, type FormEvent, type ReactNode } from 'react';
import { useLocale } from '../lib/i18n';
import { icon, Icon } from './Icon';
import { Paragraph } from './Paragraph';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextField } from './TextField';

/** A card that asks for an account and a password (LoginPromptCard, SchoolMailLoginCard). Any will do: nothing is checked, kept or sent. */
export function SignInCard({ title, note, labels, account: first, password: kept = '', button, onSignIn, children }: {
  title: string; note: string; labels: { account: string; password: string }; account: string; password?: string; button: string; onSignIn: () => void; children?: ReactNode;
}) {
  const { t } = useLocale();
  const [account, setAccount] = useState(first);
  const [password, setPassword] = useState(kept);
  const [isShown, setShown] = useState(false);
  const canSignIn = account.trim() !== '' && password.trim() !== '';
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (canSignIn) onSignIn();
  };
  const clear = (onClear: () => void) => <Pressable className="icon-button" aria-label={t('action_clear_text')} onClick={onClear}><Icon name={icon('Cancel')} /></Pressable>;
  return (
    <form className="sign-in" onSubmit={submit}>
      <Text of="title-medium-bold" className="sign-in-title">{title}</Text>
      <Paragraph of="body-small" className="sign-in-note">{note}</Paragraph>
      <TextField look="plain" label={labels.account} value={account} onChange={(value) => setAccount(value.replace(/\s/g, ''))}>{account ? clear(() => setAccount('')) : null}</TextField>
      <TextField label={labels.password} value={password} isSecret={!isShown} onChange={setPassword}>
        {password ? clear(() => setPassword('')) : null}
        <Pressable className="icon-button" disabled={!password} aria-label={isShown ? t('password_hide') : t('password_show')} onClick={() => setShown(!isShown)}><Icon name={isShown ? icon('Visibility') : icon('VisibilityOff')} /></Pressable>
      </TextField>
      <Pressable type="submit" className="wide-button filled" disabled={!canSignIn}><span><Text of="label-large">{button}</Text></span></Pressable>
      {children}
    </form>
  );
}
