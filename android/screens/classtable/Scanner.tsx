import './sharing.css';
import { useRef, useState } from 'react';
import { useBack } from '../../lib/back';
import { useLocale } from '../../lib/i18n';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Layer } from '../../ui/layers';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { isOwnCode } from './shareCode';
import { useTables } from './state';
import { OWN_NAME, TERMS } from './table';

type Told = 'own' | 'demo' | 'invalid';

/** Takes a class table from somebody's code (ClassTableImportHost.kt), as on a phone that lets the app have no camera. A link can be written instead. */
export function Scanner({ isOpen, onClose, onShare }: { isOpen: boolean; onClose: () => void; onShare: () => void }) {
  const { t } = useLocale();
  const { own } = useTables();
  const [isTyping, setTyping] = useState(false);
  const [link, setLink] = useState('');
  const [told, setTold] = useState<Told>('invalid');
  const [isTold, setIsTold] = useState(false);
  const start = useRef<HTMLButtonElement>(null);
  useBack(isOpen, onClose);
  if (!isOpen) return null;
  const read = () => {
    const words = link.trim();
    setTyping(false);
    setTold(isOwnCode(words, OWN_NAME, own, [TERMS[0].replace('-', '')]) ? 'own' : /\/penpal\//i.test(words) ? 'demo' : 'invalid');
    setIsTold(true);
  };
  const messages: Record<Told, [title: string, message?: string]> = {
    own: [t('class_table_import_failed'), t('class_table_import_own_code_message')], demo: [t('pen_pal_unavailable_demo')], invalid: [t('class_table_import_failed'), t('class_table_import_invalid_message')],
  };
  return (
    <Layer className="scanner">
      <header className="top-bar">
        <Pressable className="icon-button" aria-label={t('class_table_share')} onClick={onShare}><Icon name={icon('QrCode')} /></Pressable>
        <Text of="title-large" className="page-title">{t('action_scan')}</Text>
        <Pressable ref={start} className="icon-button" aria-label={t('action_close')} onClick={onClose}><Icon name={icon('Close')} /></Pressable>
      </header>
      <main><Text of="title-medium" className="lines">{t('class_table_import_camera_denied')}</Text><Pressable className="fill-button tonal"><span><Text of="label-large">{t('action_go_to_settings')}</Text></span></Pressable></main>
      <footer>
        <Pressable className="source" aria-label={t('class_table_import_choose_photo')}><Icon name={icon('outlined/PhotoLibrary')} /></Pressable>
        <Pressable className="source" aria-label={t('class_table_import_enter_link')} onClick={() => { setLink(''); setTyping(true); }}><Icon name={icon('outlined/Keyboard')} /></Pressable>
      </footer>
      <Dialog isOpen={isTyping} title={t('class_table_import_enter_link')} confirm={{ label: t('action_import'), isOff: !link.trim(), onConfirm: read }} dismiss={t('action_cancel')} onDismiss={() => setTyping(false)}>
        <TextField label="" name={t('class_table_import_link_placeholder')} hint={t('class_table_import_link_placeholder')} value={link} onChange={setLink} />
      </Dialog>
      <Dialog isOpen={isTold} title={messages[told][0]} message={messages[told][1]} confirm={{ label: t('action_got_it'), onConfirm: () => setIsTold(false) }} onDismiss={() => setIsTold(false)} />
    </Layer>
  );
}
