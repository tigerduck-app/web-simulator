import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { Locale } from './lib/i18n';

const asked = new URLSearchParams(location.search);

function Root() {
  const [locale, setLocale] = useState<Locale>(asked.get('lang') === 'en' ? 'en' : 'zh');
  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-Hant';
  }, [locale]);
  useEffect(() => {
    void setLocale;
  }, []);
  return <App locale={locale} />;
}

createRoot(document.getElementById('app')!).render(<Root />);
