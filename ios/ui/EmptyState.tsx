import { StackedIcon, type Symbol } from './Icon';
import { LinesSpan } from './Lines';
import './emptystate.css';

/** The app's EmptyStateView. */
export function EmptyState({ icon, title, message, height, compact }: {
  icon: Symbol;
  title: string;
  message?: string;
  height?: number;
  /** For a card or a part of a page, where the whole page's size is too much. */
  compact?: boolean;
}) {
  return (
    <div className="empty-state" style={{ height }}>
      <span className="empty-state-icon"><StackedIcon name={icon} size={compact ? 34 : 48} /></span>
      <LinesSpan className="headline">{title}</LinesSpan>
      {message ? <LinesSpan className="body">{message}</LinesSpan> : null}
    </div>
  );
}
