import { useRef } from 'react';
import { useLocale } from '../../lib/i18n';
import { later } from '../../lib/later';
import { sf } from '../../ui/Icon';
import { NavStack } from '../../ui/NavStack';
import { useOverlays, type MenuItem, type MenuSection } from '../../ui/overlays';
import { OWN_ID, useClassTables, type ShownPerson } from './tables';

const CodeSheet = later(() => import('./CodeSheet').then((module) => module.CodeSheet));
const Scanner = later(() => import('./Scanner').then((module) => module.Scanner));

/** The sheets that the class table's menus, the tab bar's and each other open. */
export function useCodes() {
  const { sheet } = useOverlays();
  /** Opens one that may ask for the other, which comes once this one has closed. */
  const scan = async () => {
    let next = false;
    await Scanner.fetch();
    sheet(<NavStack root={<Scanner onShare={() => (next = true)} />} />, { full: true, onDismiss: () => next && share() });
  };
  const share = async () => {
    let next = false;
    await CodeSheet.fetch();
    sheet(<NavStack root={<CodeSheet onScan={() => (next = true)} />} />, { detents: [460, 'large'], onDismiss: () => next && scan() });
  };
  return { scan, share };
}

/** The class tables to switch to, as the switcher and the tab bar's button list them under their first item. */
export function useSwitcher(first: 'scan' | 'share', onPick?: () => void): MenuSection[] {
  const { t } = useLocale();
  const { people, shown, ownNickname, show } = useClassTables();
  const { scan, share } = useCodes();
  const pick = (id: string | null) => {
    onPick?.();
    show(id);
  };
  const listed = (placement: ShownPerson['placement']): MenuItem[] =>
    people.filter((person) => person.placement === placement).map(({ id, name }) => ({ label: name, checked: id === shown, onSelect: () => pick(id) }));
  const others = listed('other');
  return [
    { items: [first === 'scan'
      ? { label: t('action_scan'), icon: sf('qrcode.viewfinder'), onSelect: scan }
      : { label: t('class_table_share'), icon: sf('qrcode'), onSelect: () => { onPick?.(); share(); } }] },
    { items: [{ label: ownNickname || OWN_ID, checked: shown === null, onSelect: () => pick(null) }, ...listed('rotation')] },
    { items: listed('longPress') },
    { items: others.length ? [{ label: t('class_table_list_section_other'), items: [{ items: others }] }] : [] },
  ].filter(({ items }) => items.length > 0);
}

const DOUBLE_TAP_MS = 350;
const GOES_ON_MS = 1500;

/** The class table's part of the tab bar: held, its button lists the class tables; tapped twice while it shows, it goes to another. */
export function useTableTab(show: () => void) {
  const { contextMenu } = useOverlays();
  const { cycle } = useClassTables();
  const sections = useSwitcher('share', show);
  const taps = useRef({ last: 0, switched: 0 });
  return {
    hold: (edge: HTMLElement) => contextMenu(edge, sections),
    tapped: () => {
      const now = Date.now();
      if (now - taps.current.last < DOUBLE_TAP_MS) {
        cycle(now - taps.current.switched < GOES_ON_MS);
        taps.current = { last: 0, switched: now };
      } else taps.current.last = now;
    },
  };
}
