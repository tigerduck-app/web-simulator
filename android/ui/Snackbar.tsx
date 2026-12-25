import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** How long one without an action stays (SnackbarDuration.Short). */
const STAYS_MS = 4000;

/** Material's word at the foot of a page, with something to do about it or not. */
export function Snackbar({ isOpen, words, action, onAction, onGone }: { isOpen: boolean; words: string; action?: string; onAction?: () => void; onGone?: () => void }): ReactNode {
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (!isOpen || action) return;
    const timer = window.setTimeout(() => gone.current?.(), STAYS_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, action]);
  if (!isOpen) return null;
  return (
    <div className="snackbar" role="status">
      <Text of="body-medium" className="lines">{words}</Text>
      {action ? <Pressable className="text-button" onClick={onAction}><Text of="label-large">{action}</Text></Pressable> : null}
    </div>
  );
}
