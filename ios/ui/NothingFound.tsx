import { useLocale } from '../lib/i18n';
import { Icon, sf } from './Icon';
import { Lines } from './Lines';
import './nothingfound.css';

/** SwiftUI's ContentUnavailableView with a magnifying glass: for a search that finds nothing in iOS's own words, or with a `title`. */
export function NothingFound({ title, query = '' }: { title?: string; query?: string }) {
  const { locale } = useLocale();
  const zh = locale === 'zh';
  return (
    <div className="nothing-found">
      <Icon name={sf('magnifyingglass')} size={48} />
      <Lines className={title ? 'title-2 bold prompt' : 'title-2 bold'}>{title ?? (zh ? `沒有「${query}」的結果` : `No Results for “${query}”`)}</Lines>
      {title ? null : <Lines className="subheadline">{zh ? '檢查拼字或嘗試新的搜尋項目。' : 'Check the spelling or try a new search.'}</Lines>}
    </div>
  );
}
