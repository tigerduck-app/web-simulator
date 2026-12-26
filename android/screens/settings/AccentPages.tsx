import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { brush, DIRECTIONS, drawnAccent, MOST_STOPS, onAccent, PRESETS, solid, WALLPAPER, type Accent, type GradientStyle } from '../../lib/color';
import { track } from '../../lib/gesture';
import { k, useLocale } from '../../lib/i18n';
import { usePrefs } from '../../lib/prefs';
import { useTheme } from '../../lib/theme';
import { ColorPicker } from '../../ui/ColorPicker';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Card, Title, useFlash } from '../../ui/settings';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';

const NAMES = [k('color_name_blue'), k('color_name_purple'), k('color_name_pink'), k('color_name_red'), k('color_name_orange'), k('color_name_green'), k('color_name_cyan'), k('color_name_indigo')];
const HUES = 'conic-gradient(from 90deg, #FF3B30, #FF9500, #FFCC00, #34C759, #5AC8FA, #007AFF, #AF52DE, #FF3B30)';

/** What the accent is called and how it looks on the settings' own page. */
export function useAccentLook(): { name: string; look: string } {
  const { t } = useLocale();
  const { prefs: { accent, followsWallpaper } } = usePrefs();
  const isDark = useTheme() === 'dark';
  if (followsWallpaper) return { name: t('color_name_wallpaper'), look: `linear-gradient(to bottom right, ${WALLPAPER[isDark ? 'dark' : 'light'].join()})` };
  const preset = PRESETS.findIndex(([hex]) => hex === accent.stops[0]);
  return { name: accent.stops.length > 1 ? t('settings_accent_gradient_custom') : preset < 0 ? t('course_color_picker_custom_label') : t(NAMES[preset]), look: brush(accent, (hex) => drawnAccent(hex, isDark)) };
}

/** The app's accent (AccentColorScreen.kt): the wallpaper's, one of eight, or the student's own. */
export function AccentPage() {
  const { t } = useLocale();
  const { prefs: { accent, followsWallpaper }, set } = usePrefs();
  const isDark = useTheme() === 'dark';
  const [isEditing, setEditing] = useState(false);
  const pick = (accent: Accent) => set({ accent, followsWallpaper: false });
  const isSolid = !followsWallpaper && accent.stops.length === 1;
  const isOwn = !followsWallpaper && !(isSolid && PRESETS.some(([hex]) => hex === accent.stops[0]));
  const wallpaper = useFlash(t('color_name_wallpaper'));
  return (
    <PushedPage title={t('settings_accent_color')}>
      <div className="settings close">
        <Title>{t('color_name_wallpaper')}</Title>
        <Card>
          <Pressable ref={wallpaper as React.RefObject<HTMLButtonElement>} className="wallpaper-row" role="radio" aria-checked={followsWallpaper} onClick={() => set({ followsWallpaper: true })}>
            <span className="accent-swatch" role="img" aria-label={t('color_name_wallpaper')} style={{ background: `linear-gradient(to bottom right, ${WALLPAPER[isDark ? 'dark' : 'light'].join()})`, color: isDark ? '#292B60' : '#fff' }}>{followsWallpaper ? <Icon name={icon('Check')} size={20} /> : null}</span>
            <Text of="body-medium" className="faint lines">{t('settings_accent_wallpaper_description')}</Text>
          </Pressable>
        </Card>
        <Title>{t('color_picker_presets_note')}</Title>
        <Card>
          <div className="accents" role="radiogroup">
            {PRESETS.map(([light, dark], i) => <Swatch key={light} name={t(NAMES[i])} look={isDark ? dark : light} isChosen={isSolid && accent.stops[0] === light} onPick={() => pick(solid(light))} />)}
            <Swatch name={t('settings_accent_gradient_custom')} look={isOwn ? brush(accent, (hex) => (isDark || !PRESETS.some(([one]) => one === hex) ? drawnAccent(hex, isDark) : hex)) : HUES} ink={isOwn ? onAccent(accent.stops[0], isDark) : undefined} isChosen={isOwn} isOwn onPick={() => setEditing(true)} />
          </div>
        </Card>
      </div>
      <Sheet isOpen={isEditing} onClose={() => setEditing(false)} className="color-sheet">
        {isEditing ? <Editor first={accent} isDark={isDark} onCancel={() => setEditing(false)} onApply={(next) => { setEditing(false); pick(next); }} /> : null}
      </Sheet>
    </PushedPage>
  );
}

