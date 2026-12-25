import { useOverlays } from '../ui/overlays';
import { useLocale } from './i18n';

/** The app's SignOutQuestion: every account asks before it signs out. */
export function useSignOut(): (title: string, signOut?: () => void, message?: string) => void {
  const { t } = useLocale();
  const { alert } = useOverlays();
  return (title, signOut, message) => alert({
    title,
    message,
    buttons: [{ label: t('action_sign_out'), role: 'destructive', onSelect: signOut }, { label: t('action_cancel'), role: 'cancel' }],
  });
}
