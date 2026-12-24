import { useRef, type ReactNode } from 'react';
import { useLocale } from '../../lib/i18n';
import { BackButton, BarButton } from '../../ui/bar';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { List, Row, useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { useArrival } from './jump';
import './settings.css';

/** SwiftUI's `searchable`: a field under the bar, which takes the bar's place while someone searches. */
export interface Search {
  field: ReactNode;
  shown: boolean;
  active: boolean;
}

/** A settings page with iOS's bar: a round back button named after the page below, or Done at a sheet's first page. */
export function SettingsPage({ title, back, onOffset, search, children }: { title: string; back?: string; onOffset?: (offset: number) => void; search?: Search; children: ReactNode }) {
  const { t } = useLocale();
  const nav = useNav();
  const sheet = useSheet();
  const content = useRef<HTMLDivElement>(null);
  useArrival(content);
  return (
    <Page
      title={title}
      heading="center"
      onOffset={onOffset}
      className={search?.active ? 'settings-searching' : undefined}
      overlay={search ? <div className="settings-search" inert={!search.shown}>{search.field}</div> : null}
      leading={nav.depth > 0 ? <BackButton label={back ?? t('feature_settings')} onClick={nav.pop} /> : null}
      trailing={sheet && nav.depth === 0 ? <BarButton label={t('action_done')} strong onClick={sheet.dismiss} /> : null}
    >
      <div ref={content} className="settings-page"><List>{children}</List></div>
    </Page>
  );
}

/** What stands at the end of a row that leaves the app. */
export const Out = ({ name = sf('arrow.up.right.square') }: { name?: Symbol }) => <Icon className="settings-out" name={name} size={12} />;

/** A row that opens a web page outside the app, which nothing in the simulator does. */
export function LinkRow({ title, label, subtitle, symbol, badge, arrow }: { title: ReactNode; label?: string; subtitle?: string; symbol?: Symbol; badge?: string; arrow?: Symbol }) {
  const joined = useJoined();
  return (
    <Row
      role={symbol && 'link'}
      title={badge ? <span className="settings-badged">{title}<b className="caption-2">{badge}</b></span> : title}
      label={label ?? (badge && joined(title, badge, subtitle))}
      subtitle={subtitle}
      icon={symbol}
      tint="accent"
      trailing={symbol ? null : <Out name={arrow} />}
      onClick={() => {}}
    />
  );
}
