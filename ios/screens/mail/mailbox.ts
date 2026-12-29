import { demo, demoTime, text, type DemoAddress, type DemoMail, type DemoText } from '../../lib/demo';
import { k, type Locale, type Translate } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import { DAY_MS, hhmm, monthDay, startOfTaipeiDay, taipei } from '../../lib/time';
import type { Address } from './addresses';

/** The app's MailFolderRole. */
export type Role = 'inbox' | 'sent' | 'drafts' | 'junk' | 'trash';
export type Folder = 'all' | Role;

export const ROLES: { id: Role; title: string }[] = [
  { id: 'inbox', title: k('school_mail_folder_inbox') },
  { id: 'sent', title: k('school_mail_folder_sent') },
  { id: 'drafts', title: k('school_mail_folder_drafts') },
  { id: 'junk', title: k('school_mail_folder_junk') },
  { id: 'trash', title: k('school_mail_folder_trash') },
];
const MERGED: readonly Role[] = ['inbox', 'sent', 'drafts'];

export interface Attachment {
  name: DemoText;
  type?: string;
  size?: number;
  /** Its file in demo/files; what the visitor attaches has none. */
  body?: string;
  /** The visitor's own picture, by an address only this page knows. */
  picture?: string;
}

export interface Mail {
  id: number;
  /** Stays when a move gives it another id: the id of a demo mail, the time of one a visitor wrote. */
  origin: number;
  folder: Role;
  /** Its place in the folder, the newest highest. */
  uid: number;
  from: DemoAddress;
  to: string[];
  cc: string[];
  /** Only a draft names them. */
  bcc?: string[];
  subject: DemoText;
  date: number;
  seen: boolean;
  flagged?: boolean;
  html?: DemoText;
  plain?: DemoText;
  remoteImages: boolean;
  attachments: Attachment[];
}

export const OWN: Address = { address: `${(demo.mail?.studentId ?? demo.studentId).toLowerCase()}@mail.ntust.edu.tw` };

const isRole = (name: string | undefined): name is Role => ROLES.some((role) => role.id === name);

function initial(): Mail[] {
  const counts: Partial<Record<Role, number>> = {};
  return (demo.mail?.messages ?? [])
    .map((message: DemoMail) => ({ message, date: demoTime(message.date) ?? 0 }))
    .sort((a, b) => a.date - b.date)
    .map(({ message, date }, id) => {
      const folder = isRole(message.folder) ? message.folder : 'inbox';
      counts[folder] = (counts[folder] ?? 0) + 1;
      return {
        id, origin: id, folder, date, uid: counts[folder]!,
        from: message.from,
        to: (message.to ?? []).map((to) => to.address),
        cc: [],
        subject: message.subject,
        seen: message.seen ?? false,
        html: message.html,
        plain: message.plain,
        remoteImages: message.remoteImages ?? false,
        attachments: message.attachments ?? [],
      };
    });
}

const store = phoneState<Mail[]>('Mailbox', initial);
export const MailboxProvider = store.Provider;

const nextUid = (list: Mail[], folder: Role) => Math.max(0, ...list.filter((mail) => mail.folder === folder).map((mail) => mail.uid)) + 1;
const nextId = (list: Mail[]) => Math.max(0, ...list.map((mail) => mail.id)) + 1;

export function useMailbox() {
  const [mails, setMails] = store.useValue();
  return {
    mails,
    change: (id: number, now: Partial<Pick<Mail, 'seen' | 'flagged'>>) =>
      setMails((list) => list.map((mail) => (mail.id === id ? { ...mail, ...now } : mail))),
    readAll: (ids: ReadonlySet<number>) => setMails((list) => list.map((mail) => (ids.has(mail.id) ? { ...mail, seen: true } : mail))),
    move: (id: number, folder: Role) =>
      setMails((list) => {
        const mail = list.find((one) => one.id === id);
        return mail ? [...list.filter((one) => one.id !== id), { ...mail, folder, uid: nextUid(list, folder), id: nextId(list) }] : list;
      }),
    remove: (id: number) => setMails((list) => list.filter((mail) => mail.id !== id)),
    /** Files a mail the visitor wrote, which goes no further, in place of the draft it came from. */
    file: (mail: Omit<Mail, 'id' | 'origin' | 'uid'>, draft?: number) =>
      setMails((list) => {
        const kept = list.filter((one) => one.id !== draft);
        return [...kept, { ...mail, id: nextId(list), origin: mail.date, uid: nextUid(list, mail.folder) }];
      }),
  };
}

/** A folder's mail as the app orders it: by arrival, or all folders together by date. */
export function inFolder(mails: Mail[], folder: Folder): Mail[] {
  if (folder !== 'all') return mails.filter((mail) => mail.folder === folder).sort((a, b) => b.uid - a.uid);
  return mails
    .filter((mail) => MERGED.includes(mail.folder))
    .sort((a, b) => b.date - a.date || a.folder.localeCompare(b.folder) || b.uid - a.uid);
}

/** The app's search index: sender, address, subject and body hold the words as they are typed. */
export function matches(mail: Mail, query: string, locale: Locale): boolean {
  const words = [mail.from.name ?? '', mail.from.address, text(mail.subject, locale), bodyText(mail, locale)].join(' ');
  return words.normalize('NFC').toLowerCase().includes(query.normalize('NFC').toLowerCase());
}

/** The app's MailSchoolDomain. */
export function isExternal(address: string): boolean {
  const domain = address.split('@').pop()!.toLowerCase();
  return domain !== 'ntust.edu.tw' && !domain.endsWith('.ntust.edu.tw');
}

