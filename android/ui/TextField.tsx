import { useId } from 'react';
import { Text } from './Text';

/** The app's text field (TigerDuckTextField): a pill with an outline, and its label in it until there is something in the field or a cursor. */
export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className="field" data-filled={value ? '' : undefined}>
      <input id={id} type="text" value={value} autoComplete="off" spellCheck={false} aria-label={label} onChange={(event) => onChange(event.target.value)} />
      <label htmlFor={id}><Text of="body-large">{label}</Text></label>
      <fieldset aria-hidden="true"><legend><Text of="body-small">{label}</Text></legend></fieldset>
    </div>
  );
}
