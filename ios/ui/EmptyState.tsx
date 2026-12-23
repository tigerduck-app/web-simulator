import { StackedIcon, type Symbol } from './Icon';
import './emptystate.css';

/** The app's EmptyStateView. */
export function EmptyState({ icon, title, message = '', height }: { icon: Symbol; title: string; message?: string; height: number }) {
  // The last comma of the app's one long message ends its line.
  const comma = message.lastIndexOf('，');
  const [before, after] = [message.slice(0, Math.max(0, comma)), message.slice(comma + 1)];
  return (
    <div className="empty-state" style={{ height }}>
      <span className="empty-state-icon"><StackedIcon name={icon} size={48} /></span>
      <span className="headline">{title}</span>
      {message ? <span className="body lines">{before}{before ? <span className="empty-comma">，</span> : null}{after}</span> : null}
    </div>
  );
}
