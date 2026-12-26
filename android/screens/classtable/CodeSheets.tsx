import './sharing.css';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import christmas from '../../icons/launcher/christmas.webp';
import naihu from '../../icons/launcher/naihu.webp';
import tigerduck from '../../icons/launcher/tigerduck.webp';
import { useLocale } from '../../lib/i18n';
import { usePrefs } from '../../lib/prefs';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { qrCells } from './qr';
import { encodeClassTable, encodeCompatible } from './shareCode';
import { useTables } from './state';
import { OWN_NAME, TERMS } from './table';

const PICTURES = { default: naihu, tigerduck, naihu, christmas };
/** The code of the demo account, which the server never gives anybody (PenPalLink.DEMO). */
const DEMO_LINK = `HTTPS://SHARE.TIGERDUCK.APP/PENPAL/${'0'.repeat(26)}`;
/** It lasts so long, and is followed by the same one. */
const LASTS_MS = 10 * 60_000;
/** Around a code are so many of its squares left white. */
const QUIET = 4;

/** Both sheets with a code of the student's own: one that a pen pal scans, and one that holds the class table itself. */
export function CodeSheets({ onScan }: { onScan: () => void }) {
  const { sharing, endSharing } = useTables();
  const last = useRef(sharing);
  if (sharing) last.current = sharing;
  return (
    <Sheet isOpen={sharing !== undefined} onClose={endSharing} className="color-sheet">
      {last.current === 'export' ? <ExportCode onScan={onScan} /> : <PenPalCode onScan={onScan} />}
    </Sheet>
  );
}

/** The host of a link is written small, as the app copies it. */
const linkOf = (code: string) => code.replace(/^HTTPS:\/\/[^/]+/, (host) => host.toLowerCase());

function Head({ title, link, onScan }: { title: string; link: string; onScan: () => void }) {
  const { t } = useLocale();
  const { endSharing } = useTables();
  return (
    <div className="code-head">
      <Pressable className="icon-button plain" aria-label={t('action_scan')} onClick={() => { endSharing(); onScan(); }}><Icon name={icon('QrCodeScanner')} /></Pressable>
      <Text of="title-large-semibold" className="lines">{title}</Text>
      <Pressable className="icon-button plain" aria-label={t('class_table_share_copy_link')} onClick={() => void navigator.clipboard?.writeText(linkOf(link)).catch(() => {})}><Icon name={icon('Link')} /></Pressable>
      <Pressable className="text-button" onClick={endSharing}><Text of="label-large">{t('action_done')}</Text></Pressable>
    </div>
  );
}

function Code({ words, level, label, children }: { words: string; level: 'M' | 'H'; label: string; children?: ReactNode }) {
  const cells = useMemo(() => qrCells(words, level), [words, level]);
  const size = cells.length + 2 * QUIET;
  const path = cells.flatMap((row, y) => [...row.map(Number).join('').matchAll(/1+/g)].map(({ index, 0: run }) => `M${index + QUIET} ${y + QUIET}h${run.length}v1h-${run.length}z`)).join('');
  return <div className="code" role="img" aria-label={label}><svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" aria-hidden="true"><path d={path} /></svg>{children}</div>;
}

/** What a pen pal scans (PenPalCodeSheet). Nobody ever asks for the demo account's. */
function PenPalCode({ onScan }: { onScan: () => void }) {
  const { t } = useLocale();
  const { prefs } = usePrefs();
  const [until, setUntil] = useState(() => Date.now() + LASTS_MS);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (now >= until) setUntil(now + LASTS_MS);
  }, [now]);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <div className="code-sheet">
      <Head title={t('class_table_share')} link={DEMO_LINK} onScan={onScan} />
      <Code words={DEMO_LINK} level="H" label={t('a11y_pen_pal_code_qr')}><span className="code-icon"><img src={PICTURES[prefs.icon]} alt="" /></span></Code>
      <Text of="body-large">{OWN_NAME}</Text>
      <div className="code-left faint"><span role="img" aria-label={t('a11y_pen_pal_code_time')}><Icon name={icon('outlined/Schedule')} size={18} /></span><Text of="body-large">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Text></div>
    </div>
  );
}

/** The class table itself in a code (ClassTableShareSheet). The demo account has one term with courses, and nothing more to share as all of them. */
function ExportCode({ onScan }: { onScan: () => void }) {
  const { t } = useLocale();
  const { own } = useTables();
  const [term, setTerm] = useState<string>(TERMS[0]);
  const [isCompatible, setCompatible] = useState(false);
  const [hasTerms, setHasTerms] = useState(false);
  const [at] = useState(() => Date.now());
  const value = useRef<HTMLSpanElement>(null);
  const semester = TERMS[0].replace('-', '');
  const all = t('class_table_share_all_semesters');
  const canBeRead = term !== 'all' && own.some(({ courseNo }) => courseNo.length === 9);
  const words = isCompatible && canBeRead ? encodeCompatible(OWN_NAME, semester, own) : encodeClassTable(OWN_NAME, at, semester, own.map(({ courseNo }) => courseNo));
  const name = term === 'all' ? all : term;
  return (
    <div className="code-sheet">
      <Head title={t('class_table_export')} link={words} onScan={onScan} />
      <Code words={words} level="M" label={t('a11y_class_table_share_qr')} />
      <Text of="body-medium" className="faint">{`${OWN_NAME} · ${name}`}</Text>
      <div className="code-rows">
        <Pressable className="code-row" aria-label={`${t('class_table_semester_picker_label')}, ${name}`} aria-expanded={hasTerms} onClick={() => setHasTerms(true)}>
          <Text of="body-large">{t('class_table_semester_picker_label')}</Text><span ref={value} className="code-value"><Text of="body-large">{name}</Text><Icon name={icon('ArrowDropDown')} /></span>
        </Pressable>
        <Menu isOpen={hasTerms} from={value} onClose={() => setHasTerms(false)} sections={[['all', TERMS[0]].map((one) => ({ label: one === 'all' ? all : one, isCurrent: one === term, onSelect: () => { setTerm(one); if (one === 'all') setCompatible(false); } }))]} />
        <Pressable className="code-row" role="switch" aria-checked={isCompatible} disabled={!canBeRead} onClick={() => setCompatible(!isCompatible)}><Text of="body-large">{t('class_table_share_tat_compatible')}</Text><i className="switch material" aria-hidden="true" /></Pressable>
      </div>
    </div>
  );
}

