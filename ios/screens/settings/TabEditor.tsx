import { useRef, useState } from 'react';
import { FEATURES, type Feature } from '../../features';
import { useArrange } from '../../lib/arrange';
import { useLocale } from '../../lib/i18n';
import { useLatest } from '../../lib/latest';
import { useListMotion } from '../../lib/listMotion';
import { useSettings } from '../../lib/settings';
import { onto } from '../../lib/slots';
import { RemoveBadge } from '../../ui/controls';
import { BarButton } from '../../ui/bar';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Shrunk } from '../../ui/Shrunk';
import { useArrival } from './jump';
import './settings.css';

export const DEFAULT_TABS: Feature[] = ['home', 'classTable', 'schoolMail', 'library'];
const MOST_TABS = 4;
const HOLD_MS = 150;
/** The app's AppFeature.pinnableFeatures. */
const PINNABLE: Feature[] = ['home', 'classTable', 'calendar', 'announcements', 'library', 'gpa', 'courseEvaluation', 'informationSystem', 'schoolMail', 'emptyClassroom', 'penPals'];
export const addable = (tabs: readonly Feature[]) => (tabs.length < MOST_TABS ? PINNABLE.filter((id) => !tabs.includes(id)) : []);

export function TabEditor() {
  const { t } = useLocale();
  const sheet = useSheet()!;
  const { settings, set } = useSettings();
  const [tabs, setTabs] = useState<Feature[]>(settings.tabs);
  const now = useLatest(tabs);
  const body = useRef<HTMLDivElement>(null);
  const still = useListMotion(body, tabs.join());
  const { area, item, handle, finish } = useArrange('row', tabs, (id, to, held) => {
    if (held) still();
    setTabs((all) => onto(all, id as Feature, to as Feature));
  }, HOLD_MS);
  useArrival(body);
  const change = (to: (all: Feature[]) => Feature[]) => {
    finish();
    setTabs(to);
  };

  const more = addable(tabs);
  return (
    <Page
      title={t('tab_editor_title')}
      heading="center"
      leading={<BarButton label={t('action_cancel')} onClick={sheet.dismiss} />}
      trailing={
        <BarButton
          label={t('tab_editor_apply_action')}
          strong
          onClick={() => {
            finish();
            // An empty bar is the first one again, as in the app.
            if (now.current.join() !== settings.tabs.join()) set('tabs', now.current.length ? now.current : DEFAULT_TABS);
            sheet.dismiss();
          }}
        />
      }
    >
      <div ref={body} className="tab-editor">
        <p className="caption settings-hint">{t('tab_editor_drag_reorder')}</p>
        <div ref={area} className="card tab-strip">
          {tabs.map((id) => (
            <div key={id} data-mark={t(FEATURES[id].title)} className="tab-preview" {...item(id)}>
              {/* The remove button lies beside it, not in it: Chrome gives a finger near a button to that one rather than to what it lies in. */}
              <div className="tab-handle" role="group" tabIndex={0} aria-label={t(FEATURES[id].title)} {...handle(id)}><TabIcon name={FEATURES[id].icon} size={20} /><Shrunk className="caption-2">{t(FEATURES[id].title)}</Shrunk></div>
              <RemoveBadge className="tab-remove" aria-label={t('action_remove')} onClick={() => change((all) => all.filter((other) => other !== id))} />
            </div>
          ))}
          <div data-item="more" className="tab-preview tab-preview-more"><div className="tab-handle"><TabIcon name={FEATURES.more.icon} size={20} /><Shrunk className="caption-2">{t(FEATURES.more.title)}</Shrunk></div></div>
        </div>
        {more.length ? <>
          <h2 data-item="title" className="headline tab-title">{t('tab_editor_section_available_tabs')}</h2>
          <div className="tab-grid">
            {more.map((id) => (
              <Pressable key={id} data-item={id} data-mark={t(FEATURES[id].title)} press="fade" className="card" onClick={() => change((all) => [...all, id])}>
                <TabIcon name={FEATURES[id].icon} size={17} />
                <span className="one-line">{t(FEATURES[id].title)}</span>
                <Icon name={sf('plus.circle.fill')} size={17} />
              </Pressable>
            ))}
          </div>
        </> : null}
        <Pressable data-item="reset" data-mark={t('tab_editor_reset_default')} press="fade" className="tab-reset" onClick={() => change(() => DEFAULT_TABS)}>{t('tab_editor_reset_default')}</Pressable>
      </div>
    </Page>
  );
}

const TabIcon = ({ name, size }: { name: Symbol; size: number }) => <span className="tab-icon"><Icon name={name} size={size} /></span>;
