import { useEffect, useRef, useState } from 'react';
import { useSwallowNextClick } from '../../lib/gesture';
import { k, useLocale } from '../../lib/i18n';
import { useMouseScroll } from '../../lib/mouseScroll';
import { useSettings, type MuteRule } from '../../lib/settings';
import { BarButton, EditorCancel } from '../../ui/bar';
import { TextField } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { List, pickerMenu, Row, Section } from '../../ui/list';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { FIELDS, OPERATORS } from './NotificationPages';
import { SettingsPage } from './parts';

/** Sunday first, as in the Clock app's Repeat list. */
export const QUIET_DAYS = [
  k('weekday_sun_caption'), k('weekday_mon_caption'), k('weekday_tue_caption'), k('weekday_wed_caption'), k('weekday_thu_caption'), k('weekday_fri_caption'), k('weekday_sat_caption'),
] as const;

export function QuietDaysPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const { days } = settings.quietHours;
  // The last day stays on: quiet hours on no day would quiet nothing.
  const toggle = (day: number) => set('quietHours', {
    ...settings.quietHours,
    days: !days.includes(day) ? [...days, day] : days.length > 1 ? days.filter((other) => other !== day) : days,
  });
  return (
    <SettingsPage title={t('school_mail_quiet_hours_days')} back={t('school_mail_settings_notifications')}>
      <Section>
        {QUIET_DAYS.map((key, day) => (
          <Row key={key} title={t(key)} selected={days.includes(day)} trailing={days.includes(day) ? <Icon name={sf('checkmark', 'semibold')} size={17} style={{ color: 'var(--accent)' }} /> : null} onClick={() => toggle(day)} />
        ))}
      </Section>
    </SettingsPage>
  );
}

export const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** A compact DatePicker for a time of day, named by iOS: its time opens iOS's two wheels in a popover. */
export function TimeRow({ label, minutes, disabled, onChange }: { label: string; minutes: number; disabled?: boolean; onChange: (minutes: number) => void }) {
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const swallow = useSwallowNextClick();
  useEffect(() => {
    if (!open) return;
    // The tap that closes it does nothing else.
    const outside = (event: PointerEvent) => {
      if (box.current?.contains(event.target as Node)) return;
      swallow(event);
      setOpen(false);
    };
    addEventListener('pointerdown', outside, true);
    return () => removeEventListener('pointerdown', outside, true);
  }, [open, swallow]);
  return (
    <Row title={label} disabled={disabled} className="settings-time-row" trailing={
      <div ref={box} className="settings-time">
        <Pressable className="settings-time-button digits" aria-label={locale === 'zh' ? '時間選擇器' : 'Time Picker'} aria-description={clock(minutes)} aria-expanded={open} disabled={disabled} onClick={() => setOpen((now) => !now)}>{clock(minutes)}</Pressable>
        {open ? (
          <div className="settings-wheels menu glass" data-no-sheet-drag="" role="group" aria-label={label}>
            <i className="settings-wheel-mark" />
            <Wheel count={24} value={Math.floor(minutes / 60)} onChange={(hour) => onChange(hour * 60 + (minutes % 60))} />
            <Wheel count={60} value={minutes % 60} onChange={(minute) => onChange(Math.floor(minutes / 60) * 60 + minute)} />
          </div>
        ) : null}
      </div>
    } />
  );
}

const PITCH = 32;
/** The wheel goes round: it holds its numbers this many times and rests in the middle one. */
const ROUNDS = 9;

/** One wheel of a UIPickerView, which the browser's own scroll turns. */
function Wheel({ count, value, onChange }: { count: number; value: number; onChange: (value: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  useEffect(() => {
    box.current!.scrollTop = (Math.floor(ROUNDS / 2) * count + value) * PITCH;
    // Only where it opens: from then on the wheel leads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useMouseScroll(box, 'y', PITCH);
  return (
    <div
      ref={box}
      className="settings-wheel digits"
      role="slider"
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={value}
      onScroll={(event) => {
        const wheel = event.currentTarget;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          const at = Math.round(wheel.scrollTop / PITCH);
          const away = Math.floor(at / count) - Math.floor(ROUNDS / 2);
          if (away) wheel.scrollTop -= away * count * PITCH;
          if (at % count !== value) onChange(at % count);
        }, 80);
      }}
      onKeyDown={(event) => {
        const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!by) return;
        event.preventDefault();
        event.currentTarget.scrollBy({ top: by * PITCH, behavior: 'smooth' });
      }}
    >
      {Array.from({ length: count * ROUNDS }, (_, i) => <span key={i} data-chosen={i % count === value ? '' : undefined}>{String(i % count).padStart(2, '0')}</span>)}
    </div>
  );
}

export function MuteRuleSheet({ rule, onSave }: { rule?: MuteRule; onSave: (rule: MuteRule) => void }) {
  const { t } = useLocale();
  const sheet = useSheet()!;
  const { menu } = useOverlays();
  const [draft, setDraft] = useState<MuteRule>(rule ?? { id: Date.now(), field: 'from', op: 'contains', value: '' });
  const edited = { ...draft, value: draft.value.trim() };
  const [opened] = useState(draft);
  const changed = edited.field !== opened.field || edited.op !== opened.op || edited.value !== opened.value;
  const picker = <K extends 'field' | 'op'>(key: K, names: Record<MuteRule[K], string>) => (
    <Pressable
      className="list-picked settings-rule-picker"
      aria-label={t(names[draft[key] as MuteRule[K]])}
      aria-haspopup="menu"
      onClick={(event) => menu(event.currentTarget, pickerMenu((Object.keys(names) as MuteRule[K][]).map((value) => ({ value, label: t(names[value]) })), draft[key], (value) => setDraft((now) => ({ ...now, [key]: value }))), 'picker')}
    >
      <LinesSpan>{t(names[draft[key] as MuteRule[K]])}</LinesSpan><Icon name={sf('chevron.up.chevron.down', 'regular', 'small')} size={17} />
    </Pressable>
  );
  return (
    <Page
      title={t(rule ? k('school_mail_filter_edit') : k('school_mail_filter_add'))}
      heading="center"
      leading={<EditorCancel changed={changed} close={sheet.dismiss} />}
      trailing={
        <BarButton
          label={t(rule ? k('action_done') : k('action_add'))}
          strong
          disabled={!edited.value || (rule !== undefined && !changed)}
          onClick={() => {
            onSave(edited);
            sheet.dismiss();
          }}
        />
      }
    >
      <List>
        <Section>
          <Row><span className="settings-rule-pickers">{picker('field', FIELDS)}{picker('op', OPERATORS)}</span></Row>
          <Row><TextField value={draft.value} onChange={(value) => setDraft((now) => ({ ...now, value }))} placeholder={t(FIELDS[draft.field])} aria-label={t(FIELDS[draft.field])} /></Row>
        </Section>
      </List>
    </Page>
  );
}
