import { useEffect, useRef } from 'react';
import { useLocale } from '../../lib/i18n';
import { useLatest } from '../../lib/latest';
import { PALETTE } from '../../lib/schedule';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { BarButton } from '../../ui/bar';
import './classtable.css';

const PAUSE_MS = 300;

interface ColorSheetProps {
  title: string;
  name: string;
  detail?: string;
  color: string;
  /** What is chosen by hand, and its badge. */
  custom: string;
  badge: string;
  swatch: (place: number) => string;
  onPick: (color: string) => void;
}

/** The app's ColorPickerSheet: the palette, and iOS's own picker for any other color. */
export function ColorSheet({ title, name, detail, color, custom, badge, swatch, onPick }: ColorSheetProps) {
  const { t } = useLocale();
  const sheet = useSheet();
  const chosen = PALETTE.indexOf(color.toUpperCase());
  // The browser's picker reports every step of a drag, as iOS's does; the app applies the one it rests on.
  const waiting = useRef<{ timer: number; color: string } | null>(null);
  const flush = useLatest(() => {
    if (!waiting.current) return;
    clearTimeout(waiting.current.timer);
    onPick(waiting.current.color);
    waiting.current = null;
  });
  useEffect(() => () => flush.current(), []);

  return (
    <Page title={title} heading="center" leading={<BarButton label={t('action_close')} onClick={() => sheet?.dismiss()} />}>
      <div className="color-head">
        <i style={{ background: color }} />
        <span>
          <span className="headline one-line">{name}</span>
          {detail ? <span className="caption secondary">{detail}</span> : null}
        </span>
      </div>
      <div className="color-grid">
        {PALETTE.map((hex, index) => (
          <Pressable
            key={hex}
            aria-label={swatch(index + 1)}
            aria-pressed={index === chosen}
            onClick={() => {
              if (waiting.current) clearTimeout(waiting.current.timer);
              waiting.current = null;
              onPick(hex);
              sheet?.dismiss();
            }}
          >
            <i className={index === chosen ? 'color-dot color-dot-chosen' : 'color-dot'} style={{ background: hex }}>
              {index === chosen ? <Icon name={sf('checkmark', 'bold')} size={16} /> : null}
            </i>
          </Pressable>
        ))}
      </div>
      <p className="color-custom caption secondary">{custom}</p>
      <div className="color-row">
        <label className="color-well" style={{ ['--picked' as string]: color }}>
          <input
            type="color"
            aria-label={custom}
            value={color.toLowerCase()}
            onChange={(event) => {
              if (waiting.current) clearTimeout(waiting.current.timer);
              waiting.current = { color: event.target.value.toUpperCase(), timer: window.setTimeout(() => flush.current(), PAUSE_MS) };
            }}
          />
        </label>
        <span className="color-hex callout secondary">{color.toUpperCase()}</span>
        {chosen < 0 ? <span className="color-badge caption-2 secondary">{badge}</span> : null}
      </div>
    </Page>
  );
}
