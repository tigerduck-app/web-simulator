import { useEffect, useRef, useState } from 'react';
import { accentColor, accentFill, hex, readable, tintFill, type Accent } from '../../lib/accent';
import { k, useLocale } from '../../lib/i18n';
import { useLatest } from '../../lib/latest';
import { useSettings } from '../../lib/settings';
import { ColorWell, RemoveBadge, ReorderHandle } from '../../ui/controls';
import { BarButton } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { List, Row, Section, ToggleRow } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useReorder } from '../../lib/reorder';
import { SettingsPage } from './parts';

export const COLORS = [
  [k('color_name_blue'), 0x007aff], [k('color_name_purple'), 0xaf52de], [k('color_name_pink'), 0xff2d55], [k('color_name_red'), 0xff3b30],
  [k('color_name_orange'), 0xff9500], [k('color_name_green'), 0x34c759], [k('color_name_cyan'), 0x5ac8fa],
] as const;
const PRESETS: readonly number[] = COLORS.map(([, rgb]) => rgb);
const MOST_STOPS = 5;

const STYLES = [
  ['linear', k('settings_accent_gradient_style_linear')], ['radial', k('settings_accent_gradient_style_radial')],
  ['angular', k('settings_accent_gradient_style_angular')], ['mesh', k('settings_accent_gradient_style_mesh')],
] as const;
const DIRECTIONS = [
  k('settings_accent_gradient_direction_left_to_right'), k('settings_accent_gradient_direction_top_left_to_bottom_right'),
  k('settings_accent_gradient_direction_top_to_bottom'), k('settings_accent_gradient_direction_top_right_to_bottom_left'),
  k('settings_accent_gradient_direction_right_to_left'), k('settings_accent_gradient_direction_bottom_right_to_top_left'),
  k('settings_accent_gradient_direction_bottom_to_top'), k('settings_accent_gradient_direction_bottom_left_to_top_right'),
];

export function AccentUsagePage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  return (
    <SettingsPage title={t('settings_accent_gradient_usage')}>
      <Section>
        <ToggleRow label={t('settings_accent_gradient_on_widgets')} on={settings.accentOnWidgets} onChange={(on) => set('accentOnWidgets', on)} />
        <ToggleRow label={t('settings_accent_gradient_on_live_activities')} on={settings.accentOnLiveActivities} onChange={(on) => set('accentOnLiveActivities', on)} />
      </Section>
    </SettingsPage>
  );
}

interface Stop {
  id: number;
  rgb: number;
}

export function AccentEditor() {
  const { t } = useLocale();
  const sheet = useSheet()!;
  const { settings, set } = useSettings();
  const [opening] = useState(settings.accent);
  const nextId = useRef(opening.stops.length);
  const [look, setLook] = useState({ style: opening.style, direction: opening.direction });
  const [stops, setStops] = useState<Stop[]>(() => opening.stops.map((rgb, id) => ({ id, rgb })));
  const gradient = stops.length > 1;
  // A new colour is moved until it reads on the cards; one that was already in use stays.
  const draft: Accent = { ...look, stops: stops.map(({ rgb }) => (opening.stops.includes(rgb) ? rgb : readable(rgb))) };
  // The browser's own color panel reports every step of a drag, so the app takes a change once it rests, or the sheet closes.
  const drawn = JSON.stringify(draft);
  const saved = useRef(drawn);
  const apply = useLatest(() => {
    if (saved.current === drawn) return;
    saved.current = drawn;
    set('accent', draft);
  });
  useEffect(() => {
    const timer = setTimeout(() => apply.current(), 300);
    return () => clearTimeout(timer);
  }, [apply, drawn]);
  useEffect(() => () => apply.current(), [apply]);

  const { list, row, handle } = useReorder((id, y, rows) => setStops((all) => {
    const moved = all.find((stop) => `${stop.id}` === id)!;
    const others = all.filter((stop) => stop !== moved);
    const before = rows.findIndex(({ middle }) => y < middle);
    others.splice(before < 0 ? others.length : before, 0, moved);
    return others.every((stop, i) => stop === all[i]) ? all : others;
  }));

  return (
    <Page
      title={t('settings_accent_gradient_custom')}
      heading="center"
      leading={<BarButton label={t('action_close')} onClick={sheet.dismiss} />}
    >
      <List>
        <Section>
          <div className="list-row accent-preview" aria-hidden="true" style={{ ['--accent' as string]: accentColor(draft.stops[0]) }}>
            <i className="accent-sample" style={{ background: accentFill(draft, 330 / 96) }} />
            <div>
              <Icon name={sf('chart.bar.fill')} size={28} style={{ background: tintFill(draft, 1.35) }} />
              <span className="accent-circle" style={{ background: tintFill(draft) }}><Icon name={sf('square.and.pencil')} size={20} /></span>
              <span className="accent-capsule"><Icon name={sf('house.fill')} size={20} /></span>
              <span className="switch" data-on=""><span className="switch-track" /><span className="switch-thumb accent-thumb" /></span>
            </div>
          </div>
        </Section>
        {gradient ? (
          <Section>
            <Row>
              <span className="accent-choices">
                {STYLES.map(([style, name]) => (
                  <Pressable key={style} press="fade" className="accent-choice" aria-label={t(name)} aria-pressed={look.style === style} style={{ background: accentFill({ ...draft, style }) }} onClick={() => setLook((now) => ({ ...now, style }))} />
                ))}
              </span>
            </Row>
            {look.style === 'linear' ? (
              <Row>
                <span className="accent-choices accent-directions">
                  {DIRECTIONS.map((name, direction) => (
                    <Pressable key={name} press="fade" className="accent-choice" aria-label={t(name)} aria-pressed={look.direction === direction} style={{ background: accentFill({ ...draft, direction }) }} onClick={() => setLook((now) => ({ ...now, direction }))}>
                      <Icon name={sf('arrow.right', 'bold')} size={13} style={{ rotate: `${direction * 45}deg` }} />
                    </Pressable>
                  ))}
                </span>
              </Row>
            ) : null}
          </Section>
        ) : null}
        <Section>
          <div ref={list}>
            {stops.map((stop, index) => {
              const name = t('a11y_accent_gradient_stop', index + 1);
              const removing = [t('action_remove'), name].join(', ');
              const code = hex(stop.rgb).toUpperCase();
              return (
                <div key={stop.id} className="list-row accent-stop" data-gradient={gradient ? '' : undefined} {...row(`${stop.id}`)}>
                  {gradient ? (
                    <RemoveBadge aria-label={removing} onClick={() => setStops((all) => all.filter((other) => other !== stop))} />
                  ) : null}
                  <ColorWell label={name} color={hex(stop.rgb)} onPick={(color) => {
                    const rgb = parseInt(color.slice(1), 16);
                    setStops((all) => all.map((other) => (other.id === stop.id ? { ...other, rgb } : other)));
                  }} />
                  <span className="digits" aria-hidden="true">{code}</span>
                  <ReorderHandle of={gradient ? removing : name} {...handle(`${stop.id}`)} />
                </div>
              );
            })}
          </div>
          {stops.length < MOST_STOPS ? (
            <Row
              className="accent-add"
              label={t('action_add')}
              onClick={() => setStops((all) => [...all, { id: nextId.current++, rgb: PRESETS.find((rgb) => all.every((stop) => stop.rgb !== rgb)) ?? all[all.length - 1].rgb }])}
            >
              <span className="on-disc accent-plus"><Icon name={sf('plus.circle.fill')} size={28} /></span><span>{t('action_add')}</span>
            </Row>
          ) : null}
        </Section>
      </List>
    </Page>
  );
}
