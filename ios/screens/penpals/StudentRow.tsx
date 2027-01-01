import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { DEFAULT, useListMotion } from '../../lib/listMotion';
import { useLocale } from '../../lib/i18n';
import { Avatar } from '../../ui/Avatar';
import { setLine } from '../../ui/Lines';
import { List } from '../../ui/list';
import { Pressable } from '../../ui/Pressable';
import './penpals.css';

/** A list of students, each in a row with `data-item`. */
export function Students({ ids, children }: { ids: string[]; children: ReactNode }) {
  const { locale } = useLocale();
  const box = useRef<HTMLDivElement>(null);
  const order = ids.join();
  // iOS begins the line under a row where its first text does, and the letters in a picture are one.
  useLayoutEffect(() => {
    const text = document.createRange();
    for (const row of box.current!.querySelectorAll<HTMLElement>('.list-row')) {
      const avatar = row.querySelector('.avatar')!;
      text.selectNodeContents(avatar.querySelector('.sf') ? avatar.nextElementSibling! : avatar);
      const { left, width } = row.getBoundingClientRect();
      row.style.setProperty('--line', `${((text.getBoundingClientRect().left - left) * row.offsetWidth) / width}px`);
    }
  }, [order, locale]);
  useListMotion(box, order, 'data-item', DEFAULT);
  return <div ref={box} className="requests"><List>{children}</List></div>;
}

/** A student and the one thing that can be done about them. */
export function StudentRow({ studentId, name, note, label, action, onAction }: { studentId: string; name?: string; note?: string; label?: string; action: string; onAction: () => void }) {
  return (
    <div className="list-row request-sent" data-item={studentId}>
      <Avatar name={name} studentId={studentId} size={44} />
      <span role="group" aria-label={label}>
        <span>{setLine(name ?? studentId)}</span>
        {name || note ? <span className="footnote digits">{[name && studentId, note].filter(Boolean).join(' · ')}</span> : null}
      </span>
      <Pressable className="small-button bordered subheadline" onClick={onAction}>{action}</Pressable>
    </div>
  );
}
