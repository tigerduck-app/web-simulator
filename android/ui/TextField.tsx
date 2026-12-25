import { useId, type ReactNode } from 'react';
import { Text } from './Text';

/** The app's text field (TigerDuckTextField): a pill with an outline, and its label in it until there is something in the field or a cursor. What it holds besides stands at its end. */
export function TextField({ label, value, onChange, isSecret, isPlain, children }: { label: string; value: string; onChange: (value: string) => void; isSecret?: boolean; isPlain?: boolean; children?: ReactNode }) {
  const id = useId();
  return (
    <div className={`field ${isPlain ? 'plain' : ''}`} data-filled={value ? '' : undefined}>
      <input id={id} type={isSecret ? 'password' : 'text'} value={value} autoComplete="off" spellCheck={false} aria-label={label} onChange={(event) => onChange(event.target.value)} />
      <label htmlFor={id}><Text of="body-large">{label}</Text></label>
      <fieldset aria-hidden="true"><legend><Text of="body-small">{label}</Text></legend></fieldset>
      {children ? <div className="field-tools">{children}</div> : null}
    </div>
  );
}
