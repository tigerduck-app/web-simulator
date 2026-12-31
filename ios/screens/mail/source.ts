import { text } from '../../lib/demo';
import type { Locale } from '../../lib/i18n';
import { taipei, hhmm } from '../../lib/time';
import { bodyText, type Mail } from './mailbox';

const bytesOf = (value: string) => new TextEncoder().encode(value);
const base64 = (value: string) => btoa(String.fromCharCode(...bytesOf(value)));
const plain = (value: string) => /^[\x20-\x7e]*$/.test(value) && !value.includes('=?');

/** RFC 2047 words of at most 45 bytes each, one a line. */
export function encodedWords(value: string): string {
  if (plain(value)) return value;
  const words = [''];
  for (const char of value) {
    const last = words[words.length - 1];
    if (last && bytesOf(last + char).length > 45) words.push(char);
    else words[words.length - 1] = last + char;
  }
  return words.map((word) => `=?UTF-8?B?${base64(word)}?=`).join('\n ');
}

export function quotedPrintable(value: string): string {
  return value.split('\n').map((line) => {
    const bytes = bytesOf(line);
    let [output, length] = ['', 0];
    bytes.forEach((byte, index) => {
      const keeps = (byte >= 0x21 && byte <= 0x7e && byte !== 0x3d) || ((byte === 0x20 || byte === 0x09) && index < bytes.length - 1);
      const token = keeps ? String.fromCharCode(byte) : `=${byte.toString(16).toUpperCase().padStart(2, '0')}`;
      if (length + token.length > 75) [output, length] = [`${output}=\n`, 0];
      output += token;
      length += token.length;
    });
    return output;
  }).join('\n');
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function mailDate(date: number): string {
  const { year, month, day } = taipei(date);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${DAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]}, ${two(day)} ${MONTHS[month - 1]} ${year} ${hhmm(date)}:${two(Math.floor(date / 1000) % 60)} +0800`;
}

/** The app's MailMessageBuilder. A file's bytes are not in the demo's data here, so its part has only its head. */
export function sourceOf(mail: Mail, locale: Locale): string {
  const { address } = mail.from;
  const name = text(mail.from.name, locale);
  const from = !name ? address : `${plain(name) ? `"${name.replace(/[\\"]/g, '\\$&')}"` : encodedWords(name)} <${address}>`;
  const body = ['Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '', quotedPrintable(bodyText(mail, locale))];
  const boundary = `demo-${mail.uid}`;
  const parts = mail.attachments.flatMap((file) => {
    const filename = text(file.name, locale);
    return [
      `--${boundary}`,
      `Content-Type: ${file.type ?? 'application/octet-stream'}; name="${encodedWords(filename)}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; ${plain(filename) ? `filename="${filename}"` : `filename*=UTF-8''${encodeURIComponent(filename)}`}`,
      '',
    ];
  });
  return [
    `From: ${from}`,
    ...(mail.to.length ? [`To: ${mail.to.join(', ')}`] : []),
    ...(mail.cc.length ? [`Cc: ${mail.cc.join(', ')}`] : []),
    `Subject: ${encodedWords(text(mail.subject, locale))}`,
    `Date: ${mailDate(mail.date)}`,
    `Message-ID: <demo-${mail.uid}@mail.ntust.edu.tw>`,
    'MIME-Version: 1.0',
    ...(parts.length ? [`Content-Type: multipart/mixed; boundary="${boundary}"`, '', `--${boundary}`, ...body, ...parts, `--${boundary}--`] : body),
    '',
  ].join('\n');
}
