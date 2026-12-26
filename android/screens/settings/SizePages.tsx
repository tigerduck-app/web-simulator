import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { usePrefs } from '../../lib/prefs';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Card, Gap, LinkRow, Note, Title, useFlash } from '../../ui/settings';
import { Pressable } from '../../ui/Pressable';
import { Slider } from '../../ui/Slider';
import { Text } from '../../ui/Text';

/** How large all can be, and the letters (DisplayScale). */
const UI = [0.75, 0.8, 0.85, 0.9, 0.95, 1, 1.1, 1.2, 1.3];
const TEXT = [0.8, 0.85, 0.9, 0.95, 1, 1.1, 1.2, 1.3, 1.5];
const PLAIN = { appUi: 1, appText: 1, widgetUi: 1, widgetText: 1 };
const NAME = { least: 0.8, step: 0.05, count: 17 };
const sizeAt = (place: number) => +(NAME.least + place * NAME.step).toFixed(2);
export const nameSize = (size: number) => `${size.toFixed(2)}×`;
const percent = (share: number) => `${Math.round(share * 100)}%`;

/** How large the app is drawn (DisplaySizeSettingsScreen.kt). The simulator keeps its own size: only the sample on the page follows. */
export function DisplayPage() {
  const { t } = useLocale();
  const { push } = useNav();
  const { prefs: { sizes, courseNameSize }, set } = usePrefs();
  const size = (name: keyof typeof PLAIN, label: string, steps: readonly number[], section: string) => (
    <SizeRow label={label} section={section} value={sizes[name]} steps={steps} onChange={(value) => set({ sizes: { ...sizes, [name]: value } })} />
  );
  const isPlain = Object.values(sizes).every((value) => value === 1);
  const row = useFlash(t('settings_font_size_reset_button'));
  return (
    <PushedPage title={t('settings_display_size_title')}>
      <div className="settings">
        <Title>{t('settings_font_size_preview_section')}</Title>
        <Card>
          <div className="size-sample" style={{ zoom: sizes.appUi, '--letters': sizes.appText } as React.CSSProperties}>
            <Text of="label-medium" className="accent-words">{t('widget_next_class')}</Text>
            <Text of="title-medium">{t('settings_font_size_preview_course_name')}</Text>
            <Text of="body-small" className="faint">08:10–09:00</Text>
            <hr />
            <div><Text of="body-medium">{t('settings_font_size_preview_course_name_alt_1')}</Text><span aria-checked="true"><i className="switch" /></span></div>
          </div>
        </Card>
        <Title>{t('settings_display_size_app_section')}</Title>
        <Card>{size('appUi', t('settings_display_size_ui'), UI, t('settings_display_size_app_section'))}{size('appText', t('settings_display_size_text'), TEXT, t('settings_display_size_app_section'))}</Card>
        <Title>{t('settings_display_size_widget_section')}</Title>
        <Card>{size('widgetUi', t('settings_display_size_ui'), UI, t('settings_display_size_widget_section'))}{size('widgetText', t('settings_display_size_text'), TEXT, t('settings_display_size_widget_section'))}</Card>
        <Title>{t('feature_class_table')}</Title>
        <Card><LinkRow label={t('settings_font_size_title')} value={nameSize(courseNameSize)} onOpen={() => push('settings/course-size')} /></Card>
        <Note>{t('settings_font_size_summary')}</Note>
        <Gap high={16} />
        <Card><Pressable ref={row as React.RefObject<HTMLButtonElement>} className="reset-row" disabled={isPlain} onClick={() => set({ sizes: PLAIN })}><Text of="body-medium">{t('settings_font_size_reset_button')}</Text></Pressable></Card>
      </div>
    </PushedPage>
  );
}

function SizeRow({ label, section, value, steps, onChange }: { label: string; section: string; value: number; steps: readonly number[]; onChange: (value: number) => void }) {
  const row = useFlash(label, section);
  return (
    <div ref={row as React.RefObject<HTMLDivElement>} className="slider-row size">
      <div><Text of="body-medium">{label}</Text><Text of="body-small" className="faint">{percent(value)}</Text></div>
      <div><Icon name={icon('outlined/ZoomOut')} size={18} /><Slider label={label} told={percent(value)} value={steps.indexOf(value)} count={steps.length} onChange={(place) => onChange(steps[place])} /><Icon name={icon('outlined/ZoomIn')} size={24} /></div>
    </div>
  );
}

/** How large the class table writes a course's name (CourseNameSizeSettingsScreen.kt). */
export function CourseSizePage() {
  const { t } = useLocale();
  const { prefs: { courseNameSize }, set } = usePrefs();
  // The class table hears of it once the finger lifts.
  const [shown, setShown] = useState(courseNameSize);
  const commit = (size: number) => {
    setShown(size);
    set({ courseNameSize: size });
  };
  const at = Math.round((shown - NAME.least) / NAME.step);
  const row = useFlash(t('settings_font_size_reset_button'));
  const names = [t('settings_font_size_preview_course_name'), t('settings_font_size_preview_course_name_alt_1'), t('settings_font_size_preview_course_name_alt_2')];
  return (
    <PushedPage title={t('settings_font_size_title')}>
      <div className="settings">
        <Title>{t('settings_font_size_preview_section')}</Title>
        <Card>
          <div className="name-sample" style={{ '--size': shown } as React.CSSProperties}>
            {names.map((name, i) => <div key={i} style={{ '--tint': ['var(--primary)', '#34c759', '#ff9500'][i] } as React.CSSProperties}><span className="text">{name}</span></div>)}
          </div>
        </Card>
        <Note>{t('settings_font_size_preview_footer')}</Note>
        <Title>{t('settings_font_size_picker_section')}</Title>
        <Card>
          <div className="name-size">
            <div><Text of="label-small-regular">A</Text><Slider label={t('settings_font_size_title')} told={nameSize(shown)} value={at} count={NAME.count} onChange={(place) => setShown(sizeAt(place))} onDone={(place) => set({ courseNameSize: sizeAt(place) })} /><Text of="title-large-semibold">A</Text></div>
            <Text of="body-medium" className="faint">{nameSize(shown)}</Text>
            <Pressable ref={row as React.RefObject<HTMLButtonElement>} className="reset-row" disabled={shown === 1} onClick={() => commit(1)}><Text of="body-medium">{t('settings_font_size_reset_button')}</Text></Pressable>
          </div>
        </Card>
      </div>
    </PushedPage>
  );
}
