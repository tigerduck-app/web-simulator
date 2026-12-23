import { Icon, iconDrop, iconHeight, type Symbol } from './Icon';
import './emptystate.css';

/** The app's EmptyStateView. */
export function EmptyState({ icon, title, message, height }: { icon: Symbol; title: string; message?: string; height: number }) {
  return (
    <div className="empty-state" style={{ height }}>
      <span className="empty-state-icon" style={{ height: iconHeight(icon, 48) }}><Icon name={icon} size={48} style={{ translate: `0 ${iconDrop(icon, 48)}px` }} /></span>
      <span className="headline">{title}</span>
      {message ? <span className="body lines">{message}</span> : null}
    </div>
  );
}
