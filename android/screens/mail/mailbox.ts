import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import demo from '../../demo/demo.json' with { type: 'json' };
import type { DemoText } from '../../lib/demo.ts';
import { DAY_MS, dayOf } from '../../lib/time.ts';

export type Folder = 'inbox' | 'sent' | 'drafts' | 'junk' | 'trash';
export const FOLDERS: readonly Folder[] = ['inbox', 'sent', 'drafts', 'junk', 'trash'];
export interface Address {
  name: string;
  address: string;
}
export interface Attachment {
  name: DemoText;
  type: string;
  size: number;
}
export interface Message {
  id: number;
  folder: Folder;
  from: Address;
  to: readonly Address[];
  cc?: readonly Address[];
  subject: DemoText;
  date: number;
  seen: boolean;
  flagged: boolean;
  /** One of the two, as it was sent. */
  html?: DemoText;
  plain?: DemoText;
  remoteImages: boolean;
  attachments: readonly Attachment[];
}
interface Written {
  folder?: Folder;
  from: Address;
  to?: Address[];
  subject: DemoText;
  date: string;
  seen: boolean;
  html?: DemoText;
  plain?: DemoText;
  remoteImages?: boolean;
  attachments?: Attachment[];
}

const SCHOOL = 'mail.ntust.edu.tw';
export const OWN: Address = { name: demo.mail.displayName.zh, address: `${demo.studentId.toLowerCase()}@${SCHOOL}` };
/** Whether a mail comes from outside the school, which the app says of it (MailWarnings.isExternalSender). */
export const isExternal = ({ address }: Address) => !address.endsWith(`@${SCHOOL}`);

/** The demo's mails, moved so that the day they were written on is today, the newest first. */
export function mailsOf(now: number): Message[] {
  const moved = (dayOf(now) - Date.UTC(+demo.anchor.slice(0, 4), +demo.anchor.slice(5, 7) - 1, +demo.anchor.slice(8, 10)) / DAY_MS) * DAY_MS;
  return (demo.mail.messages as Written[])
    .map(({ folder = 'inbox', to = [], date, remoteImages = false, attachments = [], ...mail }, id) => ({ ...mail, id, folder, to, date: Date.parse(date) + moved, flagged: false, remoteImages, attachments }))
    .sort((a, b) => b.date - a.date);
}

/** What a folder shows. All mail leaves out what was thrown away and what is junk. */
export const inFolder = (mails: readonly Message[], folder: Folder | 'all', unreadOnly: boolean) =>
  mails.filter((mail) => (folder === 'all' ? mail.folder !== 'junk' && mail.folder !== 'trash' : mail.folder === folder) && !(unreadOnly && mail.seen));

/** What a compose page begins with. */
export interface Draft {
  kind: 'new' | 'reply' | 'replyAll' | 'forward' | 'draft';
  of?: Message;
  /** Whom a new one is to. */
  to?: string;
}

function useMailState() {
  const [mails, setMails] = useState<readonly Message[]>(() => mailsOf(Date.now()));
  const [folder, setFolder] = useState<Folder | 'all'>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notifies, setNotifies] = useState(true);
  const [opened, setOpened] = useState<number>();
  const [draft, setDraft] = useState<Draft>({ kind: 'new' });
  return useMemo(() => {
    const change = (id: number, to: Partial<Message>) => setMails((all) => all.map((mail) => (mail.id === id ? { ...mail, ...to } : mail)));
    return {
      mails, folder, setFolder, unreadOnly, setUnreadOnly, notifies, setNotifies, opened, setOpened, draft, setDraft, change,
      add: (mail: Omit<Message, 'id'>) => setMails((all) => [{ ...mail, id: Math.max(-1, ...all.map(({ id }) => id)) + 1 }, ...all]),
      remove: (id: number) => setMails((all) => all.filter((mail) => mail.id !== id)),
      readAll: (ids: readonly number[]) => setMails((all) => all.map((mail) => (ids.includes(mail.id) ? { ...mail, seen: true } : mail))),
    };
  }, [mails, folder, unreadOnly, notifies, opened, draft]);
}
const Context = createContext<ReturnType<typeof useMailState> | null>(null);
/** The mailbox, for as long as the app runs. Nothing of it is sent or kept anywhere. */
export const MailState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useMailState() }, children);
export function useMail() {
  const value = useContext(Context);
  if (!value) throw new Error('useMail needs MailState above it');
  return value;
}
