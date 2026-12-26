import { useEffect, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { usePlace } from '../../lib/nav';
import { MINUTE_MS, monthDay, useNow, yearOf } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { bulletinsOf, useBulletins } from './bulletins';

/** One bulletin (AnnouncementDetailScreen.kt), read from then on. Its body is not on the phone, and the demo account asks nobody for it: Retry fails as at first. */
export function BulletinPage() {
  const { t } = useLocale();
  const { of: id = '' } = usePlace();
  const { markRead } = useBulletins();
  const now = useNow(MINUTE_MS);
  useEffect(() => markRead([id]), [id]);
  const { title, org, summary, tags, at } = bulletinsOf(now).find((one) => one.id === id)!;
  const day = [yearOf(at), ...monthDay(at).split('/').map((part) => part.padStart(2, '0'))].join('-');
  return (
    <PushedPage title="">
      <article className="bulletin">
        <div className="bulletin-line"><Text of="label-medium">{org}</Text><Text of="label-small" className="message-faint">{day}</Text></div>
        <Text of="headline-small-semibold" className="lines">{title}</Text>
        <div className="bulletin-failed"><Text of="body-medium" className="message-faint">{t('bulletin_body_load_failed')}</Text><Pressable className="text-button"><Text of="label-large">{t('action_retry')}</Text></Pressable></div>
        <Text of="body-large" className="lines">{summary}</Text>
        {tags.length ? <><hr /><div className="profile-tags">{tags.map((tag, i) => <span key={i} className="tag"><Text of="label-small">{`#${tag}`}</Text></span>)}</div></> : null}
      </article>
    </PushedPage>
  );
}

/** The push settings (SubscriptionSettingsScreen.kt). The server keeps both the switch and the rules, and refuses the demo account: the rules, and so their editor, never come. */
export function BulletinSettings() {
  const { t } = useLocale();
  const [hasFailed, setFailed] = useState(false);
  return (
    <PushedPage title={t('bulletin_notifications_title')}>
      <div className="push-settings">
        <Text of="title-small" className="message-faint">{t('bulletin_push_settings_header')}</Text>
        <div className="push-card">
          <div>
            <Text of="title-small">{t('bulletin_push_status_label')}</Text>
            <Paragraph of="body-small" className="faint">{t('bulletin_push_enable_description')}</Paragraph>
            {hasFailed ? <Paragraph of="body-small" className="urgent">{t('settings_server_push_update_failed')}</Paragraph> : null}
          </div>
          <Pressable className="switch-button" role="switch" aria-checked={true} aria-label={t('bulletin_push_status_label')} onClick={() => setFailed(true)}><i className="switch" /></Pressable>
        </div>
        <Paragraph of="body-small" className="message-faint">{t('bulletin_push_footer')}</Paragraph>
        <div className="push-card">
          <i className="push-dot" />
          <div><Text of="title-small">{t('permission_notifications_name')}</Text><Paragraph of="body-small" className="push-note">{t('permission_notifications_description')}</Paragraph></div>
          <span className="good" role="img" aria-label={t('permission_granted')}><Icon name={icon('Check')} /></span>
        </div>
        <Text of="title-small" className="message-faint">{t('bulletin_rules_header')}</Text>
        <div className="push-failed"><Text of="body-large">{t('bulletin_rules_load_failed')}</Text><Pressable className="text-button"><Text of="label-large">{t('action_retry')}</Text></Pressable></div>
      </div>
    </PushedPage>
  );
}
