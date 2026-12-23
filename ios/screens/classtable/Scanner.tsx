import { useLocale } from '../../lib/i18n';
import { Icon, sf } from '../../ui/Icon';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { BarButton } from '../../ui/bar';
import { isOwnCode } from './shareCode';
import { OWN_ID, termsUntil, useOwnCourses } from './tables';
import './classtable.css';

const PAIRING = /^(https?:\/\/)?share\.tigerduck\.app\/penpal\/.+/i;
const PACKED = /^(https?:\/\/)?share\.tigerduck\.app\/classtable\/1[0-9a-z]+$/i;

/**
 * The app's scanner, which takes someone's class table from their code. The simulator asks for no
 * camera and opens no photos, which are iOS's own. A link ends as in the demo account, which looks up
 * no courses.
 */
export function Scanner({ onShare }: { onShare: () => void }) {
  const { t } = useLocale();
  const { alert } = useOverlays();
  const sheet = useSheet();
  const courses = useOwnCourses();
  const say = (title: string, message?: string) => alert({ title, message, buttons: [{ label: t('action_confirm'), role: 'cancel' }] });
  const read = (text: string) => {
    const link = text.trim();
    if (PAIRING.test(link)) say(t('pen_pal_unavailable_demo'));
    else if (isOwnCode(link, OWN_ID, courses, termsUntil(Date.now()).map((term) => `${term.year}${term.semester}`))) say(t('class_table_import_failed'), t('class_table_import_own_code_message'));
    else if (PACKED.test(link)) say(t('class_table_import_lookup_failed'));
    else say(t('class_table_import_failed'), t('class_table_import_invalid_message'));
  };
  return (
    <Page
      title={t('action_scan')}
      heading="center"
      className="scanner"
      leading={<BarButton label={t('class_table_share')} icon={sf('qrcode', 'medium', 'large')} onClick={() => { sheet?.dismiss(); onShare(); }} />}
      trailing={<BarButton label={t('action_close')} icon={sf('xmark', 'medium', 'large')} onClick={() => sheet?.dismiss()} />}
      overlay={
        <div className="scanner-sources">
          <Pressable press="glass" className="glass" aria-label={t('class_table_import_choose_photo')}><Icon name={sf('photo.on.rectangle')} size={20} /></Pressable>
          <Pressable
            press="glass" className="glass" aria-label={t('class_table_import_enter_link')}
            onClick={() => alert({
              title: t('class_table_import_enter_link'),
              field: { placeholder: t('class_table_import_link_placeholder'), link: true },
              buttons: [{ label: t('action_cancel'), role: 'cancel' }, { label: t('action_import'), needsText: true, onSelect: read }],
            })}
          >
            <Icon name={sf('keyboard')} size={20} />
          </Pressable>
        </div>
      }
    >
      {null}
    </Page>
  );
}
