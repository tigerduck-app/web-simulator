import { StackedIcon, type Symbol } from './Icon';
import { LinesSpan } from './Lines';
import './emptystate.css';

/** The app's EmptyStateView. */
export function EmptyState({ icon, title, message, height }: { icon: Symbol; title: string; message?: string; height: number }) {
  return (
    <div className="empty-state" style={{ height }}>
      <span className="empty-state-icon"><StackedIcon name={icon} size={48} /></span>
      <span className="headline">{title}</span>
      {message ? <LinesSpan className="body">{message}</LinesSpan> : null}
    </div>
  );
}
