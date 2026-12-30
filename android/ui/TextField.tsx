import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Paragraph } from './Paragraph';
import { hasHan, Text } from './Text';
import { toast } from './toast';

/**
 * The app's text field (TigerDuckTextField): a pill with an outline, and its label in it until there is something in the field or a cursor. What it holds besides stands at its end.
 * No field of a browser lets its letters be placed one by one. So while nobody writes in a square one, its words are drawn over it as every other text.
 */
export function TextField({ label, name = label, hint, value, onChange, look = 'pill', isSecret, isOff, isWrong, isFirst, children }: { label: string; /** What it is called where it has no label in it. */ name?: string; /** What stands in it while it is empty. */ hint?: string; /** Not to be written in now: a tap says why, if there are words for it. */ isOff?: string; isWrong?: boolean; /** It has the cursor from the start. */ isFirst?: boolean; value: string; onChange: (value: string) => void; isSecret?: boolean; /** `plain` is Android's own field in the pill, `square` one with small round corners, and `area` one of those for many lines. */ look?: 'pill' | 'plain' | 'square' | 'area'; children?: ReactNode }) {
  const id = useId();
  const isSquare = look === 'square' || look === 'area';
  return (
    <div className={`field ${look} ${isSquare ? 'square' : ''} ${label ? '' : 'bare'} ${isWrong ? 'wrong' : ''} ${hasHan(value || label || hint || '') ? 'han' : ''}`} data-filled={value && label ? '' : undefined} data-off={isOff && ''}>
      {look === 'area' ? <Area id={id} label={label} value={value} onChange={onChange} /> : <input id={id} type={isSecret ? 'password' : 'text'} value={value} autoFocus={isFirst} placeholder={hint} disabled={isOff !== undefined} autoComplete="off" spellCheck={false} aria-label={name} onChange={(event) => onChange(event.target.value)} />}
      {isSquare && value ? <span className="field-words" aria-hidden="true">{look === 'area' ? <Paragraph of="body-large" keepsSpaces>{value}</Paragraph> : <Text of="body-large">{value}</Text>}</span> : null}
      {label ? <label htmlFor={id}><Text of="body-large">{label}</Text></label> : null}
      <fieldset aria-hidden="true">{label ? <legend><Text of="body-small">{label}</Text></legend> : null}</fieldset>
      {children ? <div className="field-tools">{children}</div> : null}
      {isOff ? <button type="button" className="field-why" aria-label={name} onClick={() => toast(isOff)} /> : null}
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
