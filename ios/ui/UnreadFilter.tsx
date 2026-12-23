import { panClaims, useForgetPointers, useSwallowNextClick } from '../lib/gesture';
import { Icon, sf } from './Icon';
import { useOverlays } from './overlays';
import { Pressable } from './Pressable';

const HOLD_MS = 500;
const SLOP = 10;

/** The app's HeaderUnreadFilter: a tap shows only what is unread, a long press offers to read it all. */
export function UnreadFilter({ on, onToggle, label, readAllLabel, readAll }: {
  on: boolean;
  onToggle: () => void;
  label: string;
  readAllLabel: string;
  /** Left out while nothing shown is unread. */
  readAll?: () => void;
}) {
  const { menu } = useOverlays();
  const swallow = useSwallowNextClick();
  const forget = useForgetPointers();
  return (
    <Pressable
      press="glass"
      className="header-circle glass"
      aria-label={label}
      aria-pressed={on}
      onClick={onToggle}
      onContextMenu={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const { pointerId, clientX, clientY, currentTarget: button } = event;
        const end = (e?: Event) => {
          if (e instanceof PointerEvent && e.pointerId !== pointerId) return;
          if (e?.type === 'pointermove' && Math.hypot((e as PointerEvent).clientX - clientX, (e as PointerEvent).clientY - clientY) <= SLOP) return;
          clearTimeout(timer);
          for (const type of ['pointermove', 'pointerup', 'pointercancel']) removeEventListener(type, end);
        };
        const timer = setTimeout(() => {
          end();
          panClaims.dispatchEvent(new Event('claim'));
          forget();
          addEventListener('pointerup', swallow, { capture: true, once: true });
          menu(button, [{ items: [{ label: readAllLabel, icon: sf('checkmark.circle'), disabled: !readAll, onSelect: readAll }] }], 'held');
        }, HOLD_MS);
        for (const type of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(type, end);
      }}
    >
      <Icon name={on ? sf('line.3.horizontal.decrease.circle.fill', 'regular', 'large+layers') : sf('line.3.horizontal.decrease.circle', 'regular', 'large+layers')} size={17} />
    </Pressable>
  );
}