function Swatch({ name, look, ink = '#fff', isChosen, isOwn, onPick }: { name: string; look: string; ink?: string; isChosen: boolean; isOwn?: boolean; onPick: () => void }) {
  return <Pressable className="accent-swatch" role="radio" aria-checked={isChosen} aria-label={name} style={{ background: look, color: ink }} onClick={onPick}>{isChosen ? <Icon name={icon('Check')} size={20} /> : isOwn ? <Icon name={icon('Add')} size={20} /> : null}</Pressable>;
}

const STYLES: readonly [GradientStyle, string][] = [['linear', k('settings_accent_gradient_style_linear')], ['radial', k('settings_accent_gradient_style_radial')], ['angular', k('settings_accent_gradient_style_angular')], ['mesh', k('settings_accent_gradient_style_mesh')]];
const WAYS: Record<(typeof DIRECTIONS)[number], readonly [name: string, turn: number]> = {
  'to bottom': [k('settings_accent_gradient_direction_top_to_bottom'), 0], 'to right': [k('settings_accent_gradient_direction_left_to_right'), -90], 'to top right': [k('settings_accent_gradient_direction_bottom_left_to_top_right'), -135], 'to bottom right': [k('settings_accent_gradient_direction_top_left_to_bottom_right'), -45],
  'to top': [k('settings_accent_gradient_direction_bottom_to_top'), 180], 'to left': [k('settings_accent_gradient_direction_right_to_left'), 90], 'to bottom left': [k('settings_accent_gradient_direction_top_right_to_bottom_left'), 45], 'to top left': [k('settings_accent_gradient_direction_bottom_right_to_top_left'), 135],
};
const ROW = 48;

