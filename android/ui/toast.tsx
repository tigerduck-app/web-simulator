import { useEffect, useState } from 'react';
import mark from '../icons/app.webp';
import { Text } from './Text';

const STAYS_MS = 2000;
let tell: (words: string) => void = () => {};
/** Android's own short message over the foot of the screen, which takes no touches and carries the app's icon. It goes by the system's colors, not the app's. */
export const toast = (words: string) => tell(words);

export function Toast() {
  const [shown, setShown] = useState<{ words: string; id: number }>();
  useEffect(() => {
    tell = (words) => setShown((last) => ({ words, id: (last?.id ?? 0) + 1 }));
    return () => void (tell = () => {});
  }, []);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(undefined), STAYS_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return shown ? <div key={shown.id} className="toast" role="status"><img src={mark} width="24" height="24" alt="" /><Text of="body-toast">{shown.words}</Text></div> : null;
}
