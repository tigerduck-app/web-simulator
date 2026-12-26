import { text } from '../../lib/demo.ts';
import type { Locale } from '../../lib/i18n.ts';
import { clock, monthDay } from '../../lib/time.ts';
import { isExternal, OWN, type Address, type Message } from './mailbox.ts';

/** A mail's words without their form, as the app shows and quotes them. */
export const plainOf = (mail: Message, locale: Locale) =>
  text(mail.plain, locale) || text(mail.html, locale).replace(/<\/(?:p|div|h\d|tr)>/g, '\n').replace(/<\/td>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/ +\n/g, '\n').trim();

/** What the app warns of (MailWarnings): a sender from outside, who asks for the password too. */
export function warningsOf(mail: Message, locale: Locale): ('sender' | 'password')[] {
  if (!isExternal(mail.from)) return [];
  return /password|密碼/i.test(plainOf(mail, locale)) ? ['sender', 'password'] : ['sender'];
}

export interface Link {
  /** What it reads, and where it leads. */
  words: string;
  href: string;
}
/** A text and the links in it, in turns. */
export function linked(words: string): (string | Link)[] {
  const found: (string | Link)[] = [];
  let end = 0;
  for (const { 0: part, index } of words.matchAll(/https?:\/\/[^\s<>"，。、）)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)) {
    // A sentence's own mark is no part of it.
    const link = part.replace(/[.,;:!?]+$/, '');
    if (index > end) found.push(words.slice(end, index));
    found.push({ words: link, href: link.includes('://') ? link : `mailto:${link}` });
    end = index + link.length;
  }
  if (end < words.length) found.push(words.slice(end));
  return found;
}
const hostOf = (link: string) => {
  try {
    return new URL(link).host;
  } catch {
    return '';
  }
};
/** Where a link leads, and the place that it claims to lead to when that is another one. */
export function placeOf({ words, href }: Link): { host: string; claimed?: string } {
  const [host, claimed] = [hostOf(href), hostOf(words)];
  return { host: host || href, claimed: host && claimed && claimed !== host ? claimed : undefined };
}

export const sizeOf = (bytes: number) => (bytes < 1000 ? `${bytes} B` : bytes < 1e6 ? `${(bytes / 1000).toFixed(bytes < 1e4 ? 2 : 1)} kB` : `${(bytes / 1e6).toFixed(1)} MB`);
/** `yyyy/MM/dd HH:mm`. */
export function fullDate(ms: number): string {
  const [month, day] = monthDay(ms).split('/').map((part) => part.padStart(2, '0'));
  return `${new Date(ms + 8 * 3600_000).getUTCFullYear()}/${month}/${day} ${clock(ms)}`;
}
export const written = ({ name, address }: Address) => (name ? `${name} <${address}>` : address);

/** Each address once, however it is written. */
export const distinct = (all: readonly Address[]) => all.filter(({ address }, i) => all.findIndex((one) => one.address.toLowerCase() === address.toLowerCase()) === i);

type Say = Record<'quote', (date: string, sender: string) => string> & Record<'forwarded', string> & Record<'from' | 'date' | 'subject' | 'to', (value: string) => string>;
/** What the editor begins with (ComposePrefill): the answer over the quoted mail, or the mail to pass on. */
export function prefilled(kind: 'new' | 'reply' | 'replyAll' | 'forward' | 'draft', mail: Message | undefined, locale: Locale, say: Say): { to: string[]; cc: string[]; subject: string; body: string } {
  if (!mail || kind === 'new') return { to: [], cc: [], subject: '', body: '' };
  const [words, subject, sender, date] = [plainOf(mail, locale), text(mail.subject, locale), written(mail.from), fullDate(mail.date)];
  if (kind === 'draft') return { to: mail.to.map(written), cc: (mail.cc ?? []).map(written), subject, body: words };
  if (kind === 'forward') {
    const head = [say.forwarded, say.from(sender), say.date(date), say.subject(subject), say.to(mail.to.map(written).join(', '))].join('\n');
    return { to: [], cc: [], subject: /^fwd?:/i.test(subject) ? subject : `Fwd: ${subject}`, body: `\n\n${head}\n\n${words}` };
  }
  const others = kind === 'replyAll' ? distinct([OWN, mail.from, ...mail.to, ...mail.cc ?? []]).filter((one) => one !== OWN && one !== mail.from) : [];
  return { to: [written(mail.from)], cc: others.map(written), subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`, body: `\n\n${say.quote(date, sender)}\n${words.split('\n').map((line) => `> ${line}`).join('\n')}` };
}
