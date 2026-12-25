import { useEffect, useRef, useState } from 'react';
import { darkOf, PALETTE, type Course } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { useTables } from './state';
import { nameOf, shortened } from './table';

const ink = (color: string) => {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16) / 255);
  return red * 0.299 + green * 0.587 + blue * 0.114 > 0.5 ? '#1c1c1e' : '#fff';
};

/** The color of a course, out of the app's own twenty (ColorPickerSheet). What `Custom` opens is not drawn yet. */
export function ColorSheet({ course, onClose }: { course?: Course; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { own, names, paint } = useTables();
  const last = useRef(course);
  if (course) last.current = course;
  const [color, setColor] = useState('#000000');
  useEffect(() => {
    if (course) setColor(course.colorHex);
  }, [course]);
  const name = last.current ? nameOf(last.current, names, locale) : '';
  const taken = new Set(own.filter(({ courseNo }) => courseNo !== last.current?.courseNo).map(({ colorHex }) => colorHex));
  return (
    <Sheet isOpen={course !== undefined} onClose={onClose} className="color-sheet">
      <div className="colors">
        <Text of="title-large-semibold">{t('class_table_pick_color')}</Text>
        <Text of="body-medium" className="colors-name cut">{locale === 'en' ? shortened(name, 40) : name}</Text>
        <div className="colors-sample" style={{ '--color': color, '--dark': darkOf(color), '--ink': ink(color), '--dark-ink': ink(darkOf(color)) } as React.CSSProperties}><Text of="body-large-semibold" className="cut">{locale === 'en' ? shortened(name, 30) : name}</Text></div>
        <Text of="label-large" className="colors-label">{t('color_picker_presets_note')}</Text>
        <div className="colors-all" role="radiogroup">
          {PALETTE.map((hex, i) => {
            const one = `#${hex}`;
            return (
              <button key={hex} type="button" role="radio" aria-checked={one === color} aria-label={t('a11y_course_color_swatch', i + 1)} className="swatch" style={{ '--color': one, '--dark': darkOf(one) } as React.CSSProperties} onClick={() => setColor(one)}>
                <span>{one === color ? <Icon name={icon('Check')} size={18} /> : null}</span>
                {taken.has(one) && one !== color ? <i /> : null}
              </button>
            );
          })}
        </div>
        <Pressable className="colors-custom"><Text of="label-large" className="colors-label">{t('color_picker_custom')}</Text><Icon name={icon('ExpandMore')} /></Pressable>
        <div className="colors-buttons">
          <Pressable className="wide-button outlined" onClick={onClose}><span><Text of="label-large">{t('action_cancel')}</Text></span></Pressable>
          <Pressable className="wide-button filled" onClick={() => { paint(last.current!.courseNo, color); onClose(); }}><span><Text of="label-large">{t('color_picker_apply')}</Text></span></Pressable>
        </div>
      </div>
    </Sheet>
  );
}
