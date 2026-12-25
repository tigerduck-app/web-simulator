import { text } from '../../lib/demo';
import type { Locale } from '../../lib/i18n';
import type { MenuItem } from '../../ui/Menu';
import { OWN_NAME, PEOPLE, type Owner } from './table';

/** Whose class tables there are to choose from (ClassTableSwitcherMenuItems), on the page and on the tab. */
export const switcherItems = ({ first, owner, locale, onShow }: { first: MenuItem; owner: Owner; locale: Locale; onShow: (owner: Owner) => void }): MenuItem[][] => [
  [first],
  [{ label: OWN_NAME, isChosen: owner === 'own', onSelect: () => onShow('own') }, ...PEOPLE.map(({ id, name }) => ({ label: text(name, locale), isChosen: owner === id, onSelect: () => onShow(id) }))],
];
