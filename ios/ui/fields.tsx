import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type Ref, type TextareaHTMLAttributes } from 'react';
import { k, useLocale } from '../lib/i18n';
import { Icon, sf } from './Icon';
import { setLine } from './Lines';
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

/** SwiftUI's TextField along the vertical axis: of so many `rows`, and it grows with its text up to eight. */
export function TextBox({ onChange, ...props }: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & { rows: number; value: string; onChange: (value: string) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = field.current!;
    node.style.height = '';
    node.style.height = `${node.scrollHeight}px`;
  }, [props.value]);
  return <textarea ref={field} className="text-box" onChange={(event) => onChange(event.target.value)} {...props} />;
}

/** The app's PasswordField, whose eye shows what is typed. */
export function PasswordField(props: FieldProps) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-field">
      <TextField {...props} type={visible ? 'text' : 'password'} />
      <Pressable className="touch-area" aria-label={t(visible ? k('password_hide') : k('password_show'))} onMouseDown={keepFocus} onClick={() => setVisible((now) => !now)}>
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
        {props.value ? null : <span className="bar-search-prompt one-line" aria-hidden="true">{setLine(prompt)}</span>}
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
