import { useEffect, useRef, useState } from 'react';
import { demo } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { whileSeen } from '../../lib/seen';
import { useSettings } from '../../lib/settings';
import { useSignOut } from '../../lib/signOut';
import { prefersReducedMotion } from '../../lib/springs';
import { HeaderMenu, PrimaryButton } from '../../ui/controls';
import { PasswordField, TextField } from '../../ui/fields';
import { sf, StackedIcon } from '../../ui/Icon';
import { han } from '../../ui/Lines';
import type { MenuSection } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import './library.css';

/** The app's LibraryView: the pass that opens the library's gate. */
export function LibraryScreen({ embedded }: { embedded?: boolean }) {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const signedIn = settings.librarySignedIn;
  const signOut = useSignOut();
  // The app offers to turn the phone over for the pass where there is a motion sensor, and its
  // library settings hold nothing else, so this phone has neither.
  const sections: MenuSection[] = signedIn ? [{ items: [{ label: t('settings_library_sign_out'), icon: sf('rectangle.portrait.and.arrow.right'), destructive: true, onSelect: () => signOut(t('settings_library_sign_out'), () => set('librarySignedIn', false)) }] }] : [];
  return (
    <Page title={t('feature_library')} bar="edge" hidesBack={embedded} trailing={sections.length ? <HeaderMenu sections={sections} /> : null}>
      {signedIn ? <Pass /> : <LoginForm onSignIn={() => set('librarySignedIn', true)} />}
    </Page>
  );
}

const CYCLE = 30;

function Pass() {
  const { t } = useLocale();
  return (
    <div className="pass card">
      <div className="pass-head headline">
        <span>{t('library_virtual_pass_title')}</span>
        <span className="pass-bar">|</span>
        <span className="pass-user">{demo.studentId}</span>
      </div>
      <Code label={t('library_qr_content_description')} />
      <Countdown />
    </div>
  );
}

/** One path of all dark modules, so that the browser draws one shape. */
function Code({ label }: { label: string }) {
  const rows = demo.libraryQr?.modules ?? [];
  const path = rows.flatMap((row, y) => [...row.matchAll(/1+/g)].map((run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`)).join('');
  return (
    <svg className="pass-code" role="img" aria-label={label} viewBox={`-1 -1 ${rows.length + 2} ${rows.length + 2}`} shapeRendering="crispEdges">
      <rect x="-1" y="-1" width="100%" height="100%" fill="#fff" />
      <path d={path} />
    </svg>
  );
}

/** The app asks for a new code every 30 seconds. The demo account's is always the same one. */
function Countdown() {
  const { t } = useLocale();
  const row = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(CYCLE);
  useEffect(() => whileSeen(() => {
    const timer = setInterval(() => {
      // Nothing is drawn while another tab or page covers the pass.
      if (row.current!.checkVisibility({ visibilityProperty: true })) setLeft((now) => (now > 1 ? now - 1 : CYCLE));
    }, 1000);
    return () => clearInterval(timer);
  }), []);
  return (
    <div ref={row} className="pass-countdown caption">
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="9" />
        <circle
          cx="9"
          cy="9"
          r="9"
          pathLength="1"
          strokeDasharray="1 1"
          strokeDashoffset={1 - left / CYCLE}
          transform="rotate(-90 9 9)"
          data-moves={left < CYCLE && !prefersReducedMotion() ? '' : undefined}
        />
      </svg>
      <span>{t('library_qr_refresh_in_seconds', left)}</span>
    </div>
  );
}

/** The app's LibraryLoginForm. Any password signs in: nothing is checked and nothing is sent. */
function LoginForm({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useLocale();
  const [id, setId] = useState(demo.studentId);
  const [password, setPassword] = useState('');
  const next = useRef<HTMLInputElement>(null);
  const submit = () => {
    if (id && password) onSignIn();
  };
  return (
    <div className="login-card card">
      <StackedIcon name={sf('qrcode')} size={56} />
      <h2 className="library-prompt title-2 bold lines">{han(t('library_sign_in_qr_prompt'))}</h2>
      <p className="caption secondary lines">{t('library_password_hint')}</p>
      <div className="login-fields">
        <div className="login-field">
          <TextField value={id} onChange={setId} placeholder={t('sign_in_student_id')} autoCapitalize="characters" enterKeyHint="next" keepsFocus onSubmit={() => next.current?.focus()} />
        </div>
        <div className="login-field">
          <PasswordField ref={next} value={password} onChange={setPassword} placeholder={t('library_sign_in_password')} enterKeyHint="go" onSubmit={submit} />
        </div>
      </div>
      <PrimaryButton title={t('library_sign_in_action')} disabled={!id || !password} onClick={submit} />
    </div>
  );
}