/** An accent of the student's own, of one color or of up to five (AccentGradientEditor). Nothing of it counts until it is applied. */
function Editor({ first, isDark, onCancel, onApply }: { first: Accent; isDark: boolean; onCancel: () => void; onApply: (accent: Accent) => void }) {
  const { t } = useLocale();
  const [accent, setAccent] = useState(first);
  const [at, setAt] = useState(0);
  /** Each color keeps its row on its way up and down. */
  const [ids, setIds] = useState<readonly number[]>(() => first.stops.map((_, i) => i));
  const { stops, style, direction } = accent;
  const drawn = (hex: string) => drawnAccent(hex, isDark);
  const has = (next: readonly string[]) => setAccent((all) => ({ ...all, stops: next }));
  const move = (from: number, to: number) => {
    setAccent((all) => {
      const next = [...all.stops];
      next.splice(to, 0, ...next.splice(from, 1));
      return { ...all, stops: next };
    });
    setIds((all) => {
      const next = [...all];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
    setAt((now) => (now === from ? to : from < now && now <= to ? now - 1 : to <= now && now < from ? now + 1 : now));
  };
  return (
    <div className="colors editor">
      <Text of="title-large-semibold">{t('settings_accent_gradient_custom')}</Text>
      <div className="editor-sample" style={{ background: brush(accent, drawn) }} />
      {stops.length > 1 ? <>
        <div className="editor-styles" role="radiogroup">{STYLES.map(([one, name]) => <button key={one} type="button" role="radio" aria-checked={one === style} aria-label={t(name)} style={{ background: brush({ ...accent, style: one }, drawn) }} onClick={() => setAccent({ ...accent, style: one })} />)}</div>
        {style === 'linear' ? <>
          <Text of="body-medium" className="editor-label">{t('settings_accent_gradient_direction')}</Text>
          <div className="editor-ways" role="radiogroup">{DIRECTIONS.map((one) => <button key={one} type="button" role="radio" aria-checked={one === direction} aria-label={t(WAYS[one][0])} style={{ background: brush({ ...accent, direction: one }, drawn), color: onAccent(stops[0], isDark) }} onClick={() => setAccent({ ...accent, direction: one })}><span style={{ rotate: `${WAYS[one][1]}deg` }}><Icon name={icon('South')} size={22} /></span></button>)}</div>
        </> : null}
      </> : null}
      <div className="stops">
        {stops.map((hex, i) => <Stop key={ids[i]} index={i} hex={hex} look={drawn(hex)} count={stops.length} isEdited={i === at} onEdit={() => setAt(i)} onMove={move} onRemove={() => { setIds(ids.filter((_, one) => one !== i)); has(stops.filter((_, one) => one !== i)); setAt((now) => (now > i ? now - 1 : Math.min(now, stops.length - 2))); }} />)}
        {stops.length < MOST_STOPS ? (
          <Pressable className="add-stop" onClick={() => { setIds([...ids, Math.max(...ids) + 1]); has([...stops, PRESETS.find(([hex]) => !stops.includes(hex))?.[0] ?? stops.at(-1)!]); setAt(stops.length); }}><Icon name={icon('AddCircle')} /><Text of="body-medium">{t('action_add')}</Text></Pressable>
        ) : null}
      </div>
      <ColorPicker color={stops[at]} onColor={(hex) => has(stops.map((one, i) => (i === at ? hex : one)))} />
      <div className="colors-buttons">
        <Pressable className="wide-button outlined" onClick={onCancel}><span><Text of="label-large">{t('action_cancel')}</Text></span></Pressable>
        <Pressable className="wide-button filled" onClick={() => onApply(accent)}><span><Text of="label-large">{t('color_picker_apply')}</Text></span></Pressable>
      </div>
    </div>
  );
}

const HOLD_MS = 400;
/** One color of the accent. Held by its handle it goes up and down among the others. */
function Stop({ index, hex, look, count, isEdited, onEdit, onMove, onRemove }: { index: number; hex: string; look: string; count: number; isEdited: boolean; onEdit: () => void; onMove: (from: number, to: number) => void; onRemove: () => void }) {
  const { t } = useLocale();
  const name = t('a11y_accent_gradient_stop', index + 1);
  const [lifted, setLifted] = useState<number>();
  const now = useRef({ index, count, onMove });
  now.current = { index, count, onMove };
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const lift = (event: PointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    event.stopPropagation();
    const { pointerId, clientX, clientY, timeStamp, currentTarget } = event;
    clearTimeout(timer.current);
    const over = new AbortController();
    for (const type of ['pointerup', 'pointercancel', 'pointermove'] as const) addEventListener(type, (at) => { if (type !== 'pointermove' || Math.hypot(at.clientX - clientX, at.clientY - clientY) > 8) { clearTimeout(timer.current); over.abort(); } }, { signal: over.signal });
    timer.current = window.setTimeout(() => {
      over.abort();
      let taken = 0;
      setLifted(0);
      track({ pointerId, clientX, clientY, timeStamp, currentTarget }, {
        isHeld: true,
        onMove: (_, dy) => {
          const { index: from, count, onMove } = now.current;
          const step = dy - taken > ROW / 2 && from < count - 1 ? 1 : dy - taken < -ROW / 2 && from > 0 ? -1 : 0;
          if (step) {
            onMove(from, from + step);
            taken += step * ROW;
          }
          setLifted(dy - taken);
        },
        onEnd: () => setLifted(undefined),
      });
    }, HOLD_MS);
  };
  return (
    <div className="stop" data-lifted={lifted === undefined ? undefined : ''} style={lifted === undefined ? undefined : { transform: `translateY(${lifted}px)` }}>
      {count > 1 ? <Pressable className="icon-button stop-remove" aria-label={`${t('action_remove')}, ${name}`} onClick={onRemove}><Icon name={icon('RemoveCircle')} /></Pressable> : null}
      <Pressable className="stop-color" role="radio" aria-checked={isEdited} aria-label={name} onClick={onEdit}><i style={{ background: look }} /><Text of="body-medium">{hex}</Text></Pressable>
      {count > 1 ? <span className="stop-handle" onPointerDown={lift}><Icon name={icon('DragHandle')} /></span> : null}
    </div>
  );
}
