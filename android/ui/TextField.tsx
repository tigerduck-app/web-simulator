import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { hasHan, Text } from './Text';

/** The app's text field (TigerDuckTextField): a pill with an outline, and its label in it until there is something in the field or a cursor. What it holds besides stands at its end. */
export function TextField({ label, value, onChange, look = 'pill', isSecret, children }: { label: string; value: string; onChange: (value: string) => void; isSecret?: boolean; /** `plain` is Android's own field in the pill, `square` one with small round corners, and `area` one of those for many lines. */ look?: 'pill' | 'plain' | 'square' | 'area'; children?: ReactNode }) {
  const id = useId();
  return (
    <div className={`field ${look} ${look === 'area' ? 'square' : ''} ${hasHan(value || label) ? 'han' : ''}`} data-filled={value ? '' : undefined}>
      {look === 'area' ? <Area id={id} label={label} value={value} onChange={onChange} /> : <input id={id} type={isSecret ? 'password' : 'text'} value={value} autoComplete="off" spellCheck={false} aria-label={label} onChange={(event) => onChange(event.target.value)} />}
      <label htmlFor={id}><Text of="body-large">{label}</Text></label>
      <fieldset aria-hidden="true"><legend><Text of="body-small">{label}</Text></legend></fieldset>
      {children ? <div className="field-tools">{children}</div> : null}
    </div>
  );
}

/** Many lines, as tall as what is in them. */
function Area({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    area.current!.style.height = '';
    area.current!.style.height = `${area.current!.scrollHeight}px`;
  }, [value]);
  return <textarea ref={area} className={hasHan(value.split('\n', 1)[0]) ? 'tall' : undefined} id={id} value={value} spellCheck={false} aria-label={label} onChange={(event) => onChange(event.target.value)} />;
}
