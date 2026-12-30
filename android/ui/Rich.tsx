import { Fragment, useMemo, type ReactNode } from 'react';
import { cleaned } from '../lib/clean';
import { Paragraph } from './Paragraph';
import { Text, type TextStyle } from './Text';

export interface RichLink {
  /** What it reads, and where it leads. */
  words: string;
  href: string;
}

const HEADINGS: Record<string, TextStyle> = { h1: 'headline-small', h2: 'title-large', h3: 'title-medium', h4: 'title-small', h5: 'title-small', h6: 'title-small' };

/** The HTML of Moodle as the app sets it: turned into Markdown, and that into its own texts (MoodleMarkdown). What `cleaned` lets through alone gets in. */
export function Rich({ html, isCompact, image, onLink }: { html: string; isCompact?: boolean; image?: ReactNode; onLink?: (link: RichLink) => void }) {
  const room = useMemo(() => cleaned(html, false), [html]);
  const body: TextStyle = isCompact ? 'body-medium' : 'body-large';

  const words = (from: Node): ReactNode[] => [...from.childNodes].flatMap((node, i): ReactNode[] => {
    if (node.nodeType === Node.TEXT_NODE) return [node.nodeValue!.replace(/\s+/g, ' ')];
    const element = node as HTMLElement;
    const inner = words(element);
    switch (element.localName) {
      case 'br': return ['\n'];
      case 'b': case 'strong': return [<b key={i}>{inner}</b>];
      case 'i': case 'em': return [<em key={i}>{inner}</em>];
      // The app sets it off by a space on each side, of which the first goes where a line begins.
      case 'code': case 'tt': return [<code key={i}>{' '}{inner}{'\u00a0'}</code>];
      case 'a': return element.dataset.url && onLink ? [<span key={i} role="link" tabIndex={0} data-url={element.dataset.url} data-words={element.textContent}>{inner}</span>] : inner;
      default: return inner;
    }
  });
  const blocks = (from: Node): ReactNode[] => [...from.childNodes].flatMap((node, i): ReactNode[] => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue!.trim() ? [<Paragraph key={i} of={body}>{node.nodeValue!.trim()}</Paragraph>] : [];
    const element = node as HTMLElement;
    if (!element.textContent!.trim()) return [];
    if (HEADINGS[element.localName]) return [<Paragraph key={i} of={HEADINGS[element.localName]} className="rich-heading">{words(element)}</Paragraph>];
    if (element.localName === 'ul' || element.localName === 'ol') {
      const Tag = element.localName;
      return [<Tag key={i}>{[...element.children].map((item, n) => <li key={n}><Text of={body}>{Tag === 'ol' ? `${n + 1}. ` : '• '}</Text><Paragraph of={body}>{words(item)}</Paragraph></li>)}</Tag>];
    }
    if (element.localName === 'div') return [<Fragment key={i}>{blocks(element)}</Fragment>];
    return [<Paragraph key={i} of={body}>{words(element)}</Paragraph>];
  });
  const open = ({ target }: { target: EventTarget }) => {
    const link = (target as Element).closest<HTMLElement>('[data-url]');
    if (link) onLink?.({ words: link.dataset.words!, href: link.dataset.url! });
  };
  return <div className={`rich ${isCompact ? 'compact' : ''}`} onClick={open} onKeyDown={(event) => event.key === 'Enter' && open(event)}>{blocks(room)}{image}</div>;
}
