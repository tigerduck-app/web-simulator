import { useCallback, useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { useMotionValue } from 'motion/react';
import { k, useLocale } from '../lib/i18n';
import { useLatest } from '../lib/latest';
import { animateFrom, spring } from '../lib/springs';
import { Icon, sf } from './Icon';
import { Motion } from './Motion';
import { useSheet } from './overlays';
import { Pressable } from './Pressable';
import './fields.css';

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onSubmit'> {
  value: string;
  onChange: (value: string) => void;
  /** The keyboard's return key. The field lets go of it first, unless `keepsFocus`. */
  onSubmit?: () => void;
  keepsFocus?: boolean;
  ref?: Ref<HTMLInputElement>;
}

/** SwiftUI's plain TextField: only its text, as wide as its place. */
export function TextField({ onChange, onSubmit, keepsFocus, className, ...props }: FieldProps) {
  return (
    <input
      type="text"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      {...props}
      className={className ? `text-field ${className}` : 'text-field'}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        // A return that ends a composition only picks the word.
        if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (!keepsFocus) event.currentTarget.blur();
        onSubmit?.();
      }}
    />
  );
}

/** The app's PasswordField, whose eye shows what is typed. */
export function PasswordField(props: FieldProps) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-field">
      <TextField {...props} type={visible ? 'text' : 'password'} />
      <Pressable aria-label={t(visible ? k('password_hide') : k('password_show'))} onMouseDown={keepFocus} onClick={() => setVisible((now) => !now)}>
        <Icon name={visible ? sf('eye') : sf('eye.slash')} size={17} />
      </Pressable>
    </span>
  );
}

/** A tap on a field's own button leaves the field its focus. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

/** The app's SearchField, a capsule in the page's content. */
export function SearchField({ prompt, ...props }: FieldProps & { prompt: string }) {
  const { t } = useLocale();
  return (
    <div className="search-field">
      <Icon name={sf('magnifyingglass')} size={17} />
      <TextField {...props} placeholder={prompt} enterKeyHint="search" />
      {props.value ? (
        <Pressable aria-label={t('action_clear_text')} onMouseDown={keepFocus} onClick={() => props.onChange('')}>
          <Icon name={sf('xmark.circle.fill')} size={17} />
        </Pressable>
      ) : null}
    </div>
  );
}

/**
 * SwiftUI's `searchable` in a bar's drawer. Focused, it has a button beside it that ends the search.
 * `onActive` hears both, for a page that hides its title meanwhile.
 */
export function BarSearch({ prompt, onActive, autoFocus, ...props }: Omit<FieldProps, 'ref' | 'onFocus' | 'onBlur'> & { prompt: string; onActive?: (active: boolean) => void }) {
  const { t } = useLocale();
  const [focused, setFocused] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const active = focused || props.value !== '';
  // In a sheet the field is glass at rest too.
  const isGlass = useSheet() !== null || active;
  // React's own `autoFocus` would scroll the field, and the page around the phone, into view.
  useEffect(() => {
    if (autoFocus) field.current!.focus({ preventScroll: true });
  }, [autoFocus]);
  return (
    <div className="bar-search" data-active={active ? '' : undefined}>
      <label className={isGlass ? 'bar-search-field glass' : 'bar-search-field'}>
        <Icon name={sf('magnifyingglass', 'medium')} size={17} />
        {/* A focused field cuts its own placeholder off without the dots. */}
        {props.value ? null : <span className="bar-search-prompt one-line" aria-hidden="true">{prompt}</span>}
        <TextField
          {...props} ref={field} placeholder={prompt} enterKeyHint="search"
          onFocus={() => {
            setFocused(true);
            onActive?.(true);
          }}
          onBlur={() => {
            // Such a field loses its focus only to another page, and its search goes on.
            if (props.keepsFocus) return;
            setFocused(false);
            if (!props.value) onActive?.(false);
          }}
        />
        {props.value ? (
          <Pressable aria-label={t('action_clear_text')} onMouseDown={keepFocus} onClick={() => props.onChange('')}><Icon name={sf('xmark.circle.fill')} size={17} /></Pressable>
        ) : null}
      </label>
      <Pressable
        press="glass" className="bar-search-end glass" aria-label={t('action_close')} inert={!active} onMouseDown={keepFocus}
        onClick={() => {
          props.onChange('');
          field.current!.blur();
          setFocused(false);
          onActive?.(false);
        }}
      >
        <Icon name={sf('xmark', 'medium', 'large')} size={17} />
      </Pressable>
    </div>
  );
}

const REVEALS_AT = -32;
const FOLDS_AT = 8;
type Zone = 'pulled' | 'top' | 'scrolled';

/**
 * For a `BarSearch` in the bar of a page: a pull past the page's top shows it, and a scroll folds it unless it is `active`
 * (focused or holding text). Pass `onOffset` to the `Page`. A field that is a row of the page is the `Page`'s `hiddenSearch`.
 */
export function usePullSearch(active: boolean): { shown: boolean; onOffset: (offset: number) => void } {
  const [revealed, setRevealed] = useState(false);
  const zone = useRef<Zone>('top');
  const busy = useLatest(active);
  const onOffset = useCallback((offset: number) => {
    const now: Zone = offset < REVEALS_AT ? 'pulled' : offset > FOLDS_AT ? 'scrolled' : 'top';
    if (now === zone.current) return;
    zone.current = now;
    if (now === 'pulled') setRevealed(true);
    else if (now === 'scrolled' && !busy.current) setRevealed(false);
  }, []);
  useEffect(() => {
    if (!active && zone.current === 'scrolled') setRevealed(false);
  }, [active]);
  return { shown: revealed || active, onOffset };
}

/** The page's content, which makes room for the field above it and takes the room back. */
export function PullSearch({ shown, field, children }: { shown: boolean; field: ReactNode; children: ReactNode }) {
  const y = useMotionValue(0);
  const row = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      if (!shown) return;
    }
    if (shown) height.current = row.current!.offsetHeight;
    animateFrom(y, shown ? -height.current : height.current, spring('snappy'));
  }, [shown, y]);
  return (
    <>
      {shown ? <div ref={row} className="bar-search-room">{field}</div> : null}
      <Motion className="bar-search-rest" live={{ y }}>{children}</Motion>
    </>
  );
}