export const senderOf = (mail: Mail, t: Translate) => mail.from.name?.trim() || mail.from.address || t('school_mail_no_sender');
/** The language of a Chinese name in the English app, where iOS takes it from its font for simplified Chinese. */
export const langOf = (name: string, locale: Locale) => (locale === 'en' && /\p{Script=Han}/u.test(name) ? 'zh-Hans' : undefined);
export const subjectOf = (mail: Mail, t: Translate, locale: Locale) => text(mail.subject, locale).trim() || t('school_mail_no_subject');

/** The app's MailDateFormatter: the time of a mail of today, else its day. */
export const listDate = (date: number, now: number) =>
  startOfTaipeiDay(date) === startOfTaipeiDay(now) ? hhmm(date) : monthDay(date);
export function detailDate(date: number): string {
  const { year, month, day } = taipei(date);
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')} ${hhmm(date)}`;
}

const BLOCKS = new Set(['P', 'DIV', 'LI', 'TR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'TABLE', 'UL', 'OL', 'DL', 'DT', 'DD', 'HR', 'CENTER']);

/** The app's MailHTMLSanitizer.plainText. The parsed document is inert: it runs and loads nothing. */
export function plainText(html: string): string {
  let output = '';
  const append = (parent: Node) => {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) output += child.nodeValue!.replace(/\s+/g, ' ');
      else if (child instanceof Element || child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.nodeName;
        if (tag === 'BR') {
          output += '\n';
          continue;
        }
        const block = BLOCKS.has(tag);
        if (block && output && !output.endsWith('\n')) output += '\n';
        append(child);
        if (block && !output.endsWith('\n')) output += '\n';
      }
    }
  };
  append(new DOMParser().parseFromString(html, 'text/html').body);
  return output.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function bodyText(mail: Mail, locale: Locale): string {
  return text(mail.plain, locale) || (mail.html ? plainText(text(mail.html, locale)) : '');
}

const PASSWORD_WORDS = [
  '密碼', '帳號驗證', '驗證帳號', '帳號停用', '停用帳號', '帳號異常', '信箱容量', '信箱已滿', '重新驗證', '重新登入', '登入驗證', '立即驗證', '解除封鎖',
  'password', 'verify your account', 'account verification', 'mailbox quota', 'mailbox full', 'revalidate', 're-validate', 'account suspended', 'unusual sign-in',
];

/** The app's MailWarnings, for what the demo's mail can hold. */
export function warnings(mail: Mail, t: Translate, locale: Locale): string[] {
  const external = isExternal(mail.from.address);
  const words = `${text(mail.subject, locale)}\n${bodyText(mail, locale)}`.toLowerCase();
  const outside = [...text(mail.html, locale).matchAll(/data-url="([^"]*)"/g)].some(([, url]) => isExternal(hostOf(url)));
  return [
    ...(external ? [`${t('school_mail_warning_external')} ${mail.from.address}`] : []),
    ...((external || outside) && PASSWORD_WORDS.some((word) => words.includes(word)) ? [t('school_mail_warning_password')] : []),
  ];
}

const hostOf = (link: string) => /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(link)?.[1].toLowerCase().replace(/^www\./, '') ?? '';

/** What the app warns of before it opens a link: MailLinkCheck. */
export function linkIssues(shown: string, href: string, t: Translate): string[] {
  const mailto = /^mailto:([^?]*)/i.exec(href);
  if (mailto) {
    const shownMail = /[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+/.exec(shown)?.[0].toLowerCase();
    return shownMail && shownMail !== mailto[1].toLowerCase() ? [t('school_mail_link_mismatch', shownMail, mailto[1].toLowerCase())] : [];
  }
  const real = hostOf(href);
  const seen = /^(?:[a-z][a-z0-9+.-]*:\/\/)?((?:[\p{L}\p{N}-]+\.)+\p{L}{2,})(?::\d+)?(?:[/?#].*)?$/iu.exec(shown.trim())?.[1].toLowerCase().replace(/^www\./, '');
  return [
    ...(/^http:\/\//i.test(href) ? [t('school_mail_link_insecure')] : []),
    ...(seen && seen !== real && !real.endsWith(`.${seen}`) ? [t('school_mail_link_mismatch', seen, real)] : []),
  ];
}

const HALF_LIFE = 30 * DAY_MS;

/** The app's MailRecipientSuggestions: people written to count twice, and both fade over a month. */
export function contacts(mails: Mail[], now: number): Address[] {
  const people = new Map<string, Address & { score: number }>();
  for (const mail of mails) {
    if (mail.folder !== 'inbox' && mail.folder !== 'sent') continue;
    const written = mail.from.address.toLowerCase() === OWN.address;
    const weight = (written ? 2 : 1) * 0.5 ** (Math.max(0, now - mail.date) / HALF_LIFE);
    for (const person of written ? [...mail.to, ...mail.cc].map((address): Address => ({ address })) : [mail.from]) {
      const key = person.address.toLowerCase();
      if (key === OWN.address || /^(no|do[-_.]?not)[-_.]?reply/i.test(person.address)) continue;
      const known = people.get(key);
      people.set(key, { address: person.address, name: person.name || known?.name, score: (known?.score ?? 0) + weight });
    }
  }
  return [...people.values()].sort((a, b) => b.score - a.score || a.address.localeCompare(b.address));
}

export function suggestions(all: Address[], typed: string, taken: ReadonlySet<string>): Address[] {
  const query = typed.trim().toLowerCase();
  if (!query) return [];
  const words = ({ address, name = '' }: Address) => [address, ...name.split(' ')].map((word) => word.toLowerCase());
  const found = all.filter((one) => !taken.has(one.address.toLowerCase()) && [one.address, one.name ?? ''].some((text) => text.toLowerCase().includes(query)));
  const starts = (one: Address) => words(one).some((word) => word.startsWith(query));
  return [...found.filter(starts), ...found.filter((one) => !starts(one))].slice(0, 5);
}
