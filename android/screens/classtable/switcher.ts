import { text } from '../../lib/demo';
import type { Locale } from '../../lib/i18n';
import type { MenuItem } from '../../ui/Menu';
import type { Placement } from './state';
import type { Owner, Person } from './table';

/** Whose class tables there are to choose from (ClassTableSwitcherMenuItems), on the page and on the tab. */
export const switcherItems = ({ first, owner, ownName, people, others, locale, onShow }: { first: MenuItem; owner: Owner; ownName: string; people: readonly (Person & { placement: Placement })[]; /** What those who stand apart are called. */ others: string; locale: Locale; onShow: (owner: Owner) => void }): MenuItem[][] => {
  const row = ({ id, name }: Person): MenuItem => ({ label: text(name, locale), isChosen: owner === id, onSelect: () => onShow(id) });
  const at = (placement: Placement) => people.filter((one) => one.placement === placement).map(row);
  return [[first], [{ label: ownName, isChosen: owner === 'own', onSelect: () => onShow('own') }, ...at('rotation')], at('menu'), at('other').length ? [{ label: others, isOff: true, onSelect: () => {} }, ...at('other')] : []].filter((all) => all.length);
};
