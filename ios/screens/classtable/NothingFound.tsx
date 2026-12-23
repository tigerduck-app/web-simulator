import { useLocale } from '../../lib/i18n';
import { Icon, sf } from '../../ui/Icon';
import { Lines } from '../../ui/Lines';
import './classtable.css';

/** SwiftUI's ContentUnavailableView with a magnifying glass; for a search that finds nothing, in iOS's own words. */
export function NothingFound({ title, query = '' }: { title?: string; query?: string }) {
  const { locale } = useLocale();
  const zh = locale === 'zh';
  return (
    <div className="nothing-found centered">
      <Icon name={sf('magnifyingglass')} size={48} />
      <Lines className="title-2 bold">{title ?? (zh ? `沒有「${query}」的結果` : `No Results for “${query}”`)}</Lines>
      {title ? null : <Lines className="subheadline">{zh ? '檢查拼字或嘗試新的搜尋項目。' : 'Check the spelling or try a new search.'}</Lines>}
    </div>
  );
}
