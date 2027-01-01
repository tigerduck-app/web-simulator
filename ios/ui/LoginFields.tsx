import { useRef, useState, type ReactNode } from 'react';
import { demo } from '../lib/demo';
import { useLocale } from '../lib/i18n';
import { PrimaryButton } from './controls';
import { PasswordField, TextField } from './fields';

/** The fields and the button of a sign-in card, with `children` between them. `kept` is the password that is there already. Any password signs in: nothing is checked. */
export function LoginFields({ kept = '', prompt, action, onSignIn, children }: { kept?: string; prompt: string; action: string; onSignIn: () => void; children?: ReactNode }) {
  const { t } = useLocale();
  const [id, setId] = useState(demo.studentId);
  const [password, setPassword] = useState(kept);
  const next = useRef<HTMLInputElement>(null);
  const submit = () => {
    if (id && password) onSignIn();
  };
  return (
    <>
      <div className="login-fields">
        <div className="login-field">
          <TextField value={id} onChange={setId} placeholder={t('sign_in_student_id')} autoCapitalize="characters" enterKeyHint="next" keepsFocus onSubmit={() => next.current?.focus()} />
        </div>
        <div className="login-field">
          <PasswordField ref={next} value={password} onChange={setPassword} placeholder={prompt} enterKeyHint="go" onSubmit={submit} />
        </div>
      </div>
      {children}
      <PrimaryButton title={action} disabled={!id || !password} onClick={submit} />
    </>
  );
}
