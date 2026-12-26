import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';

/** What the demo account is signed in to besides the school: the library is from the start, the mailbox is not. */
function useSessionState() {
  const [library, setLibrary] = useState(true);
  const [mail, setMail] = useState(false);
  return useMemo(() => ({ library, setLibrary, mail, setMail }), [library, mail]);
}
const Context = createContext<ReturnType<typeof useSessionState> | null>(null);
export const SessionState = ({ children }: { children: ReactNode }) => createElement(Context.Provider, { value: useSessionState() }, children);
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error('useSession needs SessionState above it');
  return value;
}
