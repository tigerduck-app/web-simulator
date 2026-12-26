import type { ReactNode, Ref } from 'react';
import { useLocale } from '../lib/i18n';
import { useNav } from '../lib/nav';
import { icon, Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** A page whose title scrolls with it, as a tab's does (PageScaffold with its header in the content). */
export function TabPage({ title, actions, className = '', ref, children }: { title: string; actions?: ReactNode; className?: string; ref?: Ref<HTMLElement>; children: ReactNode }) {
  return (
    <main ref={ref} className={`page ${className}`}>
      <header className="page-header">
        <Text of="title-large" className="page-title">{title}</Text>
        {actions}
      </header>
      {children}
    </main>
  );
}

/** A page opened over another, under a bar that stays with the way back in it (PageScaffold). */
export function PushedPage({ title, actions, onBack, className = '', floating, foot, children }: { title: string; actions?: ReactNode; onBack?: () => void; className?: string; /** What lies over its content, and what stands under it. */ floating?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  const { t } = useLocale();
  const { pop } = useNav();
  return (
    <div className={`pushed ${foot ? 'has-foot' : ''} ${className}`}>
      <header className="top-bar">
        <Pressable className="icon-button" aria-label={t('action_back')} onClick={onBack ?? pop}><Icon name={icon('automirrored/filled/ArrowBack')} /></Pressable>
        <Text of="title-large" className="page-title cut">{title}</Text>
        {actions}
      </header>
      <main className="page">{children}</main>
      {floating}
      {foot}
    </div>
  );
}
